import { SafeImage } from '../ui/SafeImage';

const HERO_DIARY_IMG = '/assets/aistudio/image_50970013.png';

export function HeroIllustration() {
  return (
    <div
      className="relative w-full max-w-[660px] mx-auto select-none"
      aria-label="3D Health Diary illustration showing a checklist for Track Vitals, Manage Medications, and View Reports alongside a red ECG heart, calendar, blood pressure monitor, and stethoscope"
    >
      <div
        aria-hidden="true"
        className="absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(155,216,180,0.46)_0%,rgba(227,243,234,0.22)_55%,transparent_75%)] blur-2xl pointer-events-none animate-aura-breathe"
      />
      <div className="relative aspect-[1.08/1] overflow-hidden rounded-[36px] [mask-image:radial-gradient(ellipse_90%_90%_at_50%_48%,#000_64%,transparent_100%)] animate-hero-float">
        <SafeImage
          src={HERO_DIARY_IMG}
          alt="Health Diary clipboard displaying Track Vitals, Manage Medications, and View Reports with a red heart ECG, digital monitor reading 72, wooden calendar, and stethoscope"
          className="w-full h-full object-cover object-[50%_46%] mix-blend-multiply scale-[1.04] transition-transform duration-700 ease-out hover:scale-[1.07]"
        />
      </div>
    </div>
  );
}
