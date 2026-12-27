import { useState } from 'react';
import {
  Activity,
  Bell,
  FileBarChart2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Settings,
  UserCircle2,
  X,
} from 'lucide-react';
import { getInitials } from '../../lib/format';
import type { AuthUser } from '../../types';
import { BrandLogo } from '../ui/BrandLogo';
import { DashboardHome } from './DashboardHome';
import { HistoryPage } from './HistoryPage';
import { MedicationsPage } from './MedicationsPage';
import { ProfilePage } from './ProfilePage';
import { RemindersPage } from './RemindersPage';
import { ReportsPage } from './ReportsPage';
import { SettingsPage } from './SettingsPage';
import { VitalsPage } from './VitalsPage';

interface UserDashboardProps {
  user: AuthUser;
  onUserUpdate: (patch: Partial<AuthUser>) => void;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: UserCircle2 },
  { id: 'vitals', label: 'Vital Signs', icon: Activity },
  { id: 'medications', label: 'Medications', icon: Pill },
  { id: 'reminders', label: 'Medication Reminders', icon: Bell },
  { id: 'history', label: 'Health History', icon: History },
  { id: 'reports', label: 'Health Reports', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function UserDashboard({ user, onUserUpdate, onLogout }: UserDashboardProps) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-[#f3f9f5] text-[#0c1b14]">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0c1b14]/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Template-matched White Rounded Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[272px] p-3 lg:p-4 shrink-0 transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-full bg-white border border-[#dcebe2] rounded-[28px] shadow-template-card flex flex-col overflow-hidden">
          <div className="h-[72px] px-5 flex items-center justify-between border-b border-[#e8f2ec]">
            <BrandLogo size="sm" />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 text-[#60756a] hover:text-[#0c1b14] rounded-full hover:bg-[#eaf5ee]"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 py-4 px-3 space-y-1.5 overflow-y-auto dashboard-scroll">
            {NAV_ITEMS.map((item) => {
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

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="sticky top-0 z-30 px-4 sm:px-6 pt-3 lg:pt-4 pb-1">
          <header className="h-[64px] bg-white/95 backdrop-blur-md border border-[#dcebe2] rounded-full shadow-template-nav px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 text-[#0c1b14] hover:bg-[#eaf5ee] rounded-full"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-sm font-medium text-[#60756a] whitespace-nowrap hidden sm:inline">
                User Portal /
              </span>
              <span className="text-sm font-bold text-[#0c1b14] truncate">{activeLabel}</span>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="flex items-center gap-2.5 hover:bg-[#eaf5ee] pl-1.5 pr-3 py-1 rounded-full transition-colors shrink-0 border border-transparent hover:border-[#cde4d6]"
            >
              {user.profilePhotoUrl ? (
                <img
                  src={user.profilePhotoUrl}
                  alt={user.fullName}
                  className="w-8 h-8 rounded-full object-cover border border-[#cde4d6]"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#0E6B3A] text-white text-xs font-bold flex items-center justify-center">
                  {getInitials(user.fullName)}
                </div>
              )}
              <span className="hidden sm:inline text-sm font-semibold text-[#0c1b14] max-w-[160px] truncate">
                {user.fullName}
              </span>
            </button>
          </header>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-7xl w-full mx-auto animate-gentle-fade">
          {activeTab === 'dashboard' && (
            <DashboardHome user={user} onNavigate={setActiveTab} />
          )}
          {activeTab === 'profile' && (
            <ProfilePage
              onProfileUpdated={(fullName, profilePhotoUrl) =>
                onUserUpdate({ fullName, profilePhotoUrl })
              }
            />
          )}
          {activeTab === 'vitals' && <VitalsPage />}
          {activeTab === 'medications' && <MedicationsPage />}
          {activeTab === 'reminders' && <RemindersPage />}
          {activeTab === 'history' && <HistoryPage />}
          {activeTab === 'reports' && <ReportsPage user={user} />}
          {activeTab === 'settings' && <SettingsPage user={user} onLogout={onLogout} />}
        </main>
      </div>
    </div>
  );
}
