import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { ChartConfiguration } from 'chart.js/auto';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  ChevronDown,
  Droplets,
  FileBarChart2,
  HeartPulse,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  Pill,
  Scale,
  ShieldCheck,
  Thermometer,
  UserCircle2,
  X,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { BrandLogo } from './ui/BrandLogo';
import { ChartCanvas } from './ui/ChartCanvas';
import { SafeImage } from './ui/SafeImage';
import { useFeedback } from './ui/ToastAndConfirm';
import { HeroIllustration } from './landing/HeroIllustration';

const ABOUT_IMG = '/src/assets/images/about_wellness_studio_1798216962957.jpg';
const VITALS_IMG = '/src/assets/images/vitals_monitoring_1798213969053.jpg';
const MEDS_IMG = '/src/assets/images/medication_care_1798213967502.jpg';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register' | 'admin') => void;
}

interface FeatureItem {
  id: string;
  icon: typeof Activity;
  title: string;
  short: string;
  details: string;
  span?: 'wide' | 'normal';
}

const CORE_FEATURES: FeatureItem[] = [
  {
    id: 'profile',
    icon: UserCircle2,
    title: 'Personal Health Profile',
    short:
      'Store your date of birth, calculated age, blood group, height, weight, contact info, and profile photo in one secure record.',
    details:
      'Every user owns a private health profile editable only after authentication. Age and BMI update automatically as your details change.',
    span: 'normal',
  },
  {
    id: 'bp',
    icon: HeartPulse,
    title: 'Blood Pressure Tracking',
    short:
      'Log systolic and diastolic readings with timestamps and notes, then follow clear trend charts across weeks and months.',
    details:
      'Includes validation ensuring systolic values exceed diastolic values, date-range filters, edit/delete confirmation, and visual line graphs.',
    span: 'wide',
  },
  {
    id: 'hr',
    icon: Activity,
    title: 'Heart Rate Monitoring',
    short:
      'Record resting or post-activity BPM entries alongside context notes for consistent personal baseline reviews.',
    details:
      'Compare heart rate history over time in dedicated charts and include monthly averages inside exported PDF health reports.',
    span: 'normal',
  },
  {
    id: 'temp',
    icon: Thermometer,
    title: 'Body Temperature Tracking',
    short:
      'Capture body temperature readings in Celsius or Fahrenheit with full date, time, and observation notes.',
    details:
      'Reports normalize readings to Celsius equivalents so multi-unit logs remain accurate inside your summary graphs.',
    span: 'normal',
  },
  {
    id: 'sugar',
    icon: Droplets,
    title: 'Blood Sugar Tracking',
    short:
      'Record fasting, post-meal, and random glucose measurements with flexible mg/dL or mmol/L unit selection.',
    details:
      'Filter glucose logs by measurement date and inspect values in bar charts alongside your broader vital-sign timeline.',
    span: 'normal',
  },
  {
    id: 'bmi',
    icon: Scale,
    title: 'Weight and BMI Tracking',
    short:
      'Enter weight in kilograms and height in centimetres for automatic BMI calculation with informational reference guidance.',
    details:
      'Updates sync gently with your profile baseline and are always framed as informational wellness tracking rather than medical diagnosis.',
    span: 'normal',
  },
  {
    id: 'meds',
    icon: Pill,
    title: 'Medication Management',
    short:
      'Organize active and completed medicines with category, dosage, unit, frequency, timing, dates, and instructions.',
    details:
      'Toggle medications between active and completed states, search quickly, inspect full usage details, and avoid losing past history.',
    span: 'wide',
  },
  {
    id: 'reminders',
    icon: Bell,
    title: 'Medication Reminders',
    short:
      'Configure multiple daily reminder times, enable browser notifications, and mark each scheduled dose as Taken or Skipped.',
    details:
      'Prevents duplicate reminder entries, highlights missed doses for the selected date, and saves every adherence update to your history.',
    span: 'normal',
  },
  {
    id: 'history',
    icon: History,
    title: 'Health History',
    short:
      'Browse vital sign entries, medication logs, and account health activities in one searchable chronological timeline.',
    details:
      'Quickly filter past entries by date range or keyword to prepare organized notes before personal wellness check-ins.',
    span: 'normal',
  },
  {
    id: 'reports',
    icon: FileBarChart2,
    title: 'Health Reports and Analytics',
    short:
      'Generate weekly, monthly, or custom date-range summaries with Chart.js visualizations and downloadable PDF reports.',
    details:
      'All charts and exported PDFs compute directly from your saved database records, including average vitals and medication adherence rate.',
    span: 'wide',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Create your account',
    description: 'Register with validated email, phone, and encrypted password protection.',
  },
  {
    step: '02',
    title: 'Complete your health profile',
    description: 'Add your date of birth, blood group, height, weight, and notification preferences.',
  },
  {
    step: '03',
    title: 'Record your vital signs',
    description: 'Log blood pressure, heart rate, temperature, blood sugar, and weight measurements.',
  },
  {
    step: '04',
    title: 'Add your medications',
    description: 'Save each medicine with dosage, frequency, timing, duration, and instructions.',
  },
  {
    step: '05',
    title: 'Set medication reminders',
    description: 'Choose daily times, allow browser alerts, and mark doses as taken or skipped.',
  },
  {
    step: '06',
    title: 'Monitor your health progress',
    description: 'Explore weekly and monthly trend charts and download PDF summary reports.',
  },
];

const BENEFITS = [
  {
    icon: Activity,
    title: 'Easy health record management',
    description: 'Clean structured forms make daily vital logging quick on desktop or mobile.',
  },
  {
    icon: UserCircle2,
    title: 'Organized personal information',
    description: 'Keep blood group, baseline stats, and contact info neatly unified in one profile.',
  },
  {
    icon: CalendarClock,
    title: 'Medication scheduling',
    description: 'Track morning, afternoon, and evening doses with clear Taken and Skipped states.',
  },
  {
    icon: HeartPulse,
    title: 'Health progress monitoring',
    description: 'Interactive Chart.js graphs help you follow trends across weeks and months.',
  },
  {
    icon: History,
    title: 'Accessible health history',
    description: 'Search and filter past vitals and dose logs whenever you need historical context.',
  },
  {
    icon: Lock,
    title: 'Secure personal records',
    description: 'Encrypted passwords, session revocation, and strict per-user data isolation.',
  },
];

const FAQS = [
  {
    q: 'What is Health Diary Tracker?',
    a: 'Health Diary Tracker is a personal wellness web application designed to help individuals record vital signs, manage medications, set daily reminders, browse health history, and export summary reports from one secure account.',
  },
  {
    q: 'How can I record vital signs?',
    a: 'After signing in, open the Vital Signs page from your sidebar and click Add Vital Record. Choose Blood Pressure, Heart Rate, Body Temperature, Blood Sugar, or Weight & Height, enter your reading, and save it to your account.',
  },
  {
    q: 'Can I manage multiple medications?',
    a: 'Yes. You can add as many active or completed medications as you need, complete with category, dosage, units, frequency, timing, start and end dates, and personal instructions.',
  },
  {
    q: 'How do medication reminders work?',
    a: 'Attach one or more daily reminder times to any active medication. The Reminders module prevents duplicate timings, shows upcoming and missed schedules, supports browser notifications with permission, and records Taken or Skipped status.',
  },
  {
    q: 'Can I view previous health records?',
    a: 'Yes. The Health History page displays your vital readings, medication adherence logs, and activity timeline in chronological order with keyword search and date-range filters.',
  },
  {
    q: 'Can I generate health reports?',
    a: 'Yes. Open Health Reports to view weekly, monthly, or custom date-range summaries rendered with Chart.js graphs. You can download a formatted PDF report with tables directly from that page.',
  },
  {
    q: 'Is my personal health information secure?',
    a: 'Passwords are encrypted with salted cryptographic hashing, sessions are stored server-side and revoked on logout, users can only access their own records, and administrators cannot view private vital-sign readings.',
  },
];

const SAMPLE_MEDICATIONS = [
  { name: 'Vitamin D3', dose: '1000 IU', time: '08:00 AM', note: 'After breakfast', status: 'Taken' },
  { name: 'Omega-3 Capsule', dose: '500 mg', time: '01:00 PM', note: 'With lunch', status: 'Upcoming' },
  { name: 'Magnesium Glycinate', dose: '200 mg', time: '09:00 PM', note: 'Before rest', status: 'Upcoming' },
];

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const { notify } = useFeedback();
  const [activeNav, setActiveNav] = useState('home');
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [selectedFeature, setSelectedFeature] = useState<FeatureItem | null>(null);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [contactErrors, setContactErrors] = useState<Record<string, string>>({});
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Track active section smoothly and update subtle top scroll progress bar
  useEffect(() => {
    const ids = ['home', 'features', 'health-tracking', 'how-it-works', 'about', 'contact'];
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0);

      const scrollPos = scrollTop + 140;
      for (let i = ids.length - 1; i >= 0; i--) {
        const el = document.getElementById(ids[i]);
        if (el && el.offsetTop <= scrollPos) {
          setActiveNav(ids[i]);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Scroll reveal animations
  useEffect(() => {
    const nodes = document.querySelectorAll('.reveal-section');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  // Sample marketing preview charts (clearly labeled as illustrative sample data)
  const sampleBpConfig = useMemo<ChartConfiguration<'line'>>(
    () => ({
      type: 'line',
      data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [
          {
            label: 'Systolic (mmHg)',
            data: [118, 121, 117, 119, 120, 116, 118],
            borderColor: '#0E6B3A',
            backgroundColor: 'rgba(14, 107, 58, 0.1)',
            fill: true,
            tension: 0.38,
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointBackgroundColor: '#0E6B3A',
          },
          {
            label: 'Diastolic (mmHg)',
            data: [76, 79, 75, 77, 78, 74, 76],
            borderColor: '#1f4d3a',
            tension: 0.38,
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 3,
            pointBackgroundColor: '#1f4d3a',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10 } } },
        scales: {
          y: { min: 65, max: 132, grid: { color: '#e6f1ea' } },
          x: { grid: { display: false } },
        },
      },
    }),
    []
  );

  const sampleHrConfig = useMemo<ChartConfiguration<'bar'>>(
    () => ({
      type: 'bar',
      data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [
          {
            label: 'Heart Rate (BPM)',
            data: [69, 72, 68, 74, 71, 67, 72],
            backgroundColor: '#1e8e52',
            borderRadius: 8,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { min: 55, max: 85, grid: { color: '#e6f1ea' } },
          x: { grid: { display: false } },
        },
      },
    }),
    []
  );

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setContactErrors({});
    setContactSuccess(null);

    const local: Record<string, string> = {};
    if (contactForm.name.trim().length < 2) local.name = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactForm.email.trim())) {
      local.email = 'Please enter a valid email address.';
    }
    if (contactForm.subject.trim().length < 3) local.subject = 'Please enter a short subject.';
    if (contactForm.message.trim().length < 10) {
      local.message = 'Message must be at least 10 characters.';
    }
    if (Object.keys(local).length > 0) {
      setContactErrors(local);
      return;
    }

    setContactSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactSuccess(res.message);
      setContactForm({ name: '', email: '', subject: '', message: '' });
      notify('Message sent successfully.', 'success');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setContactErrors(err.fields);
        notify(err.message, 'error');
      } else {
        notify('Unable to send message right now.', 'error');
      }
    } finally {
      setContactSubmitting(false);
    }
  };

  const navLinkCls = (id: string) =>
    `px-4 py-2 text-[13.5px] font-medium rounded-full transition-all duration-200 whitespace-nowrap shrink-0 ${
      activeNav === id
        ? 'bg-[#0E6B3A] text-white shadow-sm'
        : 'text-[#0c1b14] hover:text-[#0E6B3A] hover:bg-[#eaf5ee]'
    }`;

  return (
    <div className="min-h-screen bg-[#f3f9f5] text-[#0c1b14] overflow-x-clip">
      {/* Subtle GPU-composited scroll progress indicator */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] z-[60] pointer-events-none origin-left bg-gradient-to-r from-[#0E6B3A] via-[#219657] to-[#69c793] transition-transform duration-150 ease-out"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />
      {/* SECTION 1: Floating Rounded White Navigation Bar */}
      <div className="sticky top-0 z-50 px-3 sm:px-6 pt-3 pb-1 pointer-events-none">
        <header className="pointer-events-auto max-w-[1340px] mx-auto h-[68px] px-4 sm:px-6 rounded-full bg-white/95 backdrop-blur-md border border-[#dcebe2] shadow-template-nav flex items-center justify-between gap-4">
          <a href="#home" onClick={() => setActiveNav('home')} className="shrink-0">
            <BrandLogo />
          </a>

          <nav className="hidden xl:flex items-center gap-1">
            <a href="#home" onClick={() => setActiveNav('home')} className={navLinkCls('home')}>
              Home
            </a>

            <div
              className="relative"
              onMouseEnter={() => setFeaturesOpen(true)}
              onMouseLeave={() => setFeaturesOpen(false)}
            >
              <button
                type="button"
                onClick={() => setFeaturesOpen((v) => !v)}
                className={`${navLinkCls('features')} inline-flex items-center gap-1`}
              >
                Features
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {featuresOpen && (
                <div className="absolute left-0 top-full pt-2 w-64 z-50 animate-gentle-fade">
                  <div className="bg-white border border-[#dcebe2] rounded-2xl shadow-template-card-hover p-2 space-y-0.5">
                    {[
                      { label: 'Vital Signs Tracking', href: '#features' },
                      { label: 'Health Monitoring Charts', href: '#health-tracking' },
                      { label: 'Medication Management', href: '#medications-showcase' },
                      { label: 'Dashboard Preview', href: '#dashboard-preview' },
                      { label: 'Frequently Asked Questions', href: '#faq' },
                    ].map((sub) => (
                      <a
                        key={sub.label}
                        href={sub.href}
                        onClick={() => setFeaturesOpen(false)}
                        className="block px-3.5 py-2 text-xs font-medium text-[#2a3e34] hover:bg-[#e3f3ea] hover:text-[#0E6B3A] rounded-xl transition-colors"
                      >
                        {sub.label}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <a href="#how-it-works" className={navLinkCls('how-it-works')}>
              How It Works
            </a>
            <a href="#health-tracking" className={navLinkCls('health-tracking')}>
              Health Tracking
            </a>
            <a href="#about" className={navLinkCls('about')}>
              About
            </a>
            <a href="#contact" className={navLinkCls('contact')}>
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <span aria-hidden="true" className="hidden xl:block w-px h-7 bg-[#d7e6dc] mr-1" />
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex items-center gap-1.5 px-5 py-2 text-[13.5px] font-medium text-[#0E6B3A] bg-white border border-[#0E6B3A]/45 hover:bg-[#eaf5ee] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              <UserCircle2 className="w-4 h-4" />
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="hidden sm:inline-flex items-center gap-1.5 px-5 py-2 text-[13.5px] font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="xl:hidden p-2 text-[#0c1b14] hover:bg-[#eaf5ee] rounded-full"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="pointer-events-auto xl:hidden max-w-[1340px] mx-auto mt-2 bg-white border border-[#dcebe2] rounded-3xl shadow-template-card-hover p-4 space-y-1 animate-gentle-fade">
            {[
              { label: 'Home', href: '#home' },
              { label: 'Features', href: '#features' },
              { label: 'How It Works', href: '#how-it-works' },
              { label: 'Health Tracking', href: '#health-tracking' },
              { label: 'About Us', href: '#about' },
              { label: 'Contact', href: '#contact' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-4 py-2.5 text-sm font-medium text-[#0c1b14] hover:bg-[#eaf5ee] hover:text-[#0E6B3A] rounded-xl"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-3 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('login');
                }}
                className="flex-1 py-2.5 text-sm font-medium text-[#0E6B3A] border border-[#0E6B3A]/45 rounded-full"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth('register');
                }}
                className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#0E6B3A] rounded-full"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2: HERO SECTION (Matched to uploaded landing page composition) */}
      <section
        id="home"
        className="relative hero-mint-canvas -mt-[84px] pt-[112px] pb-10 lg:pb-12 overflow-hidden rounded-b-[52px]"
      >
        <div className="max-w-[1340px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-4 items-center min-h-[540px] lg:min-h-[600px]">
          <div className="lg:col-span-5 relative z-10 py-4 lg:py-8">
            <p className="text-sm font-semibold text-[#0E6B3A] animate-hero-enter">
              Your Personal Health Companion
            </p>

            <h1 className="mt-3.5 font-display text-4xl sm:text-5xl xl:text-[58px] font-bold tracking-tight leading-[1.06] text-[#0c1b14] animate-hero-enter-delay-1">
              Complete Care For{' '}
              <span className="text-[#0E6B3A]">Every Day</span> of Life
            </h1>

            <p className="mt-5 text-[15px] sm:text-base text-[#41544a] leading-relaxed max-w-md animate-hero-enter-delay-1">
              From daily vital sign tracking to organized medication reminders, keep your personal
              health records clear, private, and ready whenever you need them.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3 animate-hero-enter-delay-2">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="group btn-shine inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg whitespace-nowrap"
              >
                Start Tracking Free
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
              <a
                href="#features"
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#0c1b14] bg-white border border-[#0E6B3A]/40 hover:bg-[#e3f3ea] hover:text-[#0E6B3A] rounded-full transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
              >
                Explore Features
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>

            {/* Signature handwritten accent & curved arrow from uploaded landing page */}
            <div className="mt-8 flex items-center gap-3 text-[#284234] animate-hero-enter-delay-2">
              <p className="font-hand text-2xl sm:text-[27px] leading-none -rotate-2">
                Care for a brighter tomorrow
              </p>
              <svg
                viewBox="0 0 80 44"
                fill="none"
                className="w-16 h-9 text-[#0E6B3A] shrink-0 animate-draw-arrow"
                aria-hidden="true"
              >
                <path
                  d="M4 12C28 2 52 10 66 36"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M55 32L66 37L68 24"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          <div className="lg:col-span-7 relative z-10 animate-hero-enter-delay-1">
            <HeroIllustration />
          </div>
        </div>
      </section>

      {/* SECTION 3: TWO-COLUMN WELLNESS STUDIO & PLATFORM HIGHLIGHTS (Exact match to uploaded landing page second fold) */}
      <section id="about" className="max-w-[1340px] mx-auto px-5 sm:px-8 py-12 lg:py-16 reveal-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-stretch">
          <div className="group lg:col-span-6 relative rounded-[30px] overflow-hidden border border-[#dcebe2] shadow-template-card min-h-[340px] lg:min-h-[420px]">
            <SafeImage
              src={ABOUT_IMG}
              alt="Bright modern wellness lounge with pale oak slats, sage armchairs, and indoor botanical plants"
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
            <a
              href="#dashboard-preview"
              className="absolute left-5 bottom-5 inline-flex items-center gap-3.5 px-5 py-3.5 rounded-2xl bg-white/95 backdrop-blur-sm shadow-template-card hover:scale-[1.03] transition-transform animate-soft-float-delayed"
            >
              <span className="w-10 h-10 rounded-full bg-[#0E6B3A] text-white flex items-center justify-center shrink-0">
                <LayoutDashboard className="w-5 h-5" />
              </span>
              <span className="text-left leading-tight">
                <span className="block text-sm font-bold text-[#0c1b14]">Explore Dashboard</span>
                <span className="block text-xs text-[#60756a]">Interactive Preview</span>
              </span>
            </a>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#dcebe2] rounded-[36px] rounded-tr-[72px] shadow-template-card p-8 sm:p-11 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[#0E6B3A]">
              Why Choose Health Diary Tracker?
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-[42px] font-bold tracking-tight leading-[1.1] text-[#0c1b14]">
              More Than Logging.{' '}
              <span className="block">
                A <span className="text-[#0E6B3A]">Healthier</span> Tomorrow.
              </span>
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-[#41544a] max-w-lg">
              We bring clear vital-sign tracking, smart medication reminders, and printable summary
              reports together in one calm, private workspace designed for everyday wellness.
            </p>

            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-5 pt-2">
              {[
                { icon: UserCircle2, value: '3', label: 'Core Modules' },
                { icon: ShieldCheck, value: '5', label: 'Vital Categories' },
                { icon: Activity, value: '10', label: 'Tracking Features' },
                { icon: FileBarChart2, value: 'PDF', label: 'Report Export' },
              ].map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="reveal-stagger group text-left"
                    style={{ ['--stagger-i' as string]: idx }}
                  >
                    <div className="w-12 h-12 rounded-full bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center mb-3 transition-all duration-300 group-hover:bg-[#0E6B3A] group-hover:text-white group-hover:-translate-y-1">
                      <Icon className="w-5 h-5" />
                    </div>
                    <p className="font-display text-2xl font-bold text-[#0c1b14] tabular-nums leading-tight">
                      {stat.value}
                    </p>
                    <p className="mt-0.5 text-xs text-[#60756a]">{stat.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: CORE FEATURES (10 Cards in balanced rounded bento grid) */}
      <section id="features" className="py-20 lg:py-24 bg-white border-y border-[#dcebe2] reveal-section">
        <div className="max-w-[1340px] mx-auto px-5 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
                <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
                Core Features
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
                Complete Tracking Tools for <span className="text-[#0E6B3A]">Everyday Wellness</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="self-start md:self-auto px-6 py-3 text-sm font-semibold text-[#0E6B3A] border border-[#0E6B3A]/45 hover:bg-[#e3f3ea] rounded-full transition-colors whitespace-nowrap"
            >
              Create Free Account
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {CORE_FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.id}
                  style={{ ['--stagger-i' as string]: Math.min(idx, 6) }}
                  className={`${
                    feat.span === 'wide' ? 'lg:col-span-2' : 'lg:col-span-1'
                  } reveal-stagger group bg-[#f7fbf8] hover:bg-white border border-[#dcebe2] hover:border-[#b5d9c3] rounded-[24px] p-6 sm:p-7 shadow-template-card hover:shadow-template-card-hover transition-all duration-300 hover:-translate-y-1 flex flex-col justify-between`}
                >
                  <div>
                    <div className="w-12 h-12 rounded-2xl bg-[#e3f3ea] text-[#0E6B3A] group-hover:bg-[#0E6B3A] group-hover:text-white flex items-center justify-center transition-colors duration-200">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold text-[#0c1b14]">
                      {feat.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#41544a] leading-relaxed">{feat.short}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedFeature(feat)}
                    className="mt-5 self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E6B3A] group-hover:gap-2.5 transition-all"
                  >
                    Learn More
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 6: HEALTH MONITORING SHOWCASE (Interactive Chart.js — Clearly Sample Preview) */}
      <section id="health-tracking" className="max-w-[1340px] mx-auto px-5 sm:px-8 py-20 lg:py-24 reveal-section">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
              <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
              Health Monitoring Showcase
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
              Visual Trends That Make <span className="text-[#0E6B3A]">Daily Check-Ins</span> Clear
            </h2>
          </div>
          <span className="text-xs font-medium text-[#60756a] bg-white border border-[#dcebe2] px-4 py-2 rounded-full self-start md:self-auto">
            Sample Preview Data (Not Actual Patient Records)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7 bg-white border border-[#dcebe2] rounded-[28px] shadow-template-card p-6 sm:p-7 flex flex-col">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0c1b14]">
                  Weekly Blood Pressure Trend
                </h3>
                <p className="text-xs text-[#60756a]">Systolic &amp; Diastolic sample curve (mmHg)</p>
              </div>
              <span className="font-mono tabular-nums text-sm font-semibold text-[#0E6B3A] bg-[#e3f3ea] px-3 py-1.5 rounded-full">
                118/76
              </span>
            </div>
            <div className="flex-1 min-h-[240px]">
              <ChartCanvas config={sampleBpConfig} className="h-60 w-full" />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-white border border-[#dcebe2] rounded-[28px] shadow-template-card p-6 flex-1">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#0c1b14]">
                    Heart Rate Activity
                  </h3>
                  <p className="text-xs text-[#60756a]">7-day sample resting BPM</p>
                </div>
                <span className="font-mono tabular-nums text-sm font-semibold text-[#0E6B3A]">
                  72 bpm
                </span>
              </div>
              <ChartCanvas config={sampleHrConfig} className="h-44 w-full" />
            </div>

            <div className="grid grid-cols-3 gap-4">
              {[
                { label: 'Temperature', val: '36.7°C', icon: Thermometer },
                { label: 'Weight', val: '68.4 kg', icon: Scale },
                { label: 'BMI Ref.', val: '22.3', icon: Activity },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.label}
                    className="bg-white border border-[#dcebe2] rounded-2xl shadow-template-card p-4 text-center"
                  >
                    <div className="w-9 h-9 mx-auto rounded-full bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <p className="mt-2 font-mono tabular-nums text-base font-bold text-[#0c1b14]">
                      {m.val}
                    </p>
                    <p className="text-[11px] text-[#60756a]">{m.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: MEDICATION MANAGEMENT SHOWCASE */}
      <section
        id="medications-showcase"
        className="py-20 lg:py-24 bg-[#eaf5ee] border-y border-[#dcebe2] reveal-section"
      >
        <div className="max-w-[1340px] mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
              <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
              Medication Management
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
              Stay Consistent With <span className="text-[#0E6B3A]">Smart Reminders</span>
            </h2>
            <p className="mt-4 text-[15px] text-[#41544a] leading-relaxed">
              Keep every medicine, dosage unit, meal timing, and start/end date neatly organized.
              Attach multiple daily reminders, receive browser alerts, and mark doses as Taken or
              Skipped with complete adherence history.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-4">
              <div className="rounded-2xl overflow-hidden border border-[#dcebe2] shadow-template-card h-32">
                <SafeImage
                  src={MEDS_IMG}
                  alt="Organized daily medication box beside a glass of water"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-[#dcebe2] shadow-template-card h-32">
                <SafeImage
                  src={VITALS_IMG}
                  alt="Home blood pressure monitor, thermometer, and stethoscope"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="mt-7 inline-flex items-center gap-2 px-7 py-3.5 text-sm font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full transition-colors"
            >
              Manage Your Schedule
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:col-span-7">
            <div className="bg-white border border-[#dcebe2] rounded-[30px] shadow-template-card-hover p-6 sm:p-8">
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#e6f1ea]">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0c1b14]">
                    Daily Medication Schedule
                  </h3>
                  <p className="text-xs text-[#60756a]">Illustrative sample schedule</p>
                </div>
                <span className="text-xs font-semibold text-[#0E6B3A] bg-[#e3f3ea] px-3.5 py-1.5 rounded-full">
                  Reminders Active
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {SAMPLE_MEDICATIONS.map((med) => (
                  <div
                    key={med.name}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-[#f7fbf8] border border-[#e3efe7]"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="w-10 h-10 rounded-full bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center shrink-0">
                        <Pill className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-sm font-bold text-[#0c1b14]">{med.name}</p>
                        <p className="text-xs text-[#60756a]">
                          {med.dose} · {med.note}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 sm:ml-auto">
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#2a3e34]">
                        {med.time}
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          med.status === 'Taken'
                            ? 'bg-[#0E6B3A] text-white'
                            : 'bg-white text-[#0E6B3A] border border-[#cbe8d7]'
                        }`}
                      >
                        {med.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 8: HOW IT WORKS (6 Connected Numbered Steps) */}
      <section id="how-it-works" className="max-w-[1340px] mx-auto px-5 sm:px-8 py-20 lg:py-24 reveal-section">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
            <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
            How It Works
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
            Six Simple Steps to <span className="text-[#0E6B3A]">Better Health Tracking</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {WORKFLOW_STEPS.map((item, idx) => (
            <div
              key={item.step}
              style={{ ['--stagger-i' as string]: idx }}
              className="reveal-stagger relative bg-white border border-[#dcebe2] rounded-[24px] p-7 shadow-template-card hover:shadow-template-card-hover transition-all duration-300 hover:-translate-y-1.5"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="w-11 h-11 rounded-full bg-[#0E6B3A] text-white font-mono text-sm font-bold flex items-center justify-center">
                  {item.step}
                </span>
                <span className="h-px flex-1 ml-4 bg-gradient-to-r from-[#cbe8d7] to-transparent" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#0c1b14]">{item.title}</h3>
              <p className="mt-2 text-sm text-[#41544a] leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 9: LIVE USER DASHBOARD PREVIEW (Matches Redesigned Dashboard UI) */}
      <section id="dashboard-preview" className="py-20 lg:py-24 bg-white border-y border-[#dcebe2] reveal-section">
        <div className="max-w-[1340px] mx-auto px-5 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
              <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
              Dashboard Preview
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
              One Cohesive Experience Across <span className="text-[#0E6B3A]">Every Page</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#41544a]">
              The actual User Dashboard shares the exact green, soft mint, and rounded card identity
              you see here. (Illustrative sample values shown below.)
            </p>
          </div>

          <div className="rounded-[32px] border border-[#cde3d5] bg-[#f3f9f5] p-4 sm:p-6 shadow-[0_24px_60px_-20px_rgba(14,107,58,0.2)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Mock Sidebar matching real UserDashboard */}
              <div className="hidden lg:flex lg:col-span-3 flex-col bg-white border border-[#dcebe2] rounded-[24px] p-4 shadow-template-card">
                <div className="pb-4 mb-3 border-b border-[#e8f2ec]">
                  <BrandLogo size="sm" />
                </div>
                {[
                  { label: 'Dashboard', active: true },
                  { label: 'My Profile', active: false },
                  { label: 'Vital Signs', active: false },
                  { label: 'Medications', active: false },
                  { label: 'Reminders', active: false },
                  { label: 'Health History', active: false },
                  { label: 'Health Reports', active: false },
                ].map((nav) => (
                  <div
                    key={nav.label}
                    className={`px-4 py-2.5 text-xs font-semibold rounded-full mb-1 ${
                      nav.active ? 'bg-[#0E6B3A] text-white' : 'text-[#395044]'
                    }`}
                  >
                    {nav.label}
                  </div>
                ))}
              </div>

              {/* Mock Workspace */}
              <div className="lg:col-span-9 space-y-4">
                <div className="bg-white border border-[#dcebe2] rounded-2xl px-5 py-3.5 flex items-center justify-between shadow-template-card">
                  <div>
                    <p className="text-xs text-[#60756a]">User Portal</p>
                    <p className="text-sm font-bold text-[#0c1b14]">Welcome back, Member</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full transition-colors"
                  >
                    Open Live App
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {[
                    { label: 'Blood Pressure', val: '118/76' },
                    { label: 'Heart Rate', val: '72 bpm' },
                    { label: 'Temperature', val: '36.7 °C' },
                    { label: 'Active Meds', val: '3' },
                  ].map((k) => (
                    <div
                      key={k.label}
                      className="bg-white border border-[#dcebe2] rounded-2xl p-4 shadow-template-card"
                    >
                      <p className="text-[11px] text-[#60756a]">{k.label}</p>
                      <p className="mt-1 font-mono tabular-nums text-lg font-bold text-[#0c1b14]">
                        {k.val}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-7 bg-white border border-[#dcebe2] rounded-2xl p-5 shadow-template-card">
                    <p className="text-xs font-bold text-[#0c1b14] mb-2">Progress Overview</p>
                    <ChartCanvas config={sampleBpConfig} className="h-44 w-full" />
                  </div>
                  <div className="md:col-span-5 bg-white border border-[#dcebe2] rounded-2xl p-5 shadow-template-card">
                    <p className="text-xs font-bold text-[#0c1b14] mb-3">Recent Activities</p>
                    <ul className="space-y-3 text-xs text-[#41544a]">
                      <li className="pb-2 border-b border-[#edf4ef]">
                        Recorded blood pressure reading
                      </li>
                      <li className="pb-2 border-b border-[#edf4ef]">
                        Marked Vitamin D3 dose as taken
                      </li>
                      <li>Exported monthly PDF summary</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 10: BENEFITS */}
      <section className="max-w-[1340px] mx-auto px-5 sm:px-8 py-20 lg:py-24 reveal-section">
        <div className="max-w-2xl mb-12">
          <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
            <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
            Why Choose Health Diary Tracker
          </p>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
            Built for Calm Daily Use &amp; <span className="text-[#0E6B3A]">Trusted Privacy</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {BENEFITS.map((b, idx) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                style={{ ['--stagger-i' as string]: idx }}
                className="reveal-stagger group bg-white border border-[#dcebe2] rounded-[24px] p-6 shadow-template-card hover:shadow-template-card-hover transition-all duration-300 hover:-translate-y-1 flex items-start gap-4"
              >
                <div className="w-12 h-12 rounded-full bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center shrink-0 transition-colors duration-200 group-hover:bg-[#0E6B3A] group-hover:text-white">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#0c1b14]">{b.title}</h3>
                  <p className="mt-1.5 text-sm text-[#41544a] leading-relaxed">{b.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 11: INTERACTIVE FAQ ACCORDION */}
      <section id="faq" className="py-20 lg:py-24 bg-[#eaf5ee] border-y border-[#dcebe2] reveal-section">
        <div className="max-w-4xl mx-auto px-5 sm:px-8">
          <div className="text-center mb-12">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
              <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
              Frequently Asked Questions
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
              Helpful Answers Before You <span className="text-[#0E6B3A]">Get Started</span>
            </h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="bg-white border border-[#dcebe2] rounded-2xl shadow-template-card overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-6 py-4.5 flex items-center justify-between gap-4 text-left"
                    aria-expanded={isOpen}
                  >
                    <span className="font-display text-base font-semibold text-[#0c1b14]">
                      {item.q}
                    </span>
                    <span
                      className={`w-8 h-8 rounded-full bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 bg-[#0E6B3A] text-white' : ''
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 pt-0 text-sm text-[#41544a] leading-relaxed border-t border-[#eef5f0] pt-3.5 animate-gentle-fade">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 12: CONTACT */}
      <section id="contact" className="max-w-[1340px] mx-auto px-5 sm:px-8 py-20 lg:py-24 reveal-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E6B3A]">
              <span className="w-2 h-2 rounded-full bg-[#0E6B3A]" aria-hidden="true" />
              Contact Us
            </p>
            <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0c1b14]">
              Questions or Feedback? <span className="text-[#0E6B3A]">Reach Out.</span>
            </h2>
            <p className="mt-4 text-[15px] text-[#41544a] leading-relaxed">
              Submitted messages are saved directly in the database for administrator review inside
              the Admin Dashboard. Please keep sensitive medical details out of contact forms.
            </p>
            <div className="mt-8 bg-white border border-[#dcebe2] rounded-2xl p-6 shadow-template-card space-y-2.5 text-sm text-[#41544a]">
              <p>
                <strong className="text-[#0c1b14]">Project ID:</strong>{' '}
                <span className="font-mono tabular-nums">103</span> — Health Diary Tracker
              </p>
              <p>
                <strong className="text-[#0c1b14]">Domain:</strong> Utilities and Campus Life
              </p>
              <p>
                <strong className="text-[#0c1b14]">Main Categories:</strong> Users · Vitals ·
                Medications
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              noValidate
              className="bg-white border border-[#dcebe2] rounded-[28px] shadow-template-card p-6 sm:p-9 space-y-5"
            >
              {contactSuccess && (
                <div className="p-4 rounded-2xl bg-[#e3f3ea] border border-[#0E6B3A]/25 text-sm font-medium text-[#0a542d]">
                  {contactSuccess}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-[#0c1b14] mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={contactForm.name}
                    onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Your name"
                    className="w-full px-4 py-2.5 text-sm bg-[#f7fbf8] border border-[#d2e4d9] rounded-xl focus:outline-none focus:bg-white focus:border-[#0E6B3A] focus:ring-2 focus:ring-[#0E6B3A]/15"
                  />
                  {contactErrors.name && (
                    <p className="mt-1 text-xs text-red-700">{contactErrors.name}</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0c1b14] mb-1.5">Email</label>
                  <input
                    type="email"
                    value={contactForm.email}
                    onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="you@example.com"
                    className="w-full px-4 py-2.5 text-sm bg-[#f7fbf8] border border-[#d2e4d9] rounded-xl focus:outline-none focus:bg-white focus:border-[#0E6B3A] focus:ring-2 focus:ring-[#0E6B3A]/15"
                  />
                  {contactErrors.email && (
                    <p className="mt-1 text-xs text-red-700">{contactErrors.email}</p>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0c1b14] mb-1.5">Subject</label>
                <input
                  type="text"
                  value={contactForm.subject}
                  onChange={(e) => setContactForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="How can we help?"
                  className="w-full px-4 py-2.5 text-sm bg-[#f7fbf8] border border-[#d2e4d9] rounded-xl focus:outline-none focus:bg-white focus:border-[#0E6B3A] focus:ring-2 focus:ring-[#0E6B3A]/15"
                />
                {contactErrors.subject && (
                  <p className="mt-1 text-xs text-red-700">{contactErrors.subject}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0c1b14] mb-1.5">Message</label>
                <textarea
                  rows={4}
                  value={contactForm.message}
                  onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Write your question or feedback..."
                  className="w-full px-4 py-2.5 text-sm bg-[#f7fbf8] border border-[#d2e4d9] rounded-xl focus:outline-none focus:bg-white focus:border-[#0E6B3A] focus:ring-2 focus:ring-[#0E6B3A]/15 resize-y"
                />
                {contactErrors.message && (
                  <p className="mt-1 text-xs text-red-700">{contactErrors.message}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={contactSubmitting}
                className="inline-flex items-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] disabled:opacity-60 rounded-full transition-colors"
              >
                {contactSubmitting ? 'Sending...' : 'Send Message'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* SECTION 13: LARGE PROFESSIONAL FOOTER */}
      <footer className="bg-white border-t border-[#dcebe2] rounded-t-[40px] pt-16 pb-10">
        <div className="max-w-[1340px] mx-auto px-5 sm:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-[#e5f0e9]">
          <div className="lg:col-span-4">
            <BrandLogo />
            <p className="mt-4 text-sm text-[#41544a] leading-relaxed max-w-sm">
              Your personal health companion for tracking vital signs, managing daily medications,
              setting reminders, and exporting organized health reports.
            </p>
          </div>

          <div className="lg:col-span-2 space-y-2.5 text-sm">
            <p className="font-display font-bold text-[#0c1b14] mb-3">Quick Links</p>
            <a href="#home" className="block text-[#41544a] hover:text-[#0E6B3A]">Home</a>
            <a href="#about" className="block text-[#41544a] hover:text-[#0E6B3A]">About Us</a>
            <a href="#how-it-works" className="block text-[#41544a] hover:text-[#0E6B3A]">How It Works</a>
            <a href="#faq" className="block text-[#41544a] hover:text-[#0E6B3A]">FAQ</a>
          </div>

          <div className="lg:col-span-3 space-y-2.5 text-sm">
            <p className="font-display font-bold text-[#0c1b14] mb-3">Features</p>
            <a href="#features" className="block text-[#41544a] hover:text-[#0E6B3A]">Vital Signs Tracking</a>
            <a href="#medications-showcase" className="block text-[#41544a] hover:text-[#0E6B3A]">Medication Management</a>
            <a href="#health-tracking" className="block text-[#41544a] hover:text-[#0E6B3A]">Health Monitoring Charts</a>
            <a href="#dashboard-preview" className="block text-[#41544a] hover:text-[#0E6B3A]">Health Reports &amp; PDF</a>
          </div>

          <div className="lg:col-span-3 space-y-2.5 text-sm">
            <p className="font-display font-bold text-[#0c1b14] mb-3">Account &amp; Legal</p>
            <button type="button" onClick={() => onOpenAuth('login')} className="block text-[#41544a] hover:text-[#0E6B3A]">User Login</button>
            <button type="button" onClick={() => onOpenAuth('register')} className="block text-[#41544a] hover:text-[#0E6B3A]">Register Account</button>
            <button type="button" onClick={() => onOpenAuth('admin')} className="block text-[#41544a] hover:text-[#0E6B3A]">Admin Portal</button>
            <a href="#contact" className="block text-[#41544a] hover:text-[#0E6B3A]">Contact Support</a>
          </div>
        </div>

        <div className="max-w-[1340px] mx-auto px-5 sm:px-8 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#60756a]">
          <span>&copy; {new Date().getFullYear()} Health Diary Tracker. All rights reserved.</span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-[#0E6B3A]">
              Privacy Policy
            </button>
            <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-[#0E6B3A]">
              Terms and Conditions
            </button>
          </div>
        </div>
      </footer>

      {/* Feature Learn More Modal */}
      {selectedFeature && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0c1b14]/45 backdrop-blur-[2px] p-4 animate-gentle-fade"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#dcebe2] rounded-[28px] shadow-2xl max-w-md w-full p-7">
            <div className="flex items-start justify-between gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#e3f3ea] text-[#0E6B3A] flex items-center justify-center">
                <selectedFeature.icon className="w-6 h-6" />
              </div>
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="p-1.5 text-[#60756a] hover:text-[#0c1b14] rounded-full hover:bg-[#eaf5ee]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <h3 className="mt-4 font-display text-xl font-bold text-[#0c1b14]">
              {selectedFeature.title}
            </h3>
            <p className="mt-2 text-sm text-[#41544a] leading-relaxed">{selectedFeature.short}</p>
            <p className="mt-3 text-sm text-[#41544a] leading-relaxed bg-[#f3f9f5] p-4 rounded-2xl">
              {selectedFeature.details}
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedFeature(null)}
                className="px-4 py-2 text-sm font-medium text-[#2a3e34] bg-[#eaf5ee] hover:bg-[#dcebe2] rounded-full"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFeature(null);
                  onOpenAuth('register');
                }}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full"
              >
                Try It Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Privacy / Terms Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0c1b14]/45 backdrop-blur-[2px] p-4 animate-gentle-fade"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-[#dcebe2] rounded-[28px] shadow-2xl max-w-lg w-full p-7">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#e5f0e9]">
              <h3 className="font-display text-xl font-bold text-[#0c1b14]">
                {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="p-1.5 text-[#60756a] hover:text-[#0c1b14] rounded-full hover:bg-[#eaf5ee]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-[#41544a] leading-relaxed">
              {legalModal === 'privacy' ? (
                <>
                  <p>
                    Health Diary Tracker stores your account profile, vital sign entries, medication
                    records, and reminder logs strictly for your personal access.
                  </p>
                  <p>
                    Passwords are encrypted using salted cryptographic hashing. Other users and
                    administrators cannot view private vital-sign readings or medication details.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Health Diary Tracker is a personal wellness record-keeping platform. Any BMI
                    calculations or reference bands shown are strictly informational and do not
                    constitute medical advice or diagnosis.
                  </p>
                  <p>
                    Consult a qualified healthcare professional for clinical interpretation or
                    treatment decisions.
                  </p>
                </>
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#0E6B3A] hover:bg-[#0a542d] rounded-full"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
