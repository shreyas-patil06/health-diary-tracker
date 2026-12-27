import type { VitalRecord, VitalType } from '../types';

export const VITAL_LABELS: Record<VitalType, string> = {
  BLOOD_PRESSURE: 'Blood Pressure',
  HEART_RATE: 'Heart Rate',
  TEMPERATURE: 'Body Temperature',
  BLOOD_SUGAR: 'Blood Sugar',
  WEIGHT_HEIGHT: 'Weight & Height',
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function localDateTimeInputValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function todayInputDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatVitalValue(v: VitalRecord): string {
  switch (v.type) {
    case 'BLOOD_PRESSURE':
      return `${v.systolic}/${v.diastolic} mmHg`;
    case 'HEART_RATE':
      return `${v.heartRate} bpm`;
    case 'TEMPERATURE':
      return `${v.temperature} °${v.tempUnit}`;
    case 'BLOOD_SUGAR':
      return `${v.bloodSugar} ${v.sugarUnit} (${(v.sugarType || 'RANDOM').replace('_', ' ').toLowerCase()})`;
    case 'WEIGHT_HEIGHT':
      return `${v.weightKg} kg · ${v.heightCm} cm (BMI ${v.bmi ?? '—'})`;
  }
}

// Strictly informational reference guidance — never presented as a medical diagnosis
export function getBmiGuidance(bmi: number | null | undefined): string {
  if (bmi == null) return 'Record weight & height to see reference range';
  if (bmi < 18.5) return 'Informational range: Under 18.5 (below typical adult band)';
  if (bmi < 25) return 'Informational range: 18.5–24.9 (typical adult reference band)';
  if (bmi < 30) return 'Informational range: 25.0–29.9 (above typical adult band)';
  return 'Informational range: 30.0 or higher (consult a clinician for guidance)';
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr || '00'} ${suffix}`;
}
