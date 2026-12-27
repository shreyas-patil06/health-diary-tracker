import { useEffect, useState, type FormEvent } from 'react';
import { Eye, Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { formatDate, formatTime12h, todayInputDate } from '../../lib/format';
import type { Medication } from '../../types';
import { useFeedback } from '../ui/ToastAndConfirm';

const CATEGORIES = [
  'General',
  'Vitamin / Supplement',
  'Pain Relief',
  'Antibiotic',
  'Cardiovascular',
  'Metabolic',
  'Allergy',
  'Respiratory',
  'Other',
];

const DOSAGE_UNITS = ['mg', 'mcg', 'g', 'mL', 'tablet', 'capsule', 'drops', 'IU'];

export function MedicationsPage() {
  const { notify, confirm } = useFeedback();
  const [meds, setMeds] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [detailMed, setDetailMed] = useState<Medication | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reminderInput, setReminderInput] = useState('08:00');
  const [form, setForm] = useState({
    name: '',
    category: 'General',
    dosage: '',
    dosageUnit: 'mg',
    frequency: 'Once daily',
    timing: 'After breakfast',
    startDate: todayInputDate(),
    endDate: '',
    instructions: '',
    notes: '',
    isActive: true,
    reminderTimes: [] as string[],
  });

  const loadMedications = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: statusFilter });
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ medications: Medication[] }>(
        `/api/medications?${qs.toString()}`
      );
      setMeds(res.medications);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load medications.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMedications();
  }, [statusFilter]);

  const displayed = meds.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.instructions.toLowerCase().includes(q)
    );
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      name: '',
      category: 'General',
      dosage: '',
      dosageUnit: 'mg',
      frequency: 'Once daily',
      timing: 'After breakfast',
      startDate: todayInputDate(),
      endDate: '',
      instructions: '',
      notes: '',
      isActive: true,
      reminderTimes: [],
    });
    setModalOpen(true);
  };

  const openEdit = (m: Medication) => {
    setEditingId(m.id);
    setForm({
      name: m.name,
      category: m.category,
      dosage: m.dosage,
      dosageUnit: m.dosageUnit,
      frequency: m.frequency,
      timing: m.timing,
      startDate: m.startDate,
      endDate: m.endDate || '',
      instructions: m.instructions || '',
      notes: m.notes || '',
      isActive: m.isActive,
      reminderTimes: m.reminders.map((r) => r.reminderTime),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.dosage.trim()) {
      notify('Medicine name and dosage are required.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      if (editingId) {
        await apiRequest(`/api/medications/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('Medication updated.', 'success');
      } else {
        await apiRequest('/api/medications', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('Medication added.', 'success');
      }
      setModalOpen(false);
      await loadMedications();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to save medication.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (m: Medication) => {
    try {
      await apiRequest(`/api/medications/${m.id}/toggle`, { method: 'PATCH' });
      notify(
        m.isActive ? `${m.name} marked completed.` : `${m.name} reactivated.`,
        'success'
      );
      await loadMedications();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update status.', 'error');
    }
  };

  const handleDelete = async (m: Medication) => {
    const ok = await confirm({
      title: 'Delete medication?',
      description: `Remove ${m.name} and its associated reminders and history from your account?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/medications/${m.id}`, { method: 'DELETE' });
      notify('Medication deleted.', 'success');
      await loadMedications();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to delete medication.', 'error');
    }
  };

  const addReminderChip = () => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderInput)) return;
    if (!form.reminderTimes.includes(reminderInput)) {
      setForm((f) => ({
        ...f,
        reminderTimes: [...f.reminderTimes, reminderInput].sort(),
      }));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-navy-900">Medications</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Organize active and completed medicines with dosage, timing, and instructions.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Medication
        </button>
      </div>

      {/* Filter & search bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(['all', 'active', 'completed'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-4 py-1.5 text-xs sm:text-sm font-medium rounded-md capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search medicines..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
          />
        </div>
      </div>

      {/* Medications Grid */}
      {loading ? (
        <div className="h-48 bg-slate-200/70 rounded-xl animate-pulse" />
      ) : displayed.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-sm font-medium text-navy-900">No medications found</p>
          <p className="text-xs text-slate-500 mt-1">
            Add your first medication to track dosage and daily reminders.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayed.map((m) => (
            <div
              key={m.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{m.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={m.isActive ? 'text-forest-700 font-medium' : 'text-slate-500'}>
                        {m.isActive ? 'Active' : 'Completed'}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-navy-900 mt-1 truncate">
                      {m.name}
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-medium text-navy-900 whitespace-nowrap">
                    {m.dosage} {m.dosageUnit}
                  </span>
                </div>

                <p className="mt-2.5 text-sm text-slate-600">
                  {m.frequency} · {m.timing}
                </p>
                <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                  {formatDate(m.startDate)}
                  {m.endDate ? ` to ${formatDate(m.endDate)}` : ' · Ongoing'}
                </p>

                {m.reminders.length > 0 && (
                  <p className="mt-2 text-xs text-forest-800">
                    Reminders: {m.reminders.map((r) => formatTime12h(r.reminderTime)).join(', ')}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-1 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDetailMed(m)}
                  className="p-1.5 text-slate-500 hover:text-navy-900 hover:bg-slate-100 rounded-md"
                  aria-label="View details"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleActive(m)}
                  className="p-1.5 text-slate-500 hover:text-forest-800 hover:bg-forest-50 rounded-md"
                  aria-label={m.isActive ? 'Mark completed' : 'Reactivate'}
                  title={m.isActive ? 'Mark completed' : 'Reactivate'}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(m)}
                  className="p-1.5 text-slate-500 hover:text-forest-800 hover:bg-forest-50 rounded-md"
                  aria-label="Edit medication"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(m)}
                  className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                  aria-label="Delete medication"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Details modal */}
      {detailMed && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-md w-full p-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <p className="text-xs text-slate-500">
                  {detailMed.category} · {detailMed.isActive ? 'Active' : 'Completed'}
                </p>
                <h2 className="font-display text-xl font-semibold text-navy-900 mt-0.5">
                  {detailMed.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailMed(null)}
                className="p-1 text-slate-500 hover:text-navy-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Dosage</dt>
                <dd className="font-mono text-navy-900">
                  {detailMed.dosage} {detailMed.dosageUnit}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Frequency</dt>
                <dd className="text-navy-900">{detailMed.frequency}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Timing</dt>
                <dd className="text-navy-900">{detailMed.timing}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500">Duration</dt>
                <dd className="font-mono text-xs text-navy-900">
                  {formatDate(detailMed.startDate)}
                  {detailMed.endDate ? ` – ${formatDate(detailMed.endDate)}` : ' (Ongoing)'}
                </dd>
              </div>
              {detailMed.instructions && (
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500 text-xs mb-1">Instructions</dt>
                  <dd className="text-navy-900">{detailMed.instructions}</dd>
                </div>
              )}
              {detailMed.notes && (
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500 text-xs mb-1">Notes</dt>
                  <dd className="text-navy-900">{detailMed.notes}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailMed(null)}
                className="px-4 py-2 text-sm font-medium text-white bg-forest-700 hover:bg-forest-800 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-semibold text-navy-900">
                {editingId ? 'Edit Medication' : 'Add Medication'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">
                    Medicine name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Vitamin D3"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Dosage</label>
                  <input
                    type="text"
                    required
                    value={form.dosage}
                    onChange={(e) => setForm((f) => ({ ...f, dosage: e.target.value }))}
                    placeholder="e.g. 500"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Unit</label>
                  <select
                    value={form.dosageUnit}
                    onChange={(e) => setForm((f) => ({ ...f, dosageUnit: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    {DOSAGE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Frequency</label>
                  <select
                    value={form.frequency}
                    onChange={(e) => setForm((f) => ({ ...f, frequency: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Once daily">Once daily</option>
                    <option value="Twice daily">Twice daily</option>
                    <option value="Three times daily">Three times daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="As needed">As needed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">
                    Medicine timing
                  </label>
                  <input
                    type="text"
                    value={form.timing}
                    onChange={(e) => setForm((f) => ({ ...f, timing: e.target.value }))}
                    placeholder="After breakfast"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Start date</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">
                    End date (optional)
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {!editingId && (
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">
                    Initial daily reminder times (optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={reminderInput}
                      onChange={(e) => setReminderInput(e.target.value)}
                      className="px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={addReminderChip}
                      className="px-3.5 py-2 text-xs font-medium text-navy-900 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      Add time
                    </button>
                  </div>
                  {form.reminderTimes.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {form.reminderTimes.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              reminderTimes: f.reminderTimes.filter((x) => x !== t),
                            }))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-forest-50 text-forest-900 rounded-md font-mono"
                        >
                          {formatTime12h(t)} <X className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Instructions</label>
                <input
                  type="text"
                  value={form.instructions}
                  onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
                  placeholder="e.g. Take with a full glass of water"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">
                  Additional notes
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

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
                  {submitting ? 'Saving...' : editingId ? 'Update Medication' : 'Save Medication'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
