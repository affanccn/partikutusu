'use client';

export function PartyBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="party-bg-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "url('/images/vopika-pattern-bg.svg')",
          backgroundSize: '300px 300px',
          backgroundRepeat: 'repeat',
        }}
      />
    </div>
  );
}
