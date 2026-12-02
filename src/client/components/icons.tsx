type IconProps = { className?: string };

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const CheckIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export const CrossIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </svg>
);

export const HeartIcon = ({ className, filled }: IconProps & { filled?: boolean }) => (
  <svg {...base} strokeWidth={2} className={className} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
);

export const PinIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M12 17v5M8 3h8M9 3v7.5L6 14v3h12v-3l-3-3.5V3" />
  </svg>
);

export const FlameIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M12 21c3.9 0 6-2.6 6-6 0-3.6-2.6-5.6-3.6-8.8-.3-.9-1.5-1-1.9-.1C11.7 8 10 9 9 8.6 7.4 10.3 6 12.4 6 15c0 3.4 2.1 6 6 6z" />
  </svg>
);

export const ShareIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
  </svg>
);

export const ClockIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 8v4.5l3 1.5" />
  </svg>
);

export const ClipIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M15.5 7.5l-6.4 6.4a2 2 0 0 0 2.8 2.8l6.7-6.7a4 4 0 0 0-5.7-5.7l-6.9 6.9a6 6 0 0 0 8.5 8.5l5.5-5.5" />
  </svg>
);

export const PencilIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
  </svg>
);

export const UpIcon = ({ className, filled }: IconProps & { filled?: boolean }) => (
  <svg {...base} strokeWidth={2} className={className} fill={filled ? 'currentColor' : 'none'}>
    <path d="M12 4l7 8h-4v8H9v-8H5z" />
  </svg>
);

export const EyeIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

export const TargetIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="3.5" />
  </svg>
);
