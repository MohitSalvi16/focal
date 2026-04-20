/**
 * Single-file icon set. All icons inherit currentColor so they theme with
 * the surrounding text. Stroke-based to match the app's modern aesthetic.
 */
export default function Icon({ name, size = 16, className, strokeWidth = 1.7 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': true,
  };
  switch (name) {
    case 'face':
      return (
        <svg {...props}>
          <circle cx="12" cy="9" r="4" />
          <path d="M4.5 20c1.2-3.5 4.3-5.5 7.5-5.5s6.3 2 7.5 5.5" />
        </svg>
      );
    case 'eye':
      return (
        <svg {...props}>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case 'eye-closed':
      return (
        <svg {...props}>
          <path d="M3 8c2.5 3 5.5 4.5 9 4.5S18.5 11 21 8" />
          <path d="M5 14l-1.5 2M9 16l-.5 2M15 16l.5 2M19 14l1.5 2" />
        </svg>
      );
    case 'compass':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M15.5 8.5L11 13l-2.5 2.5L13 11z" />
        </svg>
      );
    case 'mouth':
      return (
        <svg {...props}>
          <ellipse cx="12" cy="12" rx="8" ry="5" />
          <path d="M5 12c3 2.5 11 2.5 14 0" />
        </svg>
      );
    case 'moon':
      return (
        <svg {...props}>
          <path d="M20.5 14A8.5 8.5 0 1 1 10 3.5 7 7 0 0 0 20.5 14z" />
        </svg>
      );
    case 'arrows-lr':
      return (
        <svg {...props}>
          <path d="M7 8L3 12l4 4M17 8l4 4-4 4M3 12h18" />
        </svg>
      );
    case 'layers':
      return (
        <svg {...props}>
          <path d="M12 3L2 8l10 5 10-5-10-5zM2 17l10 5 10-5M2 12.5l10 5 10-5" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 6.5V12l3.5 2" />
        </svg>
      );
    case 'brain':
      return (
        <svg {...props}>
          <path d="M9.5 3a3 3 0 0 0-3 3v.5a3 3 0 0 0-2 5.5 3 3 0 0 0 2 5.5V18a3 3 0 0 0 3 3V3zM14.5 3a3 3 0 0 1 3 3v.5a3 3 0 0 1 2 5.5 3 3 0 0 1-2 5.5V18a3 3 0 0 1-3 3V3z" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...props}>
          <rect x="4.5" y="11" width="15" height="9.5" rx="2" />
          <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
        </svg>
      );
    case 'chart':
      return (
        <svg {...props}>
          <path d="M3 3v18h18" />
          <path d="M7 14l4-4 4 4 5-5" />
        </svg>
      );
    case 'target':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        </svg>
      );
    case 'cup':
      return (
        <svg {...props}>
          <path d="M4 7h13v8a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V7zM17 10h2a3 3 0 0 1 0 6h-2" />
          <path d="M8 3v2M11 3v2M14 3v2" />
        </svg>
      );
    case 'sparkle':
      return (
        <svg {...props}>
          <path d="M12 3l1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5zM19 3l.5 2 2 .5-2 .5-.5 2-.5-2-2-.5 2-.5zM5 18l.5 2 2 .5-2 .5-.5 2-.5-2-2-.5 2-.5z" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 3l8 3v6c0 4.5-3.5 8-8 9-4.5-1-8-4.5-8-9V6l8-3z" />
        </svg>
      );
    default:
      return null;
  }
}
