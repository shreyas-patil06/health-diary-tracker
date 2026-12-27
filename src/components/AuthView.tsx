import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError, setAuthToken } from '../lib/api';
import type { AuthUser } from '../types';
import { HeroIllustration } from './landing/HeroIllustration';
import { useFeedback } from './ui/ToastAndConfirm';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'admin';

interface AuthViewProps {
  initialMode: 'login' | 'register' | 'admin';
  onBack: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthView({ initialMode, onBack, onAuthenticated }: AuthViewProps) {
  const { notify } = useFeedback();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Admin bootstrap status (when ADMIN_SETUP_PASSWORD is not configured)
  const [adminClaimed, setAdminClaimed] = useState<boolean | null>(null);

  // Form states
  const [loginForm, setLoginForm] = useState({ email: '', password: '', rememberMe: false });
  const [registerForm, setRegisterForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    acceptedTerms: false,
  });
  const [adminSetupForm, setAdminSetupForm] = useState({
    fullName: 'Administrator',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetForm, setResetForm] = useState({ token: '', password: '', confirmPassword: '' });

  useEffect(() => {
    setMode(initialMode);
    setBanner(null);
    setErrors({});
  }, [initialMode]);

  useEffect(() => {
    if (mode === 'admin') {
      apiRequest<{ claimed: boolean; envConfigured: boolean }>('/api/auth/admin-status')
        .then((res) => setAdminClaimed(res.claimed))
        .catch(() => setAdminClaimed(true));
    }
  }, [mode]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrors({});
    setBanner(null);
  };

  const getPasswordStrength = (pw: string): { label: string; score: number } => {
    if (!pw) return { label: '', score: 0 };
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    if (score <= 2) return { label: 'Weak', score: 1 };
    if (score <= 3) return { label: 'Moderate', score: 2 };
    return { label: 'Strong', score: 3 };
  };

  const handleLogin = async (e: FormEvent, isAdminPortal: boolean) => {
    e.preventDefault();
    setErrors({});
    setBanner(null);
    if (!loginForm.email.trim() || !loginForm.password) {
      setErrors({
        email: !loginForm.email.trim() ? 'Email is required.' : '',
        password: !loginForm.password ? 'Password is required.' : '',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginForm.email,
          password: loginForm.password,
          rememberMe: loginForm.rememberMe,
          portal: isAdminPortal ? 'ADMIN' : 'USER',
        }),
      });
      setAuthToken(res.token);
      notify(`Welcome back, ${res.user.fullName}.`, 'success');
      onAuthenticated(res.user);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to sign in.';
      setBanner({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSetup = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setBanner(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify(adminSetupForm),
      });
      setAuthToken(res.token);
      notify('Administrator account created and signed in.', 'success');
      onAuthenticated(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setErrors(err.fields);
        setBanner({ type: 'error', text: err.message });
      } else {
        setBanner({ type: 'error', text: 'Failed to set up administrator account.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setBanner(null);

    const local: Record<string, string> = {};
    if (registerForm.fullName.trim().length < 2) local.fullName = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registerForm.email.trim())) {
      local.email = 'Enter a valid email address.';
    }
    if (registerForm.phone.trim().length < 7) local.phone = 'Enter a valid phone number.';
    if (registerForm.password.length < 8) {
      local.password = 'At least 8 characters with uppercase, lowercase, and a number.';
    }
    if (registerForm.password !== registerForm.confirmPassword) {
      local.confirmPassword = 'Passwords do not match.';
    }
    if (!registerForm.acceptedTerms) {
      local.acceptedTerms = 'Please accept the terms and conditions.';
    }
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(registerForm),
      });
      notify(res.message, 'success');
      setLoginForm((f) => ({ ...f, email: registerForm.email, password: '' }));
      setRegisterForm({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
        acceptedTerms: false,
      });
      setMode('login');
      setBanner({ type: 'success', text: res.message });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setErrors(err.fields);
        setBanner({ type: 'error', text: err.message });
      } else {
        setBanner({ type: 'error', text: 'Registration failed. Please try again.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setBanner(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setBanner({ type: 'info', text: res.message });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to process request.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    setBanner(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(resetForm),
      });
      notify(res.message, 'success');
      setMode('login');
      setBanner({ type: 'success', text: res.message });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setErrors(err.fields);
        setBanner({ type: 'error', text: err.message });
      } else {
        setBanner({ type: 'error', text: 'Unable to reset password.' });
      }
    } finally {
      setLoading(false);
    }
  };

  const strength = getPasswordStrength(
    mode === 'register' ? registerForm.password : adminSetupForm.password
  );

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#f3f9f5]">
      {/* Left soft-mint visual panel matching template identity */}
      <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden hero-mint-canvas border-r border-[#dcebe2] flex-col justify-between p-10">
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#dcebe2] text-sm font-medium text-[#0c1b14] hover:bg-[#e3f3ea] hover:text-[#0E6B3A] shadow-template-card transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
        </div>

        <div className="relative z-10 my-auto py-8">
          <div className="scale-90 origin-center">
            <HeroIllustration />
          </div>
          <div className="max-w-sm mx-auto text-center mt-2">
            <p className="font-display text-2xl font-bold text-[#0c1b14] leading-tight">
              {mode === 'admin' ? (
                <>
                  Administrator <span className="text-[#0E6B3A]">Console</span>
                </>
              ) : (
                <>
                  Private Health Records, <span className="text-[#0E6B3A]">Always Organized.</span>
                </>
              )}
            </p>
            <p className="mt-2.5 text-sm text-[#41544a] leading-relaxed">
              {mode === 'admin'
                ? 'Manage registered accounts, review contact inquiries, and view aggregate usage reports while keeping personal health data private.'
                : 'Log vitals, manage medications, receive daily reminders, and export PDF summaries in one secure workspace.'}
            </p>
          </div>
        </div>

        <div className="relative z-10 text-center text-xs text-[#60756a]">
          Health Diary Tracker · Project 103
        </div>
      </div>

      {/* Right form panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-5 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-md mx-auto bg-white border border-[#dcebe2] rounded-[32px] shadow-template-card p-7 sm:p-9">
          <div className="lg:hidden mb-6">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sm font-medium text-[#0E6B3A] hover:text-[#0a542d]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </button>
          </div>

          <div className="flex items-center gap-2 text-[#0E6B3A] font-display font-bold text-base mb-6">
            {mode === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
            <span>Health Diary Tracker</span>
          </div>

          {/* Mode tabs */}
          <div className="flex items-center gap-1 p-1.5 bg-[#eaf5ee] rounded-full mb-7">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap ${
                mode === 'login' || mode === 'forgot' || mode === 'reset'
                  ? 'bg-[#0E6B3A] text-white shadow-sm'
                  : 'text-[#314a3d] hover:text-[#0E6B3A]'
              }`}
            >
              User Login
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-[#0E6B3A] text-white shadow-sm'
                  : 'text-[#314a3d] hover:text-[#0E6B3A]'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => switchMode('admin')}
              className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all whitespace-nowrap ${
                mode === 'admin'
                  ? 'bg-[#0E6B3A] text-white shadow-sm'
                  : 'text-[#314a3d] hover:text-[#0E6B3A]'
              }`}
            >
              Admin
            </button>
          </div>

          {banner && (
            <div
              className={`mb-5 p-3.5 rounded-lg text-sm border ${
                banner.type === 'success'
                  ? 'bg-forest-50 border-forest-600/30 text-forest-900'
                  : banner.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-sky-50 border-sky-200 text-navy-900'
              }`}
            >
              {banner.text}
            </div>
          )}

          {/* USER LOGIN */}
          {mode === 'login' && (
            <form onSubmit={(e) => handleLogin(e, false)} noValidate className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">Sign in to your account</h1>
                <p className="mt-1 text-sm text-slate-600">Access your personal health dashboard and reminders.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Email address</label>
                <input
                  type="email"
                  autoComplete="email"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                  placeholder="you@example.com"
                />
                {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password}</p>}
              </div>
              <div className="flex items-center justify-between text-sm">
                <label className="inline-flex items-center gap-2 text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={loginForm.rememberMe}
                    onChange={(e) => setLoginForm((f) => ({ ...f, rememberMe: e.target.checked }))}
                    className="rounded border-slate-300 text-forest-700 focus:ring-forest-600"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="font-medium text-forest-700 hover:text-forest-900"
                >
                  Forgot password?
                </button>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {/* USER REGISTER */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} noValidate className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">Create your health diary</h1>
                <p className="mt-1 text-sm text-slate-600">All fields are validated and your password is encrypted.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Full name</label>
                <input
                  type="text"
                  value={registerForm.fullName}
                  onChange={(e) => setRegisterForm((f) => ({ ...f, fullName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                  placeholder="Aarav Kulkarni"
                />
                {errors.fullName && <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Email</label>
                  <input
                    type="email"
                    value={registerForm.email}
                    onChange={(e) => setRegisterForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                    placeholder="you@example.com"
                  />
                  {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy-900 mb-1">Phone number</label>
                  <input
                    type="tel"
                    value={registerForm.phone}
                    onChange={(e) => setRegisterForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                    placeholder="+91 98765 43210"
                  />
                  {errors.phone && <p className="mt-1 text-xs text-red-700">{errors.phone}</p>}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={registerForm.password}
                    onChange={(e) => setRegisterForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                    placeholder="Min 8 chars, upper, lower & number"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {strength.label && (
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-600">
                    <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          strength.score === 1
                            ? 'w-1/3 bg-red-600'
                            : strength.score === 2
                            ? 'w-2/3 bg-amber-500'
                            : 'w-full bg-forest-600'
                        }`}
                      />
                    </div>
                    <span>{strength.label}</span>
                  </div>
                )}
                {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Confirm password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={registerForm.confirmPassword}
                  onChange={(e) =>
                    setRegisterForm((f) => ({ ...f, confirmPassword: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600 focus:ring-2 focus:ring-forest-600/15"
                  placeholder="Re-enter your password"
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-700">{errors.confirmPassword}</p>
                )}
              </div>
              <div>
                <label className="flex items-start gap-2.5 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={registerForm.acceptedTerms}
                    onChange={(e) =>
                      setRegisterForm((f) => ({ ...f, acceptedTerms: e.target.checked }))
                    }
                    className="mt-1 rounded border-slate-300 text-forest-700 focus:ring-forest-600"
                  />
                  <span>
                    I accept the terms and conditions and understand that reference ranges are
                    informational only.
                  </span>
                </label>
                {errors.acceptedTerms && (
                  <p className="mt-1 text-xs text-red-700">{errors.acceptedTerms}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}

          {/* ADMIN PORTAL (Login or First-Run Setup) */}
          {mode === 'admin' && adminClaimed === false && (
            <form onSubmit={handleAdminSetup} noValidate className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">
                  First-Run Admin Setup
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  No administrator account exists yet. Create the initial admin credentials below.
                  This form locks automatically once saved.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Admin name</label>
                <input
                  type="text"
                  value={adminSetupForm.fullName}
                  onChange={(e) =>
                    setAdminSetupForm((f) => ({ ...f, fullName: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
                {errors.fullName && <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Admin email</label>
                <input
                  type="email"
                  value={adminSetupForm.email}
                  onChange={(e) => setAdminSetupForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="admin@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
                {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={adminSetupForm.password}
                  onChange={(e) =>
                    setAdminSetupForm((f) => ({ ...f, password: e.target.value }))
                  }
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
                {errors.password && <p className="mt-1 text-xs text-red-700">{errors.password}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">
                  Confirm password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={adminSetupForm.confirmPassword}
                  onChange={(e) =>
                    setAdminSetupForm((f) => ({ ...f, confirmPassword: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-700">{errors.confirmPassword}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-navy-900 hover:bg-navy-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'Creating admin...' : 'Claim Administrator Account'}
              </button>
            </form>
          )}

          {mode === 'admin' && adminClaimed !== false && (
            <form onSubmit={(e) => handleLogin(e, true)} noValidate className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">
                  Administrator Login
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Separate portal for user management, inquiries, and aggregate usage reports.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Admin email</label>
                <input
                  type="email"
                  autoComplete="email"
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginForm.password}
                    onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy-900"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-navy-900 hover:bg-navy-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'Verifying...' : 'Sign In as Admin'}
              </button>
            </form>
          )}

          {/* FORGOT PASSWORD */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgot} noValidate className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">Recover password</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Enter your registered email to request a time-limited password reset token.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Email address</label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'Preparing...' : 'Request Reset Link'}
              </button>
              <div className="flex items-center justify-between text-sm pt-2">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-slate-600 hover:text-navy-900"
                >
                  Back to login
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="font-medium text-forest-700 hover:text-forest-900"
                >
                  Have a reset token?
                </button>
              </div>
            </form>
          )}

          {/* RESET PASSWORD */}
          {mode === 'reset' && (
            <form onSubmit={handleReset} noValidate className="space-y-4">
              <div>
                <h1 className="font-display text-2xl font-semibold text-navy-900">Set new password</h1>
                <p className="mt-1 text-sm text-slate-600">
                  Enter the token from your reset email along with your new password.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">Reset token</label>
                <input
                  type="text"
                  value={resetForm.token}
                  onChange={(e) => setResetForm((f) => ({ ...f, token: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">New password</label>
                <input
                  type="password"
                  value={resetForm.password}
                  onChange={(e) => setResetForm((f) => ({ ...f, password: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-900 mb-1">
                  Confirm new password
                </label>
                <input
                  type="password"
                  value={resetForm.confirmPassword}
                  onChange={(e) =>
                    setResetForm((f) => ({ ...f, confirmPassword: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-forest-600"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 text-sm font-semibold text-white bg-forest-700 hover:bg-forest-800 disabled:opacity-60 rounded-lg transition-colors"
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-sm text-slate-600 hover:text-navy-900"
              >
                Back to login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
