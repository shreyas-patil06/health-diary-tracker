import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import { Download } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiRequest, ApiError } from '../../lib/api';
import { formatDate, formatShortDate, formatVitalValue, VITAL_LABELS } from '../../lib/format';
import type { AuthUser, ReportSummary } from '../../types';
import { ChartCanvas } from '../ui/ChartCanvas';
import { useFeedback } from '../ui/ToastAndConfirm';

interface ReportsPageProps {
  user: AuthUser;
}

export function ReportsPage({ user }: ReportsPageProps) {
  const { notify } = useFeedback();
  const [rangePreset, setRangePreset] = useState<'7' | '30' | 'custom'>('30');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (rangePreset === 'custom' && customFrom && customTo) {
        qs.set('from', customFrom);
        qs.set('to', customTo);
      } else {
        qs.set('days', rangePreset === '7' ? '7' : '30');
      }
      const res = await apiRequest<ReportSummary>(`/api/reports/summary?${qs.toString()}`);
      setReport(res);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to generate report.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (rangePreset !== 'custom') {
      loadReport();
    }
  }, [rangePreset]);

  const handleDownloadPdf = () => {
    if (!report) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.setTextColor(11, 51, 38);
    doc.text('Health Diary Tracker — Summary Report', 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(70, 80, 90);
    doc.text(`Account: ${user.fullName} (${user.email})`, 14, 28);
    doc.text(
      `Date Range: ${formatDate(report.range.startDate)} to ${formatDate(report.range.endDate)}`,
      14,
      34
    );
    doc.text(
      'Note: Informational wellness summary only. Not a medical diagnosis.',
      14,
      40
    );

    autoTable(doc, {
      startY: 46,
      head: [['Metric', 'Value']],
      body: [
        ['Total Vital Records', String(report.summary.totalVitals)],
        [
          'Average Blood Pressure',
          report.summary.avgSystolic != null && report.summary.avgDiastolic != null
            ? `${report.summary.avgSystolic}/${report.summary.avgDiastolic} mmHg`
            : 'No data',
        ],
        [
          'Average Heart Rate',
          report.summary.avgHeartRate != null ? `${report.summary.avgHeartRate} bpm` : 'No data',
        ],
        [
          'Average Temperature',
          report.summary.avgTemperatureC != null
            ? `${report.summary.avgTemperatureC} °C`
            : 'No data',
        ],
        [
          'Average Blood Sugar',
          report.summary.avgBloodSugar != null ? `${report.summary.avgBloodSugar}` : 'No data',
        ],
        [
          'Average BMI',
          report.summary.avgBmi != null ? String(report.summary.avgBmi) : 'No data',
        ],
        [
          'Medication Adherence',
          report.summary.adherenceRate != null
            ? `${report.summary.adherenceRate}% (${report.summary.takenCount} taken, ${report.summary.skippedCount} skipped, ${report.summary.missedCount} missed)`
            : 'No dose logs',
        ],
      ],
      headStyles: { fillColor: [22, 94, 70] },
    });

    const allVitals = [
      ...report.series.bloodPressure,
      ...report.series.heartRate,
      ...report.series.temperature,
      ...report.series.bloodSugar,
      ...report.series.weightHeight,
    ].sort((a, b) => a.measuredAt.localeCompare(b.measuredAt));

    if (allVitals.length > 0) {
      const nextY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 110;
      autoTable(doc, {
        startY: nextY + 10,
        head: [['Date', 'Type', 'Reading', 'Notes']],
        body: allVitals.map((v) => [
          formatDate(v.measuredAt),
          VITAL_LABELS[v.type],
          formatVitalValue(v),
          v.notes || '-',
        ]),
        headStyles: { fillColor: [19, 34, 53] },
        styles: { fontSize: 8.5 },
      });
    }

    doc.save(`health-report-${report.range.startDate}-to-${report.range.endDate}.pdf`);
    notify('PDF report downloaded.', 'success');
  };

  const bpConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!report || report.series.bloodPressure.length === 0) return null;
    return {
      type: 'line',
      data: {
        labels: report.series.bloodPressure.map((v) => formatShortDate(v.measuredAt)),
        datasets: [
          {
            label: 'Systolic',
            data: report.series.bloodPressure.map((v) => v.systolic ?? 0),
            borderColor: '#165e46',
            tension: 0.3,
          },
          {
            label: 'Diastolic',
            data: report.series.bloodPressure.map((v) => v.diastolic ?? 0),
            borderColor: '#1e3148',
            tension: 0.3,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    };
  }, [report]);

  const hrConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!report || report.series.heartRate.length === 0) return null;
    return {
      type: 'line',
      data: {
        labels: report.series.heartRate.map((v) => formatShortDate(v.measuredAt)),
        datasets: [
          {
            label: 'Heart Rate (bpm)',
            data: report.series.heartRate.map((v) => v.heartRate ?? 0),
            borderColor: '#1b7a5a',
            backgroundColor: 'rgba(27, 122, 90, 0.12)',
            fill: true,
            tension: 0.3,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    };
  }, [report]);

  const sugarConfig = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!report || report.series.bloodSugar.length === 0) return null;
    return {
      type: 'bar',
      data: {
        labels: report.series.bloodSugar.map((v) => formatShortDate(v.measuredAt)),
        datasets: [
          {
            label: 'Blood Sugar',
            data: report.series.bloodSugar.map((v) => v.bloodSugar ?? 0),
            backgroundColor: '#165e46',
            borderRadius: 4,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    };
  }, [report]);

  const adherenceConfig = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!report) return null;
    const { takenCount, skippedCount, missedCount } = report.summary;
    if (takenCount + skippedCount + missedCount === 0) return null;
    return {
      type: 'bar',
      data: {
        labels: ['Taken', 'Skipped', 'Missed'],
        datasets: [
          {
            label: 'Doses',
            data: [takenCount, skippedCount, missedCount],
            backgroundColor: ['#165e46', '#d97706', '#dc2626'],
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
      },
    };
  }, [report]);

  const tempConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!report || report.series.temperature.length === 0) return null;
    return {
      type: 'line',
      data: {
        labels: report.series.temperature.map((v) => formatShortDate(v.measuredAt)),
        datasets: [
          {
            label: 'Temperature (°C equiv)',
            data: report.series.temperature.map((v) =>
              v.tempUnit === 'F'
                ? Number((((v.temperature ?? 0) - 32) * (5 / 9)).toFixed(1))
                : v.temperature ?? 0
            ),
            borderColor: '#2d445f',
            tension: 0.3,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    };
  }, [report]);

  const bmiConfig = useMemo<ChartConfiguration<'line'> | null>(() => {
    if (!report || report.series.weightHeight.length === 0) return null;
    return {
      type: 'line',
      data: {
        labels: report.series.weightHeight.map((v) => formatShortDate(v.measuredAt)),
        datasets: [
          {
            label: 'BMI',
            data: report.series.weightHeight.map((v) => v.bmi ?? 0),
            borderColor: '#1b7a5a',
            tension: 0.3,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false },
    };
  }, [report]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-navy-900">Health Reports</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Weekly, monthly, and custom range summaries generated directly from your saved records.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={!report || loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          Download PDF Report
        </button>
      </div>

      {/* Range selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {[
            { id: '7' as const, label: 'Weekly (7 days)' },
            { id: '30' as const, label: 'Monthly (30 days)' },
            { id: 'custom' as const, label: 'Custom range' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRangePreset(opt.id)}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                rangePreset === opt.id
                  ? 'bg-white text-navy-900 shadow-sm'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {rangePreset === 'custom' && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">From</label>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">To</label>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="button"
              onClick={loadReport}
              disabled={!customFrom || !customTo}
              className="px-4 py-2 text-xs font-medium text-white bg-navy-900 hover:bg-navy-800 disabled:opacity-50 rounded-lg"
            >
              Generate
            </button>
          </div>
        )}
      </div>

      {loading || !report ? (
        <div className="h-60 bg-slate-200/70 rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Avg Blood Pressure</p>
              <p className="mt-2 font-mono tabular-nums text-xl font-semibold text-navy-900">
                {report.summary.avgSystolic != null
                  ? `${report.summary.avgSystolic}/${report.summary.avgDiastolic}`
                  : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Avg Heart Rate</p>
              <p className="mt-2 font-mono tabular-nums text-xl font-semibold text-navy-900">
                {report.summary.avgHeartRate != null ? `${report.summary.avgHeartRate} bpm` : '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Avg BMI</p>
              <p className="mt-2 font-mono tabular-nums text-xl font-semibold text-navy-900">
                {report.summary.avgBmi ?? '—'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">Medication Adherence</p>
              <p className="mt-2 font-mono tabular-nums text-xl font-semibold text-navy-900">
                {report.summary.adherenceRate != null
                  ? `${report.summary.adherenceRate}%`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ChartCard title="Blood Pressure Trends" config={bpConfig} empty="No BP readings in range" />
            <ChartCard title="Heart Rate Trends" config={hrConfig} empty="No HR readings in range" />
            <ChartCard title="Temperature Trends (°C)" config={tempConfig} empty="No temperature readings in range" />
            <ChartCard title="Blood Sugar Readings" config={sugarConfig} empty="No blood sugar readings in range" />
            <ChartCard title="Weight & BMI Trends" config={bmiConfig} empty="No BMI readings in range" />
            <ChartCard
              title="Medication Adherence Summary"
              config={adherenceConfig}
              empty="No dose logs recorded in range"
            />
          </div>
        </>
      )}
    </div>
  );
}

function ChartCard({
  title,
  config,
  empty,
}: {
  title: string;
  config: ChartConfiguration<'line' | 'bar'> | null;
  empty: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6">
      <h2 className="font-display text-base font-semibold text-navy-900 mb-3">{title}</h2>
      {config ? (
        <ChartCanvas config={config} className="h-56 w-full" />
      ) : (
        <div className="h-56 flex items-center justify-center border border-dashed border-slate-200 rounded-lg text-sm text-slate-500">
          {empty}
        </div>
      )}
    </div>
  );
}
