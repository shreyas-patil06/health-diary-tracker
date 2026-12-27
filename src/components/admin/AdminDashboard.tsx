import { useEffect, useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  Activity,
  BarChart3,
  Check,
  Eye,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Pill,
  Power,
  Search,
  Settings,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../../lib/api';
import { formatDate, formatDateTime, getInitials, VITAL_LABELS } from '../../lib/format';
import type {
  AdminDashboardData,
  AdminReportsData,
  AdminUserSummary,
  AuthUser,
  ContactMessage,
  VitalType,
} from '../../types';
import { ChartCanvas } from '../ui/ChartCanvas';
import { useFeedback } from '../ui/ToastAndConfirm';
import { SettingsPage } from '../user/SettingsPage';

interface AdminDashboardProps {
  user: AuthUser;
  onLogout: () => void;
}

const ADMIN_NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Manage Users', icon: Users },
  { id: 'user-details', label: 'User Details', icon: UserCheck },
  { id: 'messages', label: 'Contact Messages', icon: Mail },
  { id: 'reports', label: 'System Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AdminDashboard({ user, onLogout }: AdminDashboardProps) {
  const { notify, confirm } = useFeedback();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [overview, setOverview] = useState<AdminDashboardData | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatus, setUserStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedUser, setSelectedUser] = useState<AdminUserSummary | null>(null);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<ContactMessage | null>(null);
  const [reports, setReports] = useState<AdminReportsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminDashboardData>('/api/admin/dashboard');
      setOverview(res);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load admin overview.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: userStatus });
      if (userSearch.trim()) qs.set('search', userSearch.trim());
      const res = await apiRequest<{ users: AdminUserSummary[] }>(
        `/api/admin/users?${qs.toString()}`
      );
      setUsers(res.users);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load users.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ messages: ContactMessage[] }>('/api/admin/messages');
      setMessages(res.messages);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load messages.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminReportsData>('/api/admin/reports');
      setReports(res);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load reports.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'dashboard') loadOverview();
    if (activeTab === 'users' || activeTab === 'user-details') loadUsers();
    if (activeTab === 'messages') loadMessages();
    if (activeTab === 'reports') loadReports();
  }, [activeTab, userStatus]);

  const handleViewUserDetails = async (u: AdminUserSummary) => {
    try {
      const res = await apiRequest<{ user: AdminUserSummary }>(`/api/admin/users/${u.id}`);
      setSelectedUser(res.user);
      setActiveTab('user-details');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to load user details.', 'error');
    }
  };

  const handleToggleUser = async (u: AdminUserSummary) => {
    const ok = await confirm({
      title: u.isActive ? 'Deactivate user account?' : 'Activate user account?',
      description: u.isActive
        ? `${u.fullName} will be signed out immediately and unable to log in until reactivated.`
        : `Restore sign-in access for ${u.fullName}?`,
      confirmLabel: u.isActive ? 'Deactivate' : 'Activate',
      destructive: u.isActive,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/admin/users/${u.id}/toggle`, { method: 'PATCH' });
      notify('Account status updated.', 'success');
      await loadUsers();
      if (selectedUser?.id === u.id) {
        setSelectedUser({ ...selectedUser, isActive: !u.isActive });
      }
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update user.', 'error');
    }
  };

  const handleDeleteUser = async (u: AdminUserSummary) => {
    const ok = await confirm({
      title: 'Delete user account?',
      description: `Permanently delete ${u.fullName} (${u.email}) and all associated records? This cannot be undone.`,
      confirmLabel: 'Delete Account',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      notify('User account deleted.', 'success');
      if (selectedUser?.id === u.id) setSelectedUser(null);
      await loadUsers();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to delete user.', 'error');
    }
  };

  const handleMarkRead = async (m: ContactMessage) => {
    try {
      await apiRequest(`/api/admin/messages/${m.id}/read`, { method: 'PATCH' });
      setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, isRead: true } : x)));
      if (selectedMessage?.id === m.id) setSelectedMessage({ ...m, isRead: true });
      notify('Message marked as read.', 'success');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to update message.', 'error');
    }
  };

  const handleDeleteMessage = async (m: ContactMessage) => {
    const ok = await confirm({
      title: 'Delete contact message?',
      description: `Remove the inquiry "${m.subject}" from ${m.name}?`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/admin/messages/${m.id}`, { method: 'DELETE' });
      notify('Message deleted.', 'success');
      if (selectedMessage?.id === m.id) setSelectedMessage(null);
      await loadMessages();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Unable to delete message.', 'error');
    }
  };

  const regChartConfig = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!reports || reports.registrationsByMonth.length === 0) return null;
    return {
      type: 'bar',
      data: {
        labels: reports.registrationsByMonth.map((r) => r.month),
        datasets: [
          {
            label: 'New Users',
            data: reports.registrationsByMonth.map((r) => r.count),
            backgroundColor: '#165e46',
            borderRadius: 5,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
    };
  }, [reports]);

  const vitalsDistConfig = useMemo<ChartConfiguration<'bar'> | null>(() => {
    if (!reports || reports.vitalsByType.length === 0) return null;
    return {
      type: 'bar',
      data: {
        labels: reports.vitalsByType.map(
          (v) => VITAL_LABELS[v.type as VitalType] || v.type
        ),
        datasets: [
          {
            label: 'Records',
            data: reports.vitalsByType.map((v) => v.count),
            backgroundColor: '#1e3148',
            borderRadius: 5,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } },
    };
  }, [reports]);

  const activeLabel = ADMIN_NAV.find((n) => n.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#f3f9f5] text-[#0c1b14]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0c1b14]/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[268px] p-3 lg:p-4 shrink-0 transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-full bg-white border border-[#dcebe2] rounded-[28px] shadow-template-card flex flex-col overflow-hidden">
          <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#e8f2ec]">
            <div>
              <span className="font-display text-base font-bold text-[#0E6B3A] tracking-tight whitespace-nowrap block">
                Health Diary Tracker
              </span>
              <span className="text-[11px] font-medium text-[#60756a] block -mt-0.5">
                Admin Console
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 text-[#60756a] hover:text-[#0c1b14] rounded-full hover:bg-[#eaf5ee]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 py-4 px-3 space-y-1.5 overflow-y-auto dashboard-scroll">
            {ADMIN_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold rounded-full transition-all text-left ${
                    active
                      ? 'bg-[#0E6B3A] text-white shadow-sm'
                      : 'text-[#314a3d] hover:text-[#0E6B3A] hover:bg-[#eaf5ee]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#e8f2ec]">
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-[#60756a] hover:text-red-700 hover:bg-red-50 rounded-full transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <div className="sticky top-0 z-30 px-4 sm:px-6 pt-3 lg:pt-4 pb-1">
          <header className="h-[64px] bg-white/95 backdrop-blur-md border border-[#dcebe2] rounded-full shadow-template-nav px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 text-[#0c1b14] hover:bg-[#eaf5ee] rounded-full"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-sm font-medium text-[#60756a] hidden sm:inline whitespace-nowrap">
                Admin Portal /
              </span>
              <span className="text-sm font-bold text-[#0c1b14] truncate">{activeLabel}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#0E6B3A] text-white text-xs font-bold flex items-center justify-center">
                {getInitials(user.fullName)}
              </div>
              <span className="hidden sm:inline text-sm font-semibold text-[#0c1b14]">
                {user.fullName}
              </span>
            </div>
          </header>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto animate-gentle-fade">
          {/* ADMIN OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">
                  Admin Dashboard
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  System-wide usage metrics. Individual patient health readings remain confidential.
                </p>
              </div>

              {loading || !overview ? (
                <div className="h-48 bg-slate-200/70 rounded-xl animate-pulse" />
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
                      <div>
                        <p className="text-xs text-slate-500">Registered Users</p>
                        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-navy-900">
                          {overview.totalUsers}
                        </p>
                      </div>
                      <Users className="w-5 h-5 text-forest-700" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
                      <div>
                        <p className="text-xs text-slate-500">Active Users</p>
                        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-navy-900">
                          {overview.activeUsers}
                        </p>
                      </div>
                      <UserCheck className="w-5 h-5 text-forest-700" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
                      <div>
                        <p className="text-xs text-slate-500">Total Vital Records</p>
                        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-navy-900">
                          {overview.totalVitalRecords}
                        </p>
                      </div>
                      <Activity className="w-5 h-5 text-forest-700" />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start justify-between">
                      <div>
                        <p className="text-xs text-slate-500">Total Medications</p>
                        <p className="mt-2 font-mono tabular-nums text-2xl font-semibold text-navy-900">
                          {overview.totalMedicationRecords}
                        </p>
                      </div>
                      <Pill className="w-5 h-5 text-forest-700" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-6">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <h2 className="font-display text-base font-semibold text-navy-900">
                          Recent Registrations
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActiveTab('users')}
                          className="text-xs font-medium text-forest-700 hover:text-forest-900"
                        >
                          Manage users
                        </button>
                      </div>
                      {overview.recentRegistrations.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">
                          No registered users yet.
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {overview.recentRegistrations.map((u) => (
                            <li key={u.id} className="py-3 flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-navy-900 truncate">
                                  {u.fullName}
                                </p>
                                <p className="text-xs text-slate-500 truncate">{u.email}</p>
                              </div>
                              <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
                                {formatDate(u.createdAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-6">
                      <h2 className="font-display text-base font-semibold text-navy-900 pb-3 border-b border-slate-100">
                        Recent System Activities
                      </h2>
                      {overview.recentActivities.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">
                          No system events logged yet.
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {overview.recentActivities.map((act) => (
                            <li key={act.id} className="py-3">
                              <p className="text-sm text-navy-900">{act.description}</p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                {act.category} · {formatDateTime(act.created_at)}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* MANAGE USERS */}
          {activeTab === 'users' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">Manage Users</h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  View registered accounts, update active status, or remove accounts. Personal health
                  measurements are not exposed to administrators.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
                  {(['all', 'active', 'inactive'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setUserStatus(st)}
                      className={`px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-md capitalize transition-colors ${
                        userStatus === st
                          ? 'bg-white text-navy-900 shadow-sm'
                          : 'text-slate-600 hover:text-navy-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && loadUsers()}
                      placeholder="Search name or email..."
                      className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={loadUsers}
                    className="px-4 py-2 text-xs font-medium text-white bg-forest-700 hover:bg-forest-800 rounded-lg"
                  >
                    Filter
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {users.length === 0 ? (
                  <p className="p-10 text-center text-sm text-slate-500">
                    No users match the current filter.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                        <tr>
                          <th className="py-3 px-4">User</th>
                          <th className="py-3 px-4">Phone</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Vitals Count</th>
                          <th className="py-3 px-4 text-right">Meds Count</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {users.map((u) => (
                          <tr key={u.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <p className="font-medium text-navy-900">{u.fullName}</p>
                              <p className="text-xs text-slate-500">{u.email}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600">
                              {u.phone || '—'}
                            </td>
                            <td className="py-3 px-4 text-xs font-medium">
                              <span className={u.isActive ? 'text-forest-700' : 'text-red-700'}>
                                {u.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {u.vitalCount}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {u.medicationCount}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleViewUserDetails(u)}
                                className="p-1.5 text-slate-500 hover:text-navy-900 hover:bg-slate-100 rounded-md mr-1"
                                title="View account details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUser(u)}
                                className="p-1.5 text-slate-500 hover:text-forest-800 hover:bg-forest-50 rounded-md mr-1"
                                title={u.isActive ? 'Deactivate' : 'Activate'}
                              >
                                <Power className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md"
                                title="Delete account"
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
            </div>
          )}

          {/* USER DETAILS (Strictly Basic Account Info Only) */}
          {activeTab === 'user-details' && (
            <div className="space-y-6 max-w-3xl">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">User Details</h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Account status and record counts only. Personal vital readings and prescriptions
                  remain strictly private.
                </p>
              </div>
              {!selectedUser ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                  <p className="text-sm text-slate-600">Select a user from Manage Users to inspect basic account information.</p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className="mt-4 px-4 py-2 text-xs font-medium text-white bg-forest-700 hover:bg-forest-800 rounded-lg"
                  >
                    Go to Manage Users
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-navy-900">
                        {selectedUser.fullName}
                      </h2>
                      <p className="text-sm text-slate-500">{selectedUser.email}</p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        selectedUser.isActive ? 'text-forest-700' : 'text-red-700'
                      }`}
                    >
                      {selectedUser.isActive ? 'Active Account' : 'Deactivated'}
                    </span>
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Phone</dt>
                      <dd className="font-mono mt-0.5">{selectedUser.phone || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Registered</dt>
                      <dd className="font-mono mt-0.5">{formatDateTime(selectedUser.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Vital Records Count</dt>
                      <dd className="font-mono tabular-nums font-semibold mt-0.5">
                        {selectedUser.vitalCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Medications Count</dt>
                      <dd className="font-mono tabular-nums font-semibold mt-0.5">
                        {selectedUser.medicationCount}
                      </dd>
                    </div>
                  </dl>
                  <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleUser(selectedUser)}
                      className="px-4 py-2 text-xs font-medium text-white bg-navy-900 hover:bg-navy-800 rounded-lg"
                    >
                      {selectedUser.isActive ? 'Deactivate Account' : 'Activate Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(selectedUser)}
                      className="px-4 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                    >
                      Delete Account
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CONTACT MESSAGES */}
          {activeTab === 'messages' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">
                  Contact Messages
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Review inquiries submitted through the public landing page.
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {messages.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">No messages received yet.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto dashboard-scroll">
                      {messages.map((m) => (
                        <li
                          key={m.id}
                          onClick={() => setSelectedMessage(m)}
                          className={`p-4 cursor-pointer transition-colors ${
                            selectedMessage?.id === m.id ? 'bg-forest-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span className={m.isRead ? '' : 'font-semibold text-forest-800'}>
                              {m.isRead ? 'Read' : 'Unread'}
                            </span>
                            <span className="font-mono">{formatDate(m.createdAt)}</span>
                          </div>
                          <p className="text-sm font-semibold text-navy-900 mt-1 truncate">
                            {m.subject}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {m.name} · {m.email}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
                  {!selectedMessage ? (
                    <p className="py-12 text-center text-sm text-slate-500">
                      Select a message to read its full content.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <div className="pb-4 border-b border-slate-100">
                        <h2 className="font-display text-lg font-semibold text-navy-900">
                          {selectedMessage.subject}
                        </h2>
                        <p className="text-xs text-slate-500 mt-1">
                          From {selectedMessage.name} ({selectedMessage.email}) ·{' '}
                          {formatDateTime(selectedMessage.createdAt)}
                        </p>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {selectedMessage.message}
                      </p>
                      <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
                        {!selectedMessage.isRead && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(selectedMessage)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-forest-700 hover:bg-forest-800 rounded-lg"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Mark as Read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(selectedMessage)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SYSTEM REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">
                  System Reports
                </h1>
                <p className="text-sm text-slate-600 mt-0.5">
                  Aggregate registration growth and feature adoption across the platform.
                </p>
              </div>
              {loading || !reports ? (
                <div className="h-56 bg-slate-200/70 rounded-xl animate-pulse" />
              ) : (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                    {[
                      { label: 'Users', val: reports.totals.users },
                      { label: 'Active', val: reports.totals.activeUsers },
                      { label: 'Vitals', val: reports.totals.vitals },
                      { label: 'Medications', val: reports.totals.medications },
                      { label: 'Reminders', val: reports.totals.reminders },
                      { label: 'Messages', val: reports.totals.messages },
                    ].map((s) => (
                      <div key={s.label} className="bg-white border border-slate-200 rounded-xl p-4">
                        <p className="text-xs text-slate-500">{s.label}</p>
                        <p className="mt-1.5 font-mono tabular-nums text-xl font-semibold text-navy-900">
                          {s.val}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-xl p-6">
                      <h2 className="font-display text-base font-semibold text-navy-900 mb-3">
                        User Registrations by Month
                      </h2>
                      {regChartConfig ? (
                        <ChartCanvas config={regChartConfig} className="h-60 w-full" />
                      ) : (
                        <div className="h-60 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                          No registrations yet
                        </div>
                      )}
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-6">
                      <h2 className="font-display text-base font-semibold text-navy-900 mb-3">
                        Vital Entries by Category
                      </h2>
                      {vitalsDistConfig ? (
                        <ChartCanvas config={vitalsDistConfig} className="h-60 w-full" />
                      ) : (
                        <div className="h-60 flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                          No vital entries yet
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ADMIN SETTINGS */}
          {activeTab === 'settings' && (
            <SettingsPage user={user} onLogout={onLogout} showNotificationPrefs={false} />
          )}
        </main>
      </div>
    </div>
  );
}
