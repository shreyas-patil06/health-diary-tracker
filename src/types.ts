export type UserRole = 'USER' | 'ADMIN';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  profilePhotoUrl?: string | null;
  emailNotifications?: boolean;
  browserNotifications?: boolean;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  dateOfBirth: string | null;
  age: number | null;
  gender: string;
  heightCm: number | null;
  weightKg: number | null;
  bmi: number | null;
  bloodGroup: string;
  address: string;
  profilePhotoUrl: string | null;
  emailNotifications: boolean;
  browserNotifications: boolean;
  createdAt: string;
  updatedAt: string;
}

export type VitalType =
  | 'BLOOD_PRESSURE'
  | 'HEART_RATE'
  | 'TEMPERATURE'
  | 'BLOOD_SUGAR'
  | 'WEIGHT_HEIGHT';

export interface VitalRecord {
  id: number;
  type: VitalType;
  systolic: number | null;
  diastolic: number | null;
  heartRate: number | null;
  temperature: number | null;
  tempUnit: 'C' | 'F';
  bloodSugar: number | null;
  sugarUnit: 'mg/dL' | 'mmol/L';
  sugarType: 'FASTING' | 'POST_MEAL' | 'RANDOM' | null;
  weightKg: number | null;
  heightCm: number | null;
  bmi: number | null;
  notes: string;
  measuredAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationReminderBrief {
  id: number;
  reminderTime: string;
  daysLabel: string;
  isEnabled: boolean;
}

export interface Medication {
  id: number;
  name: string;
  category: string;
  dosage: string;
  dosageUnit: string;
  frequency: string;
  timing: string;
  startDate: string;
  endDate: string;
  instructions: string;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  reminders: MedicationReminderBrief[];
}

export interface ReminderItem {
  id: number;
  medicationId: number;
  medicationName: string;
  category: string;
  dosage: string;
  medicationActive: boolean;
  reminderTime: string;
  daysLabel: string;
  isEnabled: boolean;
  createdAt: string;
}

export interface ScheduleItem {
  reminderId: number;
  medicationId: number;
  medicationName: string;
  category: string;
  dosage: string;
  timing: string;
  instructions: string;
  reminderTime: string;
  daysLabel: string;
  scheduledDate: string;
  status: 'TAKEN' | 'SKIPPED' | 'MISSED' | 'UPCOMING';
  recordedAt: string | null;
  notes: string;
}

export interface MedicationHistoryItem {
  id: number;
  medicationId?: number;
  medicationName: string;
  category?: string;
  dosage: string;
  scheduledDate: string;
  scheduledTime: string;
  status: 'TAKEN' | 'SKIPPED' | 'MISSED';
  notes: string;
  recordedAt: string;
}

export interface ActivityLog {
  id: number;
  action: string;
  category: string;
  description: string;
  created_at: string;
  user_name?: string | null;
}

export interface DashboardSummary {
  totalVitals: number;
  activeMedications: number;
  profilePhotoUrl: string | null;
  latestBloodPressure: { systolic: number; diastolic: number; measuredAt: string } | null;
  latestHeartRate: { heartRate: number; measuredAt: string } | null;
  latestTemperature: { temperature: number; unit: 'C' | 'F'; measuredAt: string } | null;
  latestBmi: {
    bmi: number;
    weightKg: number | null;
    heightCm: number | null;
    measuredAt: string | null;
  } | null;
  todaySchedule: ScheduleItem[];
  recentActivities: ActivityLog[];
  charts: {
    bloodPressure: Array<{ systolic: number; diastolic: number; measured_at: string }>;
    heartRate: Array<{ heart_rate: number; measured_at: string }>;
  };
}

export interface ReportSummary {
  range: { startDate: string; endDate: string };
  summary: {
    totalVitals: number;
    avgSystolic: number | null;
    avgDiastolic: number | null;
    avgHeartRate: number | null;
    avgTemperatureC: number | null;
    avgBloodSugar: number | null;
    avgBmi: number | null;
    adherenceRate: number | null;
    takenCount: number;
    skippedCount: number;
    missedCount: number;
  };
  series: {
    bloodPressure: VitalRecord[];
    heartRate: VitalRecord[];
    temperature: VitalRecord[];
    bloodSugar: VitalRecord[];
    weightHeight: VitalRecord[];
  };
}

export interface AdminUserSummary {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  vitalCount: number;
  medicationCount: number;
  reminderCount?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface AdminDashboardData {
  totalUsers: number;
  activeUsers: number;
  totalVitalRecords: number;
  totalMedicationRecords: number;
  unreadMessages: number;
  recentRegistrations: Array<{
    id: number;
    fullName: string;
    email: string;
    phone: string;
    isActive: boolean;
    createdAt: string;
  }>;
  recentActivities: ActivityLog[];
}

export interface AdminReportsData {
  totals: {
    users: number;
    activeUsers: number;
    vitals: number;
    medications: number;
    reminders: number;
    messages: number;
  };
  registrationsByMonth: Array<{ month: string; count: number }>;
  vitalsByType: Array<{ type: string; count: number }>;
  medicationsByCategory: Array<{ category: string; count: number }>;
}
