'use client';

export function PartyBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="party-bg-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Veylo dalga aksanı (üst ve alt yumuşak kavisli parıltılar) */}
      <svg
        viewBox="0 0 430 220"
        fill="none"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-0 h-56 w-full opacity-35"
      >
        <path
          d="M-20 140C85 190 195 75 315 125C375 150 415 125 455 100V0H-20V140Z"
          fill="url(#veylo-top-wave)"
        />
        <defs>
          <linearGradient
            id="veylo-top-wave"
            x1="0"
            y1="0"
            x2="430"
            y2="180"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#0B2A6F" stopOpacity="0.9" />
            <stop offset="1" stopColor="#020B26" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div
        className="absolute -right-24 top-12 h-64 w-64 rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(255,149,0,0.16) 0%, transparent 70%)' }}
      />
      <div
        className="absolute -left-24 bottom-24 h-72 w-72 rounded-full blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(11,42,111,0.55) 0%, transparent 72%)' }}
      />
    </div>
  );
}
