import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bell, Check, Plus, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { formatDate, formatDateTime, formatTime12h, todayInputDate } from '../../lib/format';
import type {
  Medication,
  MedicationHistoryItem,
  ReminderItem,
  ScheduleItem,
} from '../../types';
import { useFeedback } from '../ui/ToastAndConfirm';

export function RemindersPage() {
  const { notify, confirm } = useFeedback();
  const [meds, setMeds] = useState<Medication[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [history, setHistory] = useState<MedicationHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(todayInputDate());
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Add reminder form
  const [medicationId, setMedicationId] = useState('');
  const [timeInput, setTimeInput] = useState('08:00');
  const [queuedTimes, setQueuedTimes] = useState<string[]>(['08:00']);
  const [daysLabel, setDaysLabel] = useState('Daily');
  const [saving, setSaving] = useState(false);

  // Track already-fired notifications in this browser session to avoid duplicates
  const firedRef = useRef<Set<string>>(new Set());

  const loadAll = async (dateVal = selectedDate) => {
    setLoading(true);
    try {
      const [medRes, remRes, schedRes, histRes] = await Promise.all([
        apiRequest<{ medications: Medication[] }>('/api/medications?status=active'),
        apiRequest<{ reminders: ReminderItem[] }>('/api/reminders'),
        apiRequest<{ schedule: ScheduleItem[] }>(`/api/reminders/today?date=${dateVal}`),
        apiRequest<{ history: MedicationHistoryItem[] }>('/api/reminders/history'),
      ]);
      setMeds(medRes.medications);
      setReminders(remRes.reminders);
      setSchedule(schedRes.schedule);
      setHistory(histRes.history);
      if (!medicationId && medRes.medications.length > 0) {
        setMedicationId(String(medRes.medications[0].id));
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load reminders.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(selectedDate);
  }, [selectedDate]);

  // Live browser reminder checker (no duplicate notifications)
  useEffect(() => {
    if (notifPermission !== 'granted') return;
    const interval = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
        2,
        '0'
      )}`;
      const today = todayInputDate();
      for (const item of schedule) {
        const key = `${item.reminderId}-${today}-${hhmm}`;
        if (
          item.scheduledDate === today &&
          item.status === 'UPCOMING' &&
          item.reminderTime === hhmm &&
          !firedRef.current.has(key)
        ) {
          firedRef.current.add(key);
          try {
            new Notification(`Medication Reminder: ${item.medicationName}`, {
              body: `${item.dosage} — ${item.instructions || item.timing}`,
            });
          } catch {
            // Browser denied notification inside iframe
          }
        }
      }
    }, 30000);
    return () => window.clearInterval(interval);
  }, [notifPermission, schedule]);

  const requestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      notify('Browser notifications are not supported in this browser.', 'info');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      notify(
        perm === 'granted'
          ? 'Browser medication notifications enabled.'
          : 'Notification permission was not granted.',
        perm === 'granted' ? 'success' : 'info'
      );
    } catch {
      notify('Could not request notification permission in this context.', 'info');
    }
  };

  const addTimeToQueue = () => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timeInput)) return;
    if (!queuedTimes.includes(timeInput)) {
      setQueuedTimes((prev) => [...prev, timeInput].sort());
    }
  };

  const handleAddReminder = async (e: FormEvent) => {
    e.preventDefault();
    if (!medicationId) {
      notify('Select an active medication first.', 'error');
      return;
    }
    const finalTimes = queuedTimes.length > 0 ? queuedTimes : [timeInput];
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          medicationId: Number(medicationId),
          reminderTimes: finalTimes,
          daysLabel: daysLabel.trim() || 'Daily',
        }),
      });
      notify(res.message, 'success');
      await loadAll(selectedDate);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to add reminder.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLogStatus = async (item: ScheduleItem, status: 'TAKEN' | 'SKIPPED') => {
    try {
      await apiRequest('/api/reminders/log-status', {
        method: 'POST',
        body: JSON.stringify({
          reminderId: item.reminderId,
          scheduledDate: item.scheduledDate,
          status,
        }),
      });
      notify(`${item.medicationName} marked as ${status.toLowerCase()}.`, 'success');
      await loadAll(selectedDate);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update dose.', 'error');
    }
  };

  const handleToggleReminder = async (rem: ReminderItem) => {
    try {
      await apiRequest(`/api/reminders/${rem.id}/toggle`, { method: 'PATCH' });
      await loadAll(selectedDate);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update reminder.', 'error');
    }
  };

  const handleDeleteReminder = async (rem: ReminderItem) => {
    const ok = await confirm({
      title: 'Remove reminder?',
      description: `Delete the ${formatTime12h(rem.reminderTime)} reminder for ${rem.medicationName}?`,
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/reminders/${rem.id}`, { method: 'DELETE' });
      notify('Reminder removed.', 'success');
      await loadAll(selectedDate);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to remove reminder.', 'error');
    }
  };

  const missedCount = schedule.filter((s) => s.status === 'MISSED').length;
  const upcomingCount = schedule.filter((s) => s.status === 'UPCOMING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-navy-900">
            Medication Reminders
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Schedule daily reminder times, enable browser alerts, and track adherence.
          </p>
        </div>
        <button
          type="button"
          onClick={requestNotifications}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-navy-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Bell className="w-4 h-4 text-forest-700" />
          {notifPermission === 'granted'
            ? 'Browser Alerts Active'
            : notifPermission === 'denied'
            ? 'Alerts Blocked in Browser'
            : 'Enable Browser Notifications'}
        </button>
      </div>

      {/* Create Reminder Form */}
      <form
        onSubmit={handleAddReminder}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-navy-900">
          Add Reminder Schedule
        </h2>
        {meds.length === 0 ? (
          <p className="text-sm text-slate-600">
            You do not have any active medications yet. Add a medication first to attach reminders.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Medication</label>
                <select
                  value={medicationId}
                  onChange={(e) => setMedicationId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {meds.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.dosage} {m.dosageUnit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Reminder time
                </label>
                <div className="flex gap-2">
                  <input
                    type="time"
                    value={timeInput}
                    onChange={(e) => setTimeInput(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={addTimeToQueue}
                    className="px-3 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-navy-900 rounded-lg"
                    title="Add another time"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Repeat label</label>
                <input
                  type="text"
                  value={daysLabel}
                  onChange={(e) => setDaysLabel(e.target.value)}
                  placeholder="Daily"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-2 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg"
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
            {queuedTimes.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>Selected times:</span>
                {queuedTimes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setQueuedTimes((prev) => prev.filter((x) => x !== t))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-forest-50 text-forest-900 rounded-md font-mono"
                  >
                    {formatTime12h(t)} <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </form>

      {/* Daily Schedule */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h2 className="font-display text-lg font-semibold text-navy-900">
              Daily Dose Schedule
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {upcomingCount} upcoming · {missedCount} missed on {formatDate(selectedDate)}
            </p>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg self-start sm:self-auto"
          />
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading schedule...</p>
        ) : schedule.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No scheduled medication reminders for this date.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {schedule.map((item) => (
              <div
                key={`${item.reminderId}-${item.scheduledDate}`}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-semibold text-navy-900">
                      {formatTime12h(item.reminderTime)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.dosage}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        item.status === 'TAKEN'
                          ? 'text-forest-700 font-medium'
                          : item.status === 'MISSED'
                          ? 'text-red-700 font-medium'
                          : item.status === 'SKIPPED'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-600'
                      }
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-navy-900 mt-0.5">
                    {item.medicationName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.timing}
                    {item.instructions ? ` — ${item.instructions}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLogStatus(item, 'TAKEN')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      item.status === 'TAKEN'
                        ? 'bg-forest-100 text-forest-900'
                        : 'bg-forest-700 text-white hover:bg-forest-800'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Taken
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLogStatus(item, 'SKIPPED')}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      item.status === 'SKIPPED'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    Skipped
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Configured reminders + History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-navy-900 pb-3 border-b border-slate-100">
            All Configured Reminders
          </h2>
          {reminders.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No reminders configured yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {reminders.map((r) => (
                <li key={r.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-navy-900 truncate">
                      {r.medicationName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatTime12h(r.reminderTime)} · {r.daysLabel} ·{' '}
                      {r.isEnabled ? 'Enabled' : 'Paused'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleReminder(r)}
                      className="px-2.5 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-navy-900 rounded-md"
                    >
                      {r.isEnabled ? 'Pause' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReminder(r)}
                      className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-navy-900 pb-3 border-b border-slate-100">
            Medication-Taking History
          </h2>
          {history.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Logged doses will appear here once you mark a reminder as taken or skipped.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto dashboard-scroll">
              {history.map((h) => (
                <li key={h.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-navy-900 truncate">
                      {h.medicationName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatDate(h.scheduledDate)} · {formatTime12h(h.scheduledTime)} · Recorded{' '}
                      {formatDateTime(h.recordedAt)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      h.status === 'TAKEN'
                        ? 'text-forest-700'
                        : h.status === 'SKIPPED'
                        ? 'text-amber-700'
                        : 'text-red-700'
                    }`}
                  >
                    {h.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
