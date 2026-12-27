import { useEffect, useState, type FormEvent } from 'react';
import { Lock, LogOut, Save } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import type { AuthUser, UserProfile } from '../../types';
import { useFeedback } from '../ui/ToastAndConfirm';

interface SettingsPageProps {
  user: AuthUser;
  onLogout: () => void;
  showNotificationPrefs?: boolean;
}

export function SettingsPage({
  user,
  onLogout,
  showNotificationPrefs = true,
}: SettingsPageProps) {
  const { notify } = useFeedback();
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [emailNotif, setEmailNotif] = useState(true);
  const [browserNotif, setBrowserNotif] = useState(true);
  const [prefSaving, setPrefSaving] = useState(false);

  useEffect(() => {
    if (!showNotificationPrefs) return;
    apiRequest<UserProfile>('/api/profile')
      .then((p) => {
        setEmailNotif(p.emailNotifications);
        setBrowserNotif(p.browserNotifications);
      })
      .catch(() => {});
  }, [showNotificationPrefs]);

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      notify('New passwords do not match.', 'error');
      return;
    }
    setPwSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      notify(res.message, 'success');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to change password.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const handleSavePrefs = async () => {
    setPrefSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/settings/notifications', {
        method: 'PUT',
        body: JSON.stringify({
          emailNotifications: emailNotif,
          browserNotifications: browserNotif,
        }),
      });
      notify(res.message, 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to save preferences.', 'error');
    } finally {
      setPrefSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-navy-900">Settings</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Manage your password, account summary, and notification preferences.
        </p>
      </div>

      {/* Account info */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 text-sm">
        <h2 className="font-display text-base font-semibold text-navy-900 pb-2 border-b border-slate-100">
          Account Information
        </h2>
        <p>
          <span className="text-slate-500">Name:</span>{' '}
          <span className="font-medium text-navy-900">{user.fullName}</span>
        </p>
        <p>
          <span className="text-slate-500">Email:</span>{' '}
          <span className="font-medium text-navy-900">{user.email}</span>
        </p>
        <p>
          <span className="text-slate-500">Role:</span>{' '}
          <span className="font-medium text-navy-900">{user.role}</span>
        </p>
      </div>

      {/* Notification Preferences */}
      {showNotificationPrefs && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-navy-900 pb-2 border-b border-slate-100">
            Notification Preferences
          </h2>
          <label className="flex items-start gap-3 text-sm text-navy-900">
            <input
              type="checkbox"
              checked={browserNotif}
              onChange={(e) => setBrowserNotif(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-forest-700"
            />
            <span>
              <strong>Browser medication alerts</strong>
              <span className="block text-xs text-slate-500">
                Display desktop notifications when a scheduled medication time arrives.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm text-navy-900">
            <input
              type="checkbox"
              checked={emailNotif}
              onChange={(e) => setEmailNotif(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-forest-700"
            />
            <span>
              <strong>Email summaries &amp; reminders</strong>
              <span className="block text-xs text-slate-500">
                Opt in to email alerts when SMTP mail delivery is enabled on the server.
              </span>
            </span>
          </label>
          <button
            type="button"
            onClick={handleSavePrefs}
            disabled={prefSaving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg"
          >
            <Save className="w-4 h-4" />
            {prefSaving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      )}

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-navy-900 pb-2 border-b border-slate-100 flex items-center gap-2">
          <Lock className="w-4 h-4 text-forest-700" />
          Change Password
        </h2>
        <div>
          <label className="block text-sm font-medium text-navy-900 mb-1">Current password</label>
          <input
            type="password"
            required
            value={pwForm.currentPassword}
            onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1">New password</label>
            <input
              type="password"
              required
              value={pwForm.newPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))}
              placeholder="Min 8 chars, upper, lower & number"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1">
              Confirm new password
            </label>
            <input
              type="password"
              required
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm((f) => ({ ...f, confirmPassword: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={pwSaving}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-navy-900 hover:bg-navy-800 disabled:opacity-60 rounded-lg"
        >
          {pwSaving ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* Sign out */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-navy-900">Sign out of this session</p>
          <p className="text-xs text-slate-500">Immediately revokes your active session token.</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </div>
    </div>
  );
}
