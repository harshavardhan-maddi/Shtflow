/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { apiRequest, setAuthToken } from './lib/api';
import type { Employee, SessionContextPayload } from './types/workspace';
import { resolveLoginChannel } from './utils/workforce';
import { IntroSplash } from './components/auth/IntroSplash';
import { LoginPortal } from './components/auth/LoginPortal';
import { ConsentGate } from './components/auth/ConsentGate';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { MobileStaffApp } from './components/mobile/MobileStaffApp';
import { ClayModuleTransition } from './components/clay/ClayModuleTransition';

export default function App() {
  const [showIntro, setShowIntro] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });
  const [session, setSession] = useState<SessionContextPayload | null>(null);
  const [channel, setChannel] = useState<'web' | 'mobile'>('web');

  const loadSessionContext = useCallback(async (preferredChannel?: 'web' | 'mobile') => {
    const ctx = await apiRequest<SessionContextPayload>('/api/auth/me');
    setSession(ctx);
    const defaultChannel = resolveLoginChannel(ctx.employee.roleSlug);
    if (ctx.employee.roleSlug === 'staff') {
      setChannel('mobile');
    } else {
      setChannel(preferredChannel ?? defaultChannel);
    }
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
