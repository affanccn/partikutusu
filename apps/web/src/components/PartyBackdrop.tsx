'use client';

export function PartyBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 18% 12%, rgba(56, 189, 248, 0.22) 0%, transparent 45%), radial-gradient(circle at 82% 20%, rgba(168, 85, 247, 0.22) 0%, transparent 48%), radial-gradient(circle at 50% 88%, rgba(255, 149, 0, 0.16) 0%, transparent 50%), linear-gradient(180deg, #06163d 0%, #030e2c 52%, #071944 100%)',
      }}
    >
      {/* İnce Vopika ikon deseni */}
      <div
        className="absolute inset-0 opacity-90"
        style={{
          backgroundImage: "url('/images/vopika-pattern-bg.svg')",
          backgroundSize: '320px 320px',
          backgroundRepeat: 'repeat',
        }}
      />
      {/* Renkli parti sahnesi ikonları (zar, kumanda, taç, kartlar, palet) */}
      <div
        className="absolute inset-0 opacity-85"
        style={{
          backgroundImage: "url('/images/party-scene-bg.svg')",
          backgroundSize: '460px 460px',
          backgroundRepeat: 'repeat',
          backgroundPosition: '60px 40px',
        }}
      />
    </div>
  );
}
