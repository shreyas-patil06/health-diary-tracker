import { useEffect, useState } from 'react';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AuthView } from './components/AuthView';
import { LandingPage } from './components/LandingPage';
import { FeedbackProvider, useFeedback } from './components/ui/ToastAndConfirm';
import { UserDashboard } from './components/user/UserDashboard';
import { apiRequest, setAuthToken } from './lib/api';
import type { AuthUser } from './types';

type AppRoute =
  | { name: 'landing' }
  | { name: 'auth'; mode: 'login' | 'register' | 'admin' }
  | { name: 'user-dashboard' }
  | { name: 'admin-dashboard' };

function AppContent() {
  const { notify } = useFeedback();
  const [route, setRoute] = useState<AppRoute>({ name: 'landing' });
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        setCurrentUser(res.user);
        setRoute(
          res.user.role === 'ADMIN'
            ? { name: 'admin-dashboard' }
            : { name: 'user-dashboard' }
        );
      })
      .catch(() => {
        // No active server session cookie — remain on landing page
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = (user: AuthUser) => {
    setCurrentUser(user);
    if (user.role === 'ADMIN') {
      setRoute({ name: 'admin-dashboard' });
    } else {
      setRoute({ name: 'user-dashboard' });
    }
    window.scrollTo({ top: 0 });
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless of network outcome
    }
    setAuthToken(null);
    setCurrentUser(null);
    setRoute({ name: 'landing' });
    notify('You have been signed out.', 'info');
    window.scrollTo({ top: 0 });
  };

  const handleUserUpdate = (patch: Partial<AuthUser>) => {
    setCurrentUser((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#f3f9f5] flex items-center justify-center">
        <div className="text-sm font-medium text-[#314a3d]">Loading Health Diary Tracker...</div>
      </div>
    );
  }

  if (route.name === 'auth') {
    return (
      <AuthView
        initialMode={route.mode}
        onBack={() => setRoute({ name: 'landing' })}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (route.name === 'user-dashboard' && currentUser && currentUser.role === 'USER') {
    return (
      <UserDashboard
        user={currentUser}
        onUserUpdate={handleUserUpdate}
        onLogout={handleLogout}
      />
    );
  }

  if (route.name === 'admin-dashboard' && currentUser && currentUser.role === 'ADMIN') {
    return <AdminDashboard user={currentUser} onLogout={handleLogout} />;
  }

  return (
    <LandingPage
      onOpenAuth={(mode) => {
        setRoute({ name: 'auth', mode });
        window.scrollTo({ top: 0 });
      }}
    />
  );
}

export default function App() {
  return (
    <FeedbackProvider>
      <AppContent />
    </FeedbackProvider>
  );
}
