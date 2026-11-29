// Authenticated API client. The session token is kept in memory and mirrored to localStorage
// so a page refresh keeps the user signed in. The server still enforces the 12h session expiry
// and revocation on logout.

const TOKEN_STORAGE_KEY = 'sht-flow-session-token';

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let inMemoryToken: string | null = readStoredToken();

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Storage unavailable (private mode): fall back to memory-only session
  }
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

function parseJsonSafe(rawText: string): { ok: true; data: unknown } | { ok: false } {
  const trimmed = rawText.trim();
  if (!trimmed) return { ok: true, data: {} };
  if (trimmed.startsWith('<')) return { ok: false };
  try {
    return { ok: true, data: JSON.parse(trimmed) };
  } catch {
    return { ok: false };
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const performFetch = () =>
    fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers,
    });

  let res = await performFetch();
  let rawText = await res.text();
  let parsed = parseJsonSafe(rawText);

  // If a dev-server restart or preview gateway temporarily returned an HTML page instead of JSON,
  // retry once after a short pause so actions like Punch In recover seamlessly.
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isHtmlFallback = !parsed.ok || contentType.includes('text/html');
  if (isHtmlFallback) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    res = await performFetch();
    rawText = await res.text();
    parsed = parseJsonSafe(rawText);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (parsed.ok && parsed.data && typeof parsed.data === 'object' && 'error' in parsed.data) {
      const errVal = (parsed.data as { error?: unknown }).error;
      if (typeof errVal === 'string' && errVal.trim()) {
        message = errVal;
      }
    }
    throw new Error(message);
  }

  if (!parsed.ok) {
    throw new Error('Server is refreshing or temporarily unavailable. Please try again in a moment.');
  }

  return parsed.data as T;
}

export async function downloadReportFile(type: string, format: 'csv' | 'excel') {
  const headers: Record<string, string> = {};
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  const res = await fetch(`/api/reports/export?type=${encodeURIComponent(type)}&format=${format}`, {
    headers,
  });
  if (!res.ok) {
    throw new Error('Failed to export report file.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sht-${type}-report.${format === 'excel' ? 'xls' : 'csv'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Live WebSocket subscription with graceful polling fallback (e.g., Vercel Serverless)
export function subscribeRealtime(onEvent: (event: string, payload: Record<string, unknown>) => void): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let consecutiveFailures = 0;

  const startPollingFallback = () => {
    if (closed || pollTimer) return;
    pollTimer = setInterval(() => {
      if (!closed && document.visibilityState === 'visible') {
        onEvent('sync:poll', { source: 'poll' });
      }
    }, 30000);
  };

  const connect = () => {
    if (closed) return;
    if (consecutiveFailures >= 2) {
      startPollingFallback();
      return;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let opened = false;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        opened = true;
        consecutiveFailures = 0;
      };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(String(evt.data));
          if (data?.event && data.event !== 'connected') {
            onEvent(data.event, data);
          }
        } catch {
          // ignore non-JSON frames
        }
      };
      ws.onclose = () => {
        if (closed) return;
        if (!opened) {
          consecutiveFailures += 1;
        }
        if (consecutiveFailures >= 2) {
          startPollingFallback();
        } else {
          retryTimer = setTimeout(connect, 3500);
        }
      };
      ws.onerror = () => {
        // handled on close
      };
    } catch {
      consecutiveFailures += 1;
      startPollingFallback();
    }
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (pollTimer) clearInterval(pollTimer);
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  };
}
