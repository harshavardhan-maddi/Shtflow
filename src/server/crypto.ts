import crypto from 'node:crypto';

export function hashSecret(value: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(value, actualSalt, 32).toString('hex');
  return { hash: derived, salt: actualSalt };
}

export function verifySecret(value: string, expectedHash: string, salt: string): boolean {
  const { hash } = hashSecret(value, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  return { rawToken, tokenHash };
}

export function hashSessionToken(rawToken: string): string {
  const pepper = process.env.SESSION_SIGNING_SECRET || 'sht-workspace-session-pepper-runtime';
  return crypto.createHmac('sha256', pepper).update(rawToken).digest('hex');
}

export function generateNumericOtp(): string {
  const n = crypto.randomInt(100000, 999999);
  return String(n);
}

// Simple sliding-window in-memory rate limiter for auth / OTP endpoints
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return true;
}
