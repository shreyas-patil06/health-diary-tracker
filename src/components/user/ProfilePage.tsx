import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Save, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { getBmiGuidance, getInitials } from '../../lib/format';
import type { UserProfile } from '../../types';
import { useFeedback } from '../ui/ToastAndConfirm';

interface ProfilePageProps {
  onProfileUpdated: (fullName: string, photoUrl: string | null) => void;
}

export function ProfilePage({ onProfileUpdated }: ProfilePageProps) {
  const { notify } = useFeedback();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [email, setEmail] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    dateOfBirth: '',
    gender: '',
    heightCm: '',
    weightKg: '',
    bloodGroup: '',
    address: '',
    profilePhotoUrl: '' as string | null,
  });

  useEffect(() => {
    apiRequest<UserProfile>('/api/profile')
      .then((p) => {
        setEmail(p.email);
        setForm({
          fullName: p.fullName || '',
          phone: p.phone || '',
          dateOfBirth: p.dateOfBirth || '',
          gender: p.gender || '',
          heightCm: p.heightCm != null ? String(p.heightCm) : '',
          weightKg: p.weightKg != null ? String(p.weightKg) : '',
          bloodGroup: p.bloodGroup || '',
          address: p.address || '',
          profilePhotoUrl: p.profilePhotoUrl,
        });
      })
      .catch((err) => {
        notify(err instanceof ApiError ? err.message : 'Unable to load profile.', 'error');
      })
      .finally(() => setLoading(false));
  }, [notify]);

  const computedAge = (() => {
    if (!form.dateOfBirth) return null;
    const dob = new Date(form.dateOfBirth);
    if (Number.isNaN(dob.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    return age >= 0 ? age : null;
  })();

  const computedBmi = (() => {
    const h = Number(form.heightCm);
    const w = Number(form.weightKg);
    if (!h || !w || h <= 0 || w <= 0) return null;
    return Number((w / ((h / 100) * (h / 100))).toFixed(1));
  })();

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      notify('Please choose a PNG, JPEG, or WebP image.', 'error');
      return;
    }
    if (file.size > 1.4 * 1024 * 1024) {
      notify('Image size must be under 1.4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, profilePhotoUrl: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});

    const local: Record<string, string> = {};
    if (form.fullName.trim().length < 2) local.fullName = 'Full name is required.';
    if (form.heightCm && (Number(form.heightCm) < 30 || Number(form.heightCm) > 260)) {
      local.heightCm = 'Enter height between 30 and 260 cm.';
    }
    if (form.weightKg && (Number(form.weightKg) < 1 || Number(form.weightKg) > 450)) {
      local.weightKg = 'Enter weight between 1 and 450 kg.';
    }
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ message: string; profilePhotoUrl: string | null }>(
        '/api/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            phone: form.phone.trim(),
            dateOfBirth: form.dateOfBirth || null,
            gender: form.gender,
            heightCm: form.heightCm ? Number(form.heightCm) : null,
            weightKg: form.weightKg ? Number(form.weightKg) : null,
            bloodGroup: form.bloodGroup,
            address: form.address.trim(),
            profilePhotoUrl: form.profilePhotoUrl,
          }),
        }
      );
      onProfileUpdated(form.fullName.trim(), res.profilePhotoUrl);
      notify(res.message, 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setErrors(err.fields);
        notify(err.message, 'error');
      } else {
        notify('Unable to save profile.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-72 bg-slate-200/70 rounded-xl animate-pulse" />;
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-navy-900">My Profile</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Keep your personal details and baseline measurements up to date. Only you can view or edit
          this information.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-7"
      >
        {/* Photo upload */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-100">
          {form.profilePhotoUrl ? (
            <img
              src={form.profilePhotoUrl}
              alt={form.fullName}
              className="w-20 h-20 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-forest-900 text-white font-display font-semibold text-2xl flex items-center justify-center shrink-0">
              {getInitials(form.fullName || 'U')}
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm font-medium text-navy-900">Profile Photo</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-navy-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors">
                <Camera className="w-4 h-4" />
                Upload Photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
              {form.profilePhotoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, profilePhotoUrl: null }))}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500">PNG, JPEG, or WebP up to 1.4 MB.</p>
          </div>
        </div>

        {/* Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Full name</label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            />
            {errors.fullName && <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Email address</label>
            <input
              type="email"
              value={email}
              disabled
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Phone number</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">
              Date of birth{' '}
              {computedAge !== null && (
                <span className="text-xs font-normal text-forest-700 ml-1">
                  (Age: {computedAge})
                </span>
              )}
            </label>
            <input
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Gender</label>
            <select
              value={form.gender}
              onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            >
              <option value="">Select gender</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-binary">Non-binary</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Blood group</label>
            <select
              value={form.bloodGroup}
              onChange={(e) => setForm((f) => ({ ...f, bloodGroup: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            >
              <option value="">Select blood group</option>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Height (cm)</label>
            <input
              type="number"
              step="0.1"
              value={form.heightCm}
              onChange={(e) => setForm((f) => ({ ...f, heightCm: e.target.value }))}
              placeholder="e.g. 170"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            />
            {errors.heightCm && <p className="mt-1 text-xs text-red-700">{errors.heightCm}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              value={form.weightKg}
              onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
              placeholder="e.g. 68"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
            />
            {errors.weightKg && <p className="mt-1 text-xs text-red-700">{errors.weightKg}</p>}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-navy-900 mb-1.5">Address</label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="City, state, postal address"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 resize-y"
            />
          </div>
        </div>

        {/* Auto-calculated BMI preview */}
        <div className="p-4 rounded-lg bg-[#f4f8f6] border border-forest-600/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
          <div>
            <span className="font-medium text-navy-900">Calculated BMI: </span>
            <span className="font-mono tabular-nums font-semibold text-forest-800">
              {computedBmi ?? '—'}
            </span>
          </div>
          <span className="text-xs text-slate-600">{getBmiGuidance(computedBmi)}</span>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
