import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { apiRequest, setAuthToken } from '../../lib/api';
import type { Employee } from '../../types/workspace';
import { resolveLoginChannel } from '../../utils/workforce';
import { ShtBrandMark } from '../brand/ShtBrandMark';
import { ShtWebsiteFooter } from '../brand/ShtWebsiteFooter';
import { ClaymationScene } from '../clay/ClaymationScene';

interface LoginPortalProps {
  onAuthenticated: (params: {
    token: string;
    preferredChannel: 'web' | 'mobile';
    employee?: Employee;
  }) => Promise<void>;
}

export function LoginPortal({ onAuthenticated }: LoginPortalProps) {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleUnifiedLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        channel?: 'web' | 'mobile';
        employee: Employee;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          employeeId: userId.trim().toUpperCase(),
          password: password.trim(),
        }),
      });
      setAuthToken(res.token);
      const resolvedChannel = res.channel ?? resolveLoginChannel(res.employee.roleSlug);
      await onAuthenticated({
        token: res.token,
        preferredChannel: resolvedChannel,
        employee: res.employee,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen w-full bg-slate-50 flex flex-col justify-between lg:overflow-hidden">
      {/* Compact Single-Row Brand Top Header */}
      <header className="w-full px-6 lg:px-10 py-4 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0">
        <ShtBrandMark size="md" variant="light" showTagline />
        <p className="hidden sm:block text-xs font-medium text-slate-500">
          One Workspace · Every Task · One Team
        </p>
      </header>

      {/* Single-Page Unified Login Centerpiece with Hand-Waving Claymation Character Right at the Input Fields */}
      <main className="flex-1 w-full flex items-center justify-center px-4 sm:px-6 py-6">
        <section className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 lg:p-10 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* Animated Hand-Waving Claymation Greeter positioned directly beside the Login Input Fields */}
            <div className="md:col-span-5 flex flex-col items-center justify-center relative py-2">
              <div className="relative inline-flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className="animate-clay-hi-pop absolute top-1 right-1 z-10 px-3 py-1 rounded-2xl rounded-bl-sm bg-blue-700 text-white font-display font-bold text-sm shadow-sm select-none"
                >
                  Hi!
                </span>
                <ClaymationScene mode="login-wave" size={236} surface="light" animate="wave" />
              </div>
              <p className="mt-1 text-xs font-medium text-slate-500 text-center">
                Welcome to SHT Flow
              </p>
            </div>

            {/* Single Unified Sign-In Form (for Admin & Staff alike) */}
            <div className="md:col-span-7 space-y-5">
              <div className="space-y-1">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1B3B] text-balance">
                  Sign in to SHT Flow
                </h1>
                <p className="text-sm text-slate-600">
                  Enter your User ID or Employee ID and password to continue.
                </p>
              </div>

              <form onSubmit={handleUnifiedLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-user-id" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    User ID / Employee ID
                  </label>
                  <input
                    id="login-user-id"
                    type="text"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value.toUpperCase())}
                    placeholder="Enter User ID or Employee ID"
                    autoComplete="username"
                    required
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password or registered phone number"
                      autoComplete="current-password"
                      required
                      className="w-full h-11 pl-3.5 pr-11 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{loading ? 'Signing In...' : 'Sign In'}</span>
                </button>
              </form>

              {error && (
                <div
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                  role="alert"
                >
                  {error}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <ShtWebsiteFooter variant="light" />
    </div>
  );
}
