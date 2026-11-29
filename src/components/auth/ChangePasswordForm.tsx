import { useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { apiRequest } from '../../lib/api';

const MIN_PASSWORD_LENGTH = 6;

/**
 * Change the signed-in user's password. Requires the current (old) password.
 * Other signed-in devices are signed out after a successful change.
 */
export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setFeedback({ tone: 'error', text: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ tone: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    if (newPassword === currentPassword) {
      setFeedback({ tone: 'error', text: 'New password must be different from the old password.' });
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ tone: 'ok', text: 'Password changed. Use your new password next time you sign in.' });
      onDone?.();
    } catch (err: unknown) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to change password.' });
    } finally {
      setSaving(false);
    }
  };

  const inputType = show ? 'text' : 'password';
  const inputClass = 'w-full h-11 px-3 rounded-xl border border-slate-300 text-sm';

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label htmlFor="cp-current" className="block text-xs font-medium text-slate-700 mb-1">
          Old password
        </label>
        <input
          id="cp-current"
          type={inputType}
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="cp-new" className="block text-xs font-medium text-slate-700 mb-1">
          New password
        </label>
        <input
          id="cp-new"
          type={inputType}
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="cp-confirm" className="block text-xs font-medium text-slate-700 mb-1">
          Confirm new password
        </label>
        <input
          id="cp-confirm"
          type={inputType}
          required
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className={inputClass}
        />
      </div>
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
      >
        {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        {show ? 'Hide passwords' : 'Show passwords'}
      </button>
      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`text-xs font-medium ${feedback.tone === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}
        >
          {feedback.text}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="w-full min-h-[44px] px-4 rounded-xl bg-[#0B1B3B] hover:bg-[#132B5C] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
      >
        <KeyRound className="w-4 h-4" />
        <span>{saving ? 'Updating…' : 'Change Password'}</span>
      </button>
    </form>
  );
}
