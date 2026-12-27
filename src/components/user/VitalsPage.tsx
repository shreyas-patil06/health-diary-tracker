import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import {
  formatDateTime,
  formatShortDate,
  formatVitalValue,
  localDateTimeInputValue,
  VITAL_LABELS,
} from '../../lib/format';
import type { VitalRecord, VitalType } from '../../types';
import { ChartCanvas } from '../ui/ChartCanvas';
import { useFeedback } from '../ui/ToastAndConfirm';

const VITAL_TABS: Array<{ id: VitalType | 'ALL'; label: string }> = [
  { id: 'ALL', label: 'All Vitals' },
  { id: 'BLOOD_PRESSURE', label: 'Blood Pressure' },
  { id: 'HEART_RATE', label: 'Heart Rate' },
  { id: 'TEMPERATURE', label: 'Temperature' },
  { id: 'BLOOD_SUGAR', label: 'Blood Sugar' },
  { id: 'WEIGHT_HEIGHT', label: 'Weight & Height' },
];

export function VitalsPage() {
  const { notify, confirm } = useFeedback();
  const [vitals, setVitals] = useState<VitalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState<VitalType | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    type: 'BLOOD_PRESSURE' as VitalType,
    systolic: '',
    diastolic: '',
    heartRate: '',
    temperature: '',
    tempUnit: 'C' as 'C' | 'F',
    bloodSugar: '',
    sugarUnit: 'mg/dL' as 'mg/dL' | 'mmol/L',
    sugarType: 'FASTING' as 'FASTING' | 'POST_MEAL' | 'RANDOM',
    weightKg: '',
    heightCm: '',
    notes: '',
    measuredAt: localDateTimeInputValue(),
  });

  const loadVitals = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (activeType !== 'ALL') qs.set('type', activeType);
      if (search.trim()) qs.set('search', search.trim());
      if (dateFrom) qs.set('from', dateFrom);
      if (dateTo) qs.set('to', dateTo);
      const res = await apiRequest<{ vitals: VitalRecord[] }>(`/api/vitals?${qs.toString()}`);
      setVitals(res.vitals);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load vital signs.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVitals();
  }, [activeType, dateFrom, dateTo]);

  const filteredVitals = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vitals;
    return vitals.filter(
      (v) =>
        VITAL_LABELS[v.type].toLowerCase().includes(q) ||
        formatVitalValue(v).toLowerCase().includes(q) ||
        v.notes.toLowerCase().includes(q)
    );
  }, [vitals, search]);

  const openAddModal = () => {
    setEditingId(null);
    setFormErrors({});
    setForm({
      type: activeType === 'ALL' ? 'BLOOD_PRESSURE' : activeType,
      systolic: '',
      diastolic: '',
      heartRate: '',
      temperature: '',
      tempUnit: 'C',
      bloodSugar: '',
      sugarUnit: 'mg/dL',
      sugarType: 'FASTING',
      weightKg: '',
      heightCm: '',
      notes: '',
      measuredAt: localDateTimeInputValue(),
    });
    setModalOpen(true);
  };

  const openEditModal = (v: VitalRecord) => {
    setEditingId(v.id);
    setFormErrors({});
    setForm({
      type: v.type,
      systolic: v.systolic != null ? String(v.systolic) : '',
      diastolic: v.diastolic != null ? String(v.diastolic) : '',
      heartRate: v.heartRate != null ? String(v.heartRate) : '',
      temperature: v.temperature != null ? String(v.temperature) : '',
      tempUnit: v.tempUnit || 'C',
      bloodSugar: v.bloodSugar != null ? String(v.bloodSugar) : '',
      sugarUnit: v.sugarUnit || 'mg/dL',
      sugarType: v.sugarType || 'FASTING',
      weightKg: v.weightKg != null ? String(v.weightKg) : '',
      heightCm: v.heightCm != null ? String(v.heightCm) : '',
      notes: v.notes || '',
      measuredAt: v.measuredAt.slice(0, 16),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormErrors({});
    setSubmitting(true);
    try {
      const payload = {
        type: form.type,
        systolic: form.systolic ? Number(form.systolic) : null,
        diastolic: form.diastolic ? Number(form.diastolic) : null,
        heartRate: form.heartRate ? Number(form.heartRate) : null,
        temperature: form.temperature ? Number(form.temperature) : null,
        tempUnit: form.tempUnit,
        bloodSugar: form.bloodSugar ? Number(form.bloodSugar) : null,
        sugarUnit: form.sugarUnit,
        sugarType: form.type === 'BLOOD_SUGAR' ? form.sugarType : null,
        weightKg: form.weightKg ? Number(form.weightKg) : null,
        heightCm: form.heightCm ? Number(form.heightCm) : null,
        notes: form.notes.trim(),
        measuredAt: form.measuredAt,
      };
      if (editingId) {
        await apiRequest(`/api/vitals/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('Vital sign record updated.', 'success');
      } else {
        await apiRequest('/api/vitals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('Vital sign record added.', 'success');
      }
      setModalOpen(false);
      await loadVitals();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setFormErrors(err.fields);
        notify(err.message, 'error');
      } else {
        notify('Failed to save record.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (v: VitalRecord) => {
    const ok = await confirm({
      title: 'Delete vital sign record?',
      description: `Remove ${VITAL_LABELS[v.type]} (${formatVitalValue(v)}) recorded on ${formatDateTime(v.measuredAt)}? This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/vitals/${v.id}`, { method: 'DELETE' });
      notify('Vital record deleted.', 'success');
      await loadVitals();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to delete record.', 'error');
    }
  };

  const liveBmiPreview =
    form.weightKg && form.heightCm && Number(form.heightCm) > 0
      ? (
          Number(form.weightKg) /
          ((Number(form.heightCm) / 100) * (Number(form.heightCm) / 100))
        ).toFixed(1)
      : null;

  const chartConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (activeType === 'ALL' || filteredVitals.length === 0) return null;
    const asc = [...filteredVitals].reverse();
    const labels = asc.map((v) => formatShortDate(v.measuredAt));

    if (activeType === 'BLOOD_PRESSURE') {
      return {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Systolic (mmHg)',
              data: asc.map((v) => v.systolic ?? 0),
              borderColor: '#165e46',
              tension: 0.3,
              borderWidth: 2,
            },
            {
              label: 'Diastolic (mmHg)',
              data: asc.map((v) => v.diastolic ?? 0),
              borderColor: '#1e3148',
              tension: 0.3,
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
        },
      };
    }

    const labelMap: Record<Exclude<VitalType, 'BLOOD_PRESSURE'>, string> = {
      HEART_RATE: 'Heart Rate (bpm)',
      TEMPERATURE: 'Temperature',
      BLOOD_SUGAR: 'Blood Sugar',
      WEIGHT_HEIGHT: 'BMI',
    };
    const values = asc.map((v) => {
      if (activeType === 'HEART_RATE') return v.heartRate ?? 0;
      if (activeType === 'TEMPERATURE') return v.temperature ?? 0;
      if (activeType === 'BLOOD_SUGAR') return v.bloodSugar ?? 0;
      return v.bmi ?? 0;
    });

    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: labelMap[activeType],
            data: values,
            borderColor: '#1b7a5a',
            backgroundColor: 'rgba(27, 122, 90, 0.1)',
            fill: true,
            tension: 0.3,
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
      },
    };
  }, [activeType, filteredVitals]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-navy-900">Vital Signs</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track blood pressure, heart rate, temperature, blood sugar, and BMI. Readings are for
            informational tracking, not medical diagnosis.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Vital Record
        </button>
      </div>

      {/* Category tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {VITAL_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveType(tab.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeType === tab.id
                ? 'bg-white text-navy-900 shadow-sm'
                : 'text-slate-600 hover:text-navy-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-slate-600 mb-1">Search</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes or reading type..."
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
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-slate-600 mb-1">To date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
          />
        </div>
        <div className="md:col-span-1">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setDateFrom('');
              setDateTo('');
            }}
            className="w-full py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Individual Vital Trend Chart */}
      {chartConfig && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold text-navy-900 mb-3">
            {VITAL_LABELS[activeType as VitalType]} History Chart
          </h2>
          <ChartCanvas config={chartConfig} className="h-56 w-full" />
        </div>
      )}

      {/* Records Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading records...</div>
        ) : filteredVitals.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-navy-900">No vital sign records found</p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;Add Vital Record&rdquo; to log your first measurement.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Measurement</th>
                  <th className="py-3 px-4">Measured At</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVitals.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-navy-900 whitespace-nowrap">
                      {VITAL_LABELS[v.type]}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-navy-900 whitespace-nowrap">
                      {formatVitalValue(v)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(v.measuredAt)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                      {v.notes || '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(v)}
                        className="p-1.5 text-slate-500 hover:text-forest-800 hover:bg-forest-50 rounded-md transition-colors mr-1"
                        aria-label="Edit vital record"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(v)}
                        className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                        aria-label="Delete vital record"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Vital Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/60 backdrop-blur-[2px] p-4 animate-gentle-fade"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-semibold text-navy-900">
                {editingId ? 'Edit Vital Sign' : 'Add Vital Sign'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-navy-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">
                  Measurement type
                </label>
                <select
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as VitalType }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                >
                  <option value="BLOOD_PRESSURE">Blood Pressure</option>
                  <option value="HEART_RATE">Heart Rate</option>
                  <option value="TEMPERATURE">Body Temperature</option>
                  <option value="BLOOD_SUGAR">Blood Sugar</option>
                  <option value="WEIGHT_HEIGHT">Weight &amp; Height (Auto BMI)</option>
                </select>
              </div>

              {form.type === 'BLOOD_PRESSURE' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-navy-900 mb-1">
                      Systolic (mmHg)
                    </label>
                    <input
                      type="number"
                      value={form.systolic}
                      onChange={(e) => setForm((f) => ({ ...f, systolic: e.target.value }))}
                      placeholder="120"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-navy-900 mb-1">
                      Diastolic (mmHg)
                    </label>
                    <input
                      type="number"
                      value={form.diastolic}
                      onChange={(e) => setForm((f) => ({ ...f, diastolic: e.target.value }))}
                      placeholder="80"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {form.type === 'HEART_RATE' && (
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">
                    Heart rate (BPM)
                  </label>
                  <input
                    type="number"
                    value={form.heartRate}
                    onChange={(e) => setForm((f) => ({ ...f, heartRate: e.target.value }))}
                    placeholder="72"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {form.type === 'TEMPERATURE' && (
                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-navy-900 mb-1">
                      Temperature
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={form.temperature}
                      onChange={(e) => setForm((f) => ({ ...f, temperature: e.target.value }))}
                      placeholder={form.tempUnit === 'C' ? '36.8' : '98.4'}
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-navy-900 mb-1">Unit</label>
                    <select
                      value={form.tempUnit}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, tempUnit: e.target.value as 'C' | 'F' }))
                      }
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="C">°C</option>
                      <option value="F">°F</option>
                    </select>
                  </div>
                </div>
              )}

              {form.type === 'BLOOD_SUGAR' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-navy-900 mb-1">Value</label>
                    <input
                      type="number"
                      step="0.1"
                      value={form.bloodSugar}
                      onChange={(e) => setForm((f) => ({ ...f, bloodSugar: e.target.value }))}
                      placeholder="95"
                      className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-navy-900 mb-1">Unit</label>
                    <select
                      value={form.sugarUnit}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          sugarUnit: e.target.value as 'mg/dL' | 'mmol/L',
                        }))
                      }
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="mg/dL">mg/dL</option>
                      <option value="mmol/L">mmol/L</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-navy-900 mb-1">Type</label>
                    <select
                      value={form.sugarType}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          sugarType: e.target.value as 'FASTING' | 'POST_MEAL' | 'RANDOM',
                        }))
                      }
                      className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="FASTING">Fasting</option>
                      <option value="POST_MEAL">Post-meal</option>
                      <option value="RANDOM">Random</option>
                    </select>
                  </div>
                </div>
              )}

              {form.type === 'WEIGHT_HEIGHT' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-navy-900 mb-1">
                        Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={form.weightKg}
                        onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
                        placeholder="68"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-navy-900 mb-1">
                        Height (cm)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={form.heightCm}
                        onChange={(e) => setForm((f) => ({ ...f, heightCm: e.target.value }))}
                        placeholder="170"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  {liveBmiPreview && (
                    <p className="text-xs text-forest-800 bg-forest-50 px-3 py-2 rounded-lg">
                      Calculated BMI: <strong className="font-mono">{liveBmiPreview}</strong>{' '}
                      (informational reference only)
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">
                  Measurement date and time
                </label>
                <input
                  type="datetime-local"
                  value={form.measuredAt}
                  onChange={(e) => setForm((f) => ({ ...f, measuredAt: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional context (e.g., after morning walk, resting)"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              {Object.values(formErrors).length > 0 && (
                <p className="text-xs text-red-700">{Object.values(formErrors)[0]}</p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg"
                >
                  {submitting ? 'Saving...' : editingId ? 'Update Record' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
