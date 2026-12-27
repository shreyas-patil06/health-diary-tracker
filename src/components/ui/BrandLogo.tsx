interface BrandLogoProps {
  size?: 'sm' | 'md';
  showText?: boolean;
}

export function BrandLogo({ size = 'md', showText = true }: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-[15px]' : 'text-[17px]';

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <path
          d="M20 35.5C20 35.5 5 26.2 5 14.8C5 9.8 8.9 6 13.7 6C16.6 6 19.1 7.4 20 9.6C20.9 7.4 23.4 6 26.3 6C31.1 6 35 9.8 35 14.8C35 26.2 20 35.5 20 35.5Z"
          fill="#0E6B3A"
        />
        <path
          d="M9.5 20H14.2L16.4 15.2L19.4 25.4L22.2 17.5L24 20H30.5"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <span
          className={`font-display ${textSize} font-bold tracking-tight text-[#0E6B3A] whitespace-nowrap`}
        >
          Health Diary Tracker
        </span>
      )}
    </span>
  );
}
