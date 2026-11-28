import { useState } from 'react';
import { CheckCircle2, FileText, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { Employee } from '../../types/workspace';
import { ShtBrandMark } from '../brand/ShtBrandMark';
import { ShtWebsiteFooter } from '../brand/ShtWebsiteFooter';
import { ClaymationScene } from '../clay/ClaymationScene';

interface ConsentGateProps {
  employee: Employee;
  channel: 'web' | 'mobile';
  policyVersion: string;
  onAccepted: (updated: Employee) => void;
  onLogout: () => void;
}

export function ConsentGate({
  employee,
  channel,
  policyVersion,
  onAccepted,
  onLogout,
}: ConsentGateProps) {
  // Strictly NO preselected consent checkboxes per Section 20
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [analyticsCookies, setAnalyticsCookies] = useState(false);
  const [marketingCookies, setMarketingCookies] = useState(false);
  const [activeDoc, setActiveDoc] = useState<'terms' | 'privacy'>('terms');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!acceptTerms || !acceptPrivacy) {
      setError('Please accept both Terms & Conditions and the Privacy Policy to access SHT Flow.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ employee: Employee }>('/api/auth/consent', {
        method: 'POST',
        body: JSON.stringify({
          acceptTerms,
          acceptPrivacy,
          analyticsCookies: channel === 'web' ? analyticsCookies : false,
          marketingCookies: channel === 'web' ? marketingCookies : false,
        }),
      });
      onAccepted(res.employee);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to record consent.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center p-4 md:p-8">
        <div className="max-w-3xl w-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-[#0B1B3B] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <ShtBrandMark size="md" variant="dark" showTagline />
          <div className="text-right">
            <p className="text-xs text-blue-200">First-Time Workspace Onboarding</p>
            <p className="text-sm font-medium tabular-nums">
              {employee.fullName} · {employee.employeeId}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <ClaymationScene mode="consent" size={88} surface="light" />
              <div className="min-w-0">
                <h1 className="font-display font-semibold text-base text-[#0B1B3B]">
                  Organisation Details & Data Governance
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Sakith Harvan Technologies · Policy Version {policyVersion} · Timezone: Asia/Kolkata (IST)
                </p>
                <p className="text-xs font-mono text-blue-800 mt-1">
                  {employee.department} · {employee.designation}
                </p>
              </div>
            </div>
          </div>

          {/* Document switcher */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-fit">
              <button
                type="button"
                onClick={() => setActiveDoc('terms')}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors text-center whitespace-nowrap ${
                  activeDoc === 'terms'
                    ? 'bg-white text-[#0B1B3B] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Terms & Conditions
              </button>
              <button
                type="button"
                onClick={() => setActiveDoc('privacy')}
                className={`px-3 py-2 text-xs font-medium rounded-md transition-colors text-center whitespace-nowrap ${
                  activeDoc === 'privacy'
                    ? 'bg-white text-[#0B1B3B] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Privacy Policy
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 h-48 overflow-y-auto text-sm text-slate-700 leading-relaxed space-y-3 bg-slate-50/50">
              {activeDoc === 'terms' ? (
                <>
                  <h2 className="font-display font-semibold text-slate-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-700" />
                    SHT Flow Terms & Conditions (v{policyVersion})
                  </h2>
                  <p>
                    1. Authorised Use: SHT Flow is provided exclusively for employees, team leaders, and
                    administrators of Sakith Harvan Technologies to record attendance, manage assigned tasks,
                    submit daily work updates, and request leaves or permissions.
                  </p>
                  <p>
                    2. Attendance Integrity: Punch-in and punch-out timestamps are recorded authoritatively by
                    the server in UTC and displayed in Asia/Kolkata local time. Staff may not alter attendance
                    logs directly; corrections must follow the administrative approval workflow.
                  </p>
                  <p>
                    3. Account Security: Your Employee ID ({employee.employeeId}) is permanent and non-editable.
                    Do not share your login credentials or active workspace sessions with any other individual.
                  </p>
                </>
              ) : (
                <>
                  <h2 className="font-display font-semibold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-700" />
                    Employee Privacy & Data Protection Notice (v{policyVersion})
                  </h2>
                  <p>
                    What Data We Collect: Employee identification details, hashed contact mobile numbers,
                    server-timestamped attendance sessions, task progress updates, daily work reports, leave
                    applications, and policy consent audit timestamps.
                  </p>
                  <p>
                    Why & Who Can Access: Data is used strictly for workforce coordination, attendance
                    compliance, and team productivity. Private leave reasons and contact numbers are hidden
                    from unauthorised peers and accessible only to you, your authorised Team Leader (where
                    applicable), HR, and Super Administrators.
                  </p>
                  <p>
                    Retention: Attendance and compliance audit records are retained for 5 years (1,825 days)
                    in accordance with Sakith Harvan Technologies retention standards.
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Separate Unchecked Consent Controls */}
          <div className="space-y-3">
            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="text-sm text-slate-800">
                <strong className="font-semibold text-slate-900">Accept Terms & Conditions</strong> (Required)
                <span className="block text-xs text-slate-500 mt-0.5">
                  I agree to the Sakith Harvan Technologies Workspace Terms & Conditions v{policyVersion}.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptPrivacy}
                onChange={(e) => setAcceptPrivacy(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="text-sm text-slate-800">
                <strong className="font-semibold text-slate-900">Acknowledge & Accept Privacy Policy</strong> (Required)
                <span className="block text-xs text-slate-500 mt-0.5">
                  I understand how my attendance, task, and leave records are stored and protected.
                </span>
              </span>
            </label>

            {channel === 'web' ? (
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">Web Cookie Preferences</span>
                  <span className="text-xs text-slate-500">Necessary session controls always active</span>
                </div>
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analyticsCookies}
                    onChange={(e) => setAnalyticsCookies(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>Optional Analytics Cookies — Help improve web admin performance metrics (Disabled by default)</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingCookies}
                    onChange={(e) => setMarketingCookies(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span>Optional Internal Announcements Telemetry (Disabled by default)</span>
                </label>
              </div>
            ) : (
              <p className="text-xs text-slate-500 px-1">
                Mobile Workspace uses strictly necessary authenticated session storage and does not set third-party browser tracking cookies. You may review policies anytime in Profile.
              </p>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700" role="alert">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl border border-slate-200 hover:bg-slate-50 transition-colors min-h-[44px]"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-xl transition-colors min-h-[44px]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving Consent...' : 'Confirm & Enter Workspace'}</span>
            </button>
          </div>
        </form>
        </div>
      </main>
      <ShtWebsiteFooter variant="light" />
    </div>
  );
}
