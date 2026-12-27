import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  Activity,
  Check,
  HeartPulse,
  Pill,
  Plus,
  Scale,
  Thermometer,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import {
  formatDateTime,
  formatShortDate,
  formatTime12h,
  getBmiGuidance,
  getInitials,
} from '../../lib/format';
import type { AuthUser, DashboardSummary } from '../../types';
import { ChartCanvas } from '../ui/ChartCanvas';
import { useFeedback } from '../ui/ToastAndConfirm';

interface DashboardHomeProps {
  user: AuthUser;
  onNavigate: (tab: string) => void;
}

export function DashboardHome({ user, onNavigate }: DashboardHomeProps) {
  const { notify } = useFeedback();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DashboardSummary>('/api/dashboard/summary');
      setData(res);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Could not load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const handleDoseAction = async (
    reminderId: number,
    scheduledDate: string,
    status: 'TAKEN' | 'SKIPPED'
  ) => {
    setUpdatingId(reminderId);
    try {
      await apiRequest('/api/reminders/log-status', {
        method: 'POST',
        body: JSON.stringify({ reminderId, scheduledDate, status }),
      });
      notify(`Dose marked as ${status.toLowerCase()}.`, 'success');
      await loadSummary();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update dose.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const bpChartConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!data || data.charts.bloodPressure.length === 0) return null;
    const rows = data.charts.bloodPressure;
    return {
      type: 'line',
      data: {
        labels: rows.map((r) => formatShortDate(r.measured_at)),
        datasets: [
          {
            label: 'Systolic',
            data: rows.map((r) => r.systolic),
            borderColor: '#0E6B3A',
            backgroundColor: 'rgba(14, 107, 58, 0.1)',
            fill: true,
            tension: 0.36,
            borderWidth: 2.5,
            pointRadius: 3.5,
          },
          {
            label: 'Diastolic',
            data: rows.map((r) => r.diastolic),
            borderColor: '#1f4d3a',
            tension: 0.36,
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } },
        },
        scales: {
          y: { beginAtZero: false, grid: { color: '#e6f1ea' } },
          x: { grid: { display: false } },
        },
      },
    };
  }, [data]);

  const hrChartConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!data || data.charts.heartRate.length === 0) return null;
    const rows = data.charts.heartRate;
    return {
      type: 'line',
      data: {
        labels: rows.map((r) => formatShortDate(r.measured_at)),
        datasets: [
          {
            label: 'Heart Rate (BPM)',
            data: rows.map((r) => r.heart_rate),
            borderColor: '#158048',
            backgroundColor: 'rgba(21, 128, 72, 0.12)',
            fill: true,
            tension: 0.36,
            borderWidth: 2.5,
            pointRadius: 3.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: false, grid: { color: '#e6f1ea' } },
          x: { grid: { display: false } },
        },
      },
    };
  }, [data]);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 bg-white/80 rounded-[28px]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 bg-white/80 rounded-[24px]" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner matching hero soft-mint aesthetic */}
      <div className="bg-white border border-[#dcebe2] rounded-[28px] shadow-template-card p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          {data.profilePhotoUrl ? (
            <img
              src={data.profilePhotoUrl}
              alt={user.fullName}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#cbe8d7] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#e3f3ea] text-[#0E6B3A] border-2 border-[#cbe8d7] font-display font-bold text-xl flex items-center justify-center shrink-0">
              {getInitials(user.fullName)}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0E6B3A]">Personal Health Overview</p>
            <h1 className="font-display text-2xl font-bold text-[#0c1b14] truncate mt-0.5">
              Welcome back, {user.fullName}
            </h1>
            <p className="text-xs text-[#60756a] mt-0.5">
              Live summary generated from your saved database records.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('vitals')}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Log Vital
          </button>
          <button
            type="button"
            onClick={() => onNavigate('medications')}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-[#0E6B3A] bg-white border border-[#0E6B3A]/40 hover:bg-[#e3f3ea] rounded-full transition-colors whitespace-nowrap"
          >
            Add Medication
          </button>
        </div>
      </div>

      {/* KPI Metrics Grid with soft mint circular icon wells */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {[
          {
            label: 'Total Vital Records',
            value: String(data.totalVitals),
            sub: 'Saved in your history',
            icon: Activity,
          },
          {
            label: 'Active Medications',
            value: String(data.activeMedications),
            sub: 'Currently scheduled',
            icon: Pill,
          },
          {
            label: 'Latest Blood Pressure',
            value: data.latestBloodPressure
              ? `${data.latestBloodPressure.systolic}/${data.latestBloodPressure.diastolic}`
              : '—',
            unit: data.latestBloodPressure ? 'mmHg' : '',
            sub: data.latestBloodPressure
              ? formatDateTime(data.latestBloodPressure.measuredAt)
              : 'No reading yet',
            icon: HeartPulse,
          },
          {
            label: 'Latest Heart Rate',
            value: data.latestHeartRate ? String(data.latestHeartRate.heartRate) : '—',
            unit: data.latestHeartRate ? 'bpm' : '',
            sub: data.latestHeartRate
              ? formatDateTime(data.latestHeartRate.measuredAt)
              : 'No reading yet',
            icon: HeartPulse,
          },
          {
            label: 'Latest Body Temperature',
            value: data.latestTemperature
              ? `${data.latestTemperature.temperature} °${data.latestTemperature.unit}`
              : '—',
            sub: data.latestTemperature
              ? formatDateTime(data.latestTemperature.measuredAt)
              : 'No reading yet',
            icon: Thermometer,
          },
          {
            label: 'Latest BMI',
            value: data.latestBmi ? String(data.latestBmi.bmi) : '—',
            sub: getBmiGuidance(data.latestBmi?.bmi),
            icon: Scale,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white border border-[#dcebe2] rounded-[24px] shadow-template-card p-5 flex items-start justify-between gap-4 hover:shadow-template-card-hover transition-shadow"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#60756a]">{kpi.label}</p>
                <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0c1b14]">
                  {kpi.value}
                  {kpi.unit && (
                    <span className="text-xs font-sans font-normal text-[#60756a] ml-1.5">
                      {kpi.unit}
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-[#60756a] truncate">{kpi.sub}</p>
              </div>
              <div className="w-11 h-11 rounded-full bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Today's Schedule + Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#dcebe2] rounded-[24px] shadow-template-card p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#e8f2ec]">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0c1b14]">
                Today&apos;s Medication Schedule
              </h2>
              <p className="text-xs text-[#60756a] mt-0.5">
                Mark scheduled doses as taken or skipped.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="text-xs font-semibold text-[#0E6B3A] hover:text-[#0a542d] whitespace-nowrap"
            >
              Manage reminders
            </button>
          </div>

          {data.todaySchedule.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-[#0c1b14]">
                No reminders scheduled for today
              </p>
              <p className="text-xs text-[#60756a] mt-1">
                Add a medication and configure reminder times to build your daily checklist.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="mt-4 px-5 py-2 text-xs font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full transition-colors"
              >
                Set Reminder
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#eef5f0]">
              {data.todaySchedule.map((item) => (
                <div
                  key={`${item.reminderId}-${item.scheduledDate}`}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[#60756a]">
                      <span className="font-mono tabular-nums font-bold text-[#0c1b14]">
                        {formatTime12h(item.reminderTime)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.dosage}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#0E6B3A]">{item.status}</span>
                    </div>
                    <p className="text-sm font-semibold text-[#0c1b14] mt-0.5 truncate">
                      {item.medicationName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={updatingId === item.reminderId || item.status === 'TAKEN'}
                      onClick={() =>
                        handleDoseAction(item.reminderId, item.scheduledDate, 'TAKEN')
                      }
                      className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                        item.status === 'TAKEN'
                          ? 'bg-[#e3f3ea] text-[#0E6B3A] cursor-default'
                          : 'bg-[#0E6B3A] text-white hover:bg-[#0a542d]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {item.status === 'TAKEN' ? 'Taken' : 'Take'}
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === item.reminderId || item.status === 'SKIPPED'}
                      onClick={() =>
                        handleDoseAction(item.reminderId, item.scheduledDate, 'SKIPPED')
                      }
                      className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                        item.status === 'SKIPPED'
                          ? 'bg-amber-100 text-amber-900 cursor-default'
                          : 'bg-[#f2f7f4] text-[#41544a] hover:bg-[#e3f0e8]'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                      {item.status === 'SKIPPED' ? 'Skipped' : 'Skip'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-[#dcebe2] rounded-[24px] shadow-template-card p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#e8f2ec]">
            <h2 className="font-display text-lg font-bold text-[#0c1b14]">
              Recent Health Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[#0E6B3A] hover:text-[#0a542d] whitespace-nowrap"
            >
              View history
            </button>
          </div>
          {data.recentActivities.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#60756a]">
              Your recent actions will appear here as you log vitals and medications.
            </p>
          ) : (
            <ul className="divide-y divide-[#eef5f0]">
              {data.recentActivities.map((act) => (
                <li key={act.id} className="py-3">
                  <p className="text-sm text-[#0c1b14]">{act.description}</p>
                  <p className="text-xs text-[#60756a] mt-0.5 font-mono tabular-nums">
                    {formatDateTime(act.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Progress Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#dcebe2] rounded-[24px] shadow-template-card p-6">
          <h2 className="font-display text-lg font-bold text-[#0c1b14]">Blood Pressure Trend</h2>
          <p className="text-xs text-[#60756a] mt-0.5 mb-4">
            Informational tracking across your last 10 blood pressure entries.
          </p>
          {bpChartConfig ? (
            <ChartCanvas config={bpChartConfig} className="h-60 w-full" />
          ) : (
            <div className="h-60 flex flex-col items-center justify-center border border-dashed border-[#c7dfd0] rounded-2xl text-center px-4">
              <p className="text-sm text-[#60756a]">No blood pressure records yet</p>
              <button
                type="button"
                onClick={() => onNavigate('vitals')}
                className="mt-3 text-xs font-semibold text-[#0E6B3A] hover:text-[#0a542d]"
              >
                Log First Blood Pressure Reading
              </button>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#dcebe2] rounded-[24px] shadow-template-card p-6">
          <h2 className="font-display text-lg font-bold text-[#0c1b14]">Heart Rate Trend</h2>
          <p className="text-xs text-[#60756a] mt-0.5 mb-4">
            Beats per minute across your last 10 logged heart rate readings.
          </p>
          {hrChartConfig ? (
            <ChartCanvas config={hrChartConfig} className="h-60 w-full" />
          ) : (
            <div className="h-60 flex flex-col items-center justify-center border border-dashed border-[#c7dfd0] rounded-2xl text-center px-4">
              <p className="text-sm text-[#60756a]">No heart rate records yet</p>
              <button
                type="button"
                onClick={() => onNavigate('vitals')}
                className="mt-3 text-xs font-semibold text-[#0E6B3A] hover:text-[#0a542d]"
              >
                Log First Heart Rate Reading
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
