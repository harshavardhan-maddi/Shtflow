/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { apiRequest, getAuthToken, setAuthToken } from './lib/api';
import type { Employee, SessionContextPayload } from './types/workspace';
import { resolveLoginChannel } from './utils/workforce';
import { IntroSplash } from './components/auth/IntroSplash';
import { LoginPortal } from './components/auth/LoginPortal';
import { ConsentGate } from './components/auth/ConsentGate';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { MobileStaffApp } from './components/mobile/MobileStaffApp';
import { ClayModuleTransition } from './components/clay/ClayModuleTransition';

const CHANNEL_STORAGE_KEY = 'sht-flow-channel';

function readStoredChannel(): 'web' | 'mobile' | undefined {
  try {
    const v = window.localStorage.getItem(CHANNEL_STORAGE_KEY);
    return v === 'web' || v === 'mobile' ? v : undefined;
  } catch {
    return undefined;
  }
}

export default function App() {
  // A saved session token means a page refresh: restore the session instead of showing intro/login
  const [restoring, setRestoring] = useState(() => Boolean(getAuthToken()));
  const [showIntro, setShowIntro] = useState(() => {
    if (getAuthToken()) return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });
  const [session, setSession] = useState<SessionContextPayload | null>(null);
  const [channel, setChannelState] = useState<'web' | 'mobile'>('web');

  const setChannel = useCallback((next: 'web' | 'mobile') => {
    setChannelState(next);
    try {
      window.localStorage.setItem(CHANNEL_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const loadSessionContext = useCallback(async (preferredChannel?: 'web' | 'mobile') => {
    const ctx = await apiRequest<SessionContextPayload>('/api/auth/me');
    setSession(ctx);
    const defaultChannel = resolveLoginChannel(ctx.employee.roleSlug);
    if (ctx.employee.roleSlug === 'staff') {
      setChannel('mobile');
    } else {
      setChannel(preferredChannel ?? defaultChannel);
    }
  }, [setChannel]);

  useEffect(() => {
    if (!restoring) return;
    loadSessionContext(readStoredChannel())
      .catch(() => {
        // Expired / revoked / invalid token: drop it and show the login screen
        setAuthToken(null);
      })
      .finally(() => setRestoring(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuthenticated = async (params: {
    token: string;
    preferredChannel: 'web' | 'mobile';
    employee?: Employee;
  }) => {
    setAuthToken(params.token);
    await loadSessionContext(params.preferredChannel);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    setAuthToken(null);
    try {
      window.localStorage.removeItem(CHANNEL_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSession(null);
  };

  const canAccessAdmin = session
    ? ['super_admin', 'admin_hr', 'team_leader'].includes(session.employee.roleSlug)
    : false;

  const pageKey = showIntro
    ? 'intro'
    : !session
      ? 'login'
      : session.requiresConsent || !session.employee.consentAccepted
        ? 'consent'
        : channel === 'web' && canAccessAdmin
          ? 'admin'
          : 'mobile';

  if (restoring) {
    return (
      <div className="h-screen w-full bg-white flex items-center justify-center" role="status" aria-live="polite">
        <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#0B1B3B] animate-spin" />
        <span className="sr-only">Restoring your session…</span>
      </div>
    );
  }

  return (
    <>
      {/* Pure-emotion text-free stop-motion claymation shift between workspaces */}
      <ClayModuleTransition transitionKey={pageKey === 'intro' ? 'login' : pageKey} scope="viewport" />

      {pageKey === 'intro' && <IntroSplash onComplete={() => setShowIntro(false)} />}

      {pageKey === 'login' && <LoginPortal onAuthenticated={handleAuthenticated} />}

      {pageKey === 'consent' && session && (
        <ConsentGate
          employee={session.employee}
          channel={channel}
          policyVersion={session.settings?.policyVersion || '2026.1'}
          onAccepted={(updated) => {
            setSession({
              ...session,
              employee: updated,
              requiresConsent: false,
            });
          }}
          onLogout={handleLogout}
        />
      )}

      {pageKey === 'admin' && session && (
        <AdminDashboard
          session={session}
          onSwitchToMobile={() => setChannel('mobile')}
          onLogout={handleLogout}
        />
      )}

      {pageKey === 'mobile' && session && (
        <MobileStaffApp
          session={session}
          onSwitchToAdmin={canAccessAdmin ? () => setChannel('web') : undefined}
          onLogout={handleLogout}
        />
      )}
    </>
  );
}
