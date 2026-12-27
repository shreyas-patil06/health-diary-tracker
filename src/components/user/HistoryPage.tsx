import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import {
  formatDate,
  formatDateTime,
  formatTime12h,
  formatVitalValue,
  VITAL_LABELS,
} from '../../lib/format';
import type { ActivityLog, MedicationHistoryItem, VitalRecord } from '../../types';
import { useFeedback } from '../ui/ToastAndConfirm';

interface HistoryPayload {
  vitals: VitalRecord[];
  medicationHistory: MedicationHistoryItem[];
  activities: ActivityLog[];
}

export function HistoryPage() {
  const { notify } = useFeedback();
  const [data, setData] = useState<HistoryPayload>({
    vitals: [],
    medicationHistory: [],
    activities: [],
  });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'vitals' | 'medications' | 'activities'>('vitals');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom) qs.set('from', dateFrom);
      if (dateTo) qs.set('to', dateTo);
      const res = await apiRequest<HistoryPayload>(`/api/history?${qs.toString()}`);
      setData(res);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load health history.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-navy-900">Health History</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Chronological archive of all previous vital readings, dose logs, and daily activities.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-slate-600 mb-1">Search history</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadHistory();
              }}
              placeholder="Search readings, medicines, notes..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            />
          </div>
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">From date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-medium text-slate-600 mb-1">To date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <div className="md:col-span-2 flex gap-2">
          <button
            type="button"
            onClick={loadHistory}
            className="flex-1 py-2 text-xs font-medium text-white bg-forest-700 hover:bg-forest-800 rounded-lg"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setDateFrom('');
              setDateTo('');
            }}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { id: 'vitals' as const, label: `Vital Records (${data.vitals.length})` },
          { id: 'medications' as const, label: `Medication Logs (${data.medicationHistory.length})` },
          { id: 'activities' as const, label: `Activities (${data.activities.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-white text-navy-900 shadow-sm'
                : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading history...</div>
        ) : tab === 'vitals' ? (
          data.vitals.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No vital sign history matches your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Reading</th>
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.vitals.map((v) => (
                    <tr key={v.id}>
                      <td className="py-3 px-4 font-medium text-navy-900 whitespace-nowrap">
                        {VITAL_LABELS[v.type]}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-navy-900 whitespace-nowrap">
                        {formatVitalValue(v)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTime(v.measuredAt)}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{v.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'medications' ? (
          data.medicationHistory.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No medication history logs match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                  <tr>
                    <th className="py-3 px-4">Medication</th>
                    <th className="py-3 px-4">Dosage</th>
                    <th className="py-3 px-4">Scheduled</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Logged At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.medicationHistory.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 px-4 font-medium text-navy-900">{m.medicationName}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{m.dosage}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatDate(m.scheduledDate)} · {formatTime12h(m.scheduledTime)}
                      </td>
                      <td
                        className={`py-3 px-4 text-xs font-medium ${
                          m.status === 'TAKEN'
                            ? 'text-forest-700'
                            : m.status === 'SKIPPED'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {m.status}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatDateTime(m.recordedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : data.activities.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No activity logs match your filters.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.activities.map((a) => (
              <li key={a.id} className="py-3.5 px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-navy-900">{a.description}</p>
                  <p className="text-xs text-slate-500">{a.category}</p>
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                  {formatDateTime(a.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
