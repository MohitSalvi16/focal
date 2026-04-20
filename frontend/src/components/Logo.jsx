export default function Logo({ size = 52, className }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Focal logo"
    >
      <defs>
        {/* Sphere base — simulates a 3D orb */}
        <radialGradient id="orb" cx="35%" cy="30%" r="75%">
          <stop offset="0%"  stopColor="#d2e0ff" />
          <stop offset="35%" stopColor="#7aa2ff" />
          <stop offset="75%" stopColor="#5a6fe0" />
          <stop offset="100%" stopColor="#2d2b78" />
        </radialGradient>

        {/* Inner pupil — violet orb */}
        <radialGradient id="pupil" cx="40%" cy="35%" r="70%">
          <stop offset="0%"  stopColor="#f5efff" />
          <stop offset="45%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#4b2396" />
        </radialGradient>

        {/* Highlight for glassy shine */}
        <radialGradient id="highlight" cx="40%" cy="25%" r="40%">
          <stop offset="0%"  stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>

        {/* Soft drop-shadow under the orb */}
        <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>

      {/* Floor shadow — gives it presence in 3D space */}
      <ellipse cx="32" cy="58" rx="20" ry="3" fill="#000" opacity="0.35" filter="url(#soft)" />

      {/* Main orb */}
      <circle cx="32" cy="30" r="26" fill="url(#orb)" />

      {/* Perspective rings — ellipses simulate tilt */}
      <ellipse cx="32" cy="30" rx="26" ry="7"  fill="none" stroke="#ffffff" strokeWidth="0.9" opacity="0.35" />
      <ellipse cx="32" cy="30" rx="18" ry="4.5" fill="none" stroke="#ffffff" strokeWidth="0.9" opacity="0.55" />
      <ellipse cx="32" cy="30" rx="10" ry="2.5" fill="none" stroke="#ffffff" strokeWidth="0.9" opacity="0.8"  />

      {/* Central pupil / focal point */}
      <circle cx="32" cy="30" r="7" fill="url(#pupil)" />

      {/* Glass highlight on top */}
      <ellipse cx="24" cy="18" rx="14" ry="8" fill="url(#highlight)" />

      {/* Tiny spec of light */}
      <circle cx="25" cy="20" r="1.8" fill="#ffffff" opacity="0.95" />
      <circle cx="28" cy="16" r="0.7" fill="#ffffff" opacity="0.75" />
    </svg>
  );
}
