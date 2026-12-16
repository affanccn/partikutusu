'use client';

export function PartyBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="party-bg-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage: "url('/images/emoji-sticker-bg.svg')",
          backgroundSize: '360px 360px',
          backgroundRepeat: 'repeat',
        }}
      />
    </div>
  );
}
