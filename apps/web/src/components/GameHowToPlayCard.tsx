'use client';

import { BookOpen, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { getGameGuide, type GuideAnimationKind } from '../lib/gameGuides';

interface GameHowToPlayCardProps {
  gameId: string;
  gameName: string;
  compact?: boolean;
}

function GuideMiniAnimation({ kind }: { kind: GuideAnimationKind }) {
  switch (kind) {
    case 'map-pin':
      return (
        <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-cyan-400/25 bg-[#0d2a42]">
          <svg viewBox="0 0 220 96" className="h-full w-full">
            <polygon
              points="26,34 62,26 128,24 188,28 194,64 146,72 80,70 32,62"
              fill="#e9d8a6"
              stroke="#0b1528"
              strokeWidth="2.5"
            />
            <circle cx="110" cy="48" r="6" fill="#facc15" stroke="#0b1528" strokeWidth="2" />
            <g className="guide-anim-pin">
              <line x1="88" y1="44" x2="88" y2="26" stroke="#0b1528" strokeWidth="2.5" />
              <circle cx="88" cy="24" r="6" fill="#f43f5e" stroke="#0b1528" strokeWidth="2" />
            </g>
            <line
              x1="88"
              y1="44"
              x2="110"
              y2="48"
              stroke="#38bdf8"
              strokeWidth="2"
              strokeDasharray="4 3"
            />
          </svg>
        </div>
      );

    case 'parabola':
      return (
        <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-cyan-400/25 bg-[#0e2438]">
          <svg viewBox="0 0 220 96" className="h-full w-full">
            <line x1="16" y1="78" x2="204" y2="78" stroke="#ffffff" strokeWidth="3" />
            <path
              d="M 24 62 Q 86 6 164 78"
              fill="none"
              stroke="#fb923c"
              strokeWidth="3.5"
              strokeDasharray="6 4"
            />
            <circle className="guide-anim-ball" cx="76" cy="30" r="7" fill="#fb923c" />
            <line x1="164" y1="68" x2="164" y2="86" stroke="#34d399" strokeWidth="4" />
          </svg>
        </div>
      );

    case 'forehead-card':
      return (
        <div className="relative flex h-24 w-full items-center justify-around overflow-hidden rounded-xl border border-amber-400/25 bg-[#150f36] px-3">
          <div className="guide-anim-float flex h-14 w-16 flex-col items-center justify-center rounded-xl border-2 border-amber-400/70 bg-amber-400/15">
            <span className="text-lg font-black text-amber-200">???</span>
            <span className="text-[9px] font-bold text-amber-300/80">Sen</span>
          </div>
          <span className="text-xs font-extrabold text-indigo-200/75">Evet / Hayır?</span>
          <div className="flex h-14 w-16 flex-col items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/15">
            <span className="text-sm font-black text-emerald-200">★</span>
            <span className="text-[9px] font-bold text-emerald-200/80">Rakip</span>
          </div>
        </div>
      );

    case 'draw-strokes':
    case 'telephone-chain':
      return (
        <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-orange-400/25 bg-[#0f172a]">
          <svg viewBox="0 0 220 96" className="h-full w-full">
            <rect x="28" y="14" width="164" height="68" rx="10" fill="#ffffff" />
            <path
              className="guide-anim-draw"
              d="M 54 60 C 66 26, 98 26, 110 52 C 124 72, 152 34, 168 42"
              fill="none"
              stroke="#ec4899"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );

    case 'spy-radar':
    case 'mafia-moon':
      return (
        <div className="relative flex h-24 w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-rose-400/25 bg-[#120b2d]">
          <div className="h-12 w-12 rounded-xl border border-emerald-400/50 bg-emerald-500/15" />
          <div className="guide-anim-float flex h-14 w-12 items-center justify-center rounded-xl border-2 border-rose-400 bg-rose-500/25 text-lg font-black text-rose-200">
            ?
          </div>
          <div className="h-12 w-12 rounded-xl border border-emerald-400/50 bg-emerald-500/15" />
        </div>
      );

    case 'sort-bars':
      return (
        <div className="relative flex h-24 w-full items-end justify-center gap-2 overflow-hidden rounded-xl border border-cyan-400/25 bg-[#0c1430] pb-3">
          <div className="h-5 w-6 rounded-t-md bg-cyan-400/85" />
          <div className="guide-anim-swap-left h-11 w-6 rounded-t-md bg-sky-400/85" />
          <div className="guide-anim-swap-right h-8 w-6 rounded-t-md bg-indigo-400/85" />
          <div className="h-14 w-6 rounded-t-md bg-violet-400/85" />
          <div className="h-16 w-6 rounded-t-md bg-fuchsia-400/85" />
        </div>
      );

    case 'dial-needle':
      return (
        <div className="relative flex h-24 w-full items-end justify-center overflow-hidden rounded-xl border border-sky-400/25 bg-[#0e1033] pb-3">
          <div className="relative h-14 w-28 overflow-hidden rounded-t-full border-4 border-b-0 border-sky-400/50 bg-gradient-to-r from-sky-500/30 via-amber-400/25 to-rose-500/30">
            <div className="guide-anim-needle absolute bottom-0 left-1/2 h-11 w-1 -translate-x-1/2 origin-bottom rounded-full bg-amber-300" />
          </div>
        </div>
      );

    case 'bomb-tick':
      return (
        <div className="relative flex h-24 w-full items-center justify-center gap-4 overflow-hidden rounded-xl border border-orange-500/30 bg-[#1c0c19]">
          <span className="rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 py-1 font-mono text-sm font-black text-amber-200">
            KA
          </span>
          <div className="guide-anim-bomb flex h-11 w-11 items-center justify-center rounded-full border-2 border-orange-400 bg-rose-600/35 text-lg">
            💣
          </div>
          <span className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-extrabold text-emerald-200">
            KALE →
          </span>
        </div>
      );

    case 'timing-stop':
    case 'faucet-fill':
      return (
        <div className="relative flex h-24 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-cyan-400/25 bg-[#0a1930] px-5">
          <div className="h-5 w-full overflow-hidden rounded-full border border-cyan-300/30 bg-slate-950 p-0.5">
            <div className="guide-anim-fill h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" />
          </div>
          <span className="text-[11px] font-bold text-cyan-200">%100’e en yakın anda DUR!</span>
        </div>
      );

    case 'water-grid':
      return (
        <div className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-cyan-400/25 bg-[#0c1d38]">
          <div className="grid grid-cols-5 gap-1">
            {Array.from({ length: 15 }, (_, idx) => (
              <div
                key={idx}
                className={`h-4 w-4 rounded-sm ${
                  idx === 7
                    ? 'guide-anim-float bg-amber-400'
                    : idx === 9
                      ? 'bg-cyan-400'
                      : 'bg-indigo-900/80'
                }`}
              />
            ))}
          </div>
        </div>
      );

    case 'card-match':
      return (
        <div className="relative flex h-24 w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-rose-400/25 bg-[#190e2e]">
          <div className="h-14 w-10 -rotate-6 rounded-lg border-2 border-rose-300 bg-rose-500/80 shadow" />
          <span className="text-sm font-black text-amber-300">→</span>
          <div className="guide-anim-float h-14 w-10 rotate-6 rounded-lg border-2 border-emerald-300 bg-emerald-500/80 shadow" />
        </div>
      );

    case 'story-book':
      return (
        <div className="relative flex h-24 w-full items-center justify-center gap-3 overflow-hidden rounded-xl border border-amber-400/25 bg-[#1b122b] px-4">
          <div className="flex h-14 w-24 flex-col justify-center gap-1.5 rounded-lg border border-amber-200/40 bg-amber-100/10 p-2">
            <div className="h-1.5 w-16 rounded-full bg-amber-200/70" />
            <div className="h-1.5 w-12 rounded-full bg-emerald-300/80" />
            <div className="h-1.5 w-14 rounded-full bg-pink-300/80" />
          </div>
          <span className="guide-anim-float rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
            🔊 Sesli Oku
          </span>
        </div>
      );

    case 'hex-drop':
      return (
        <div className="relative flex h-24 w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-cyan-400/25 bg-[#09132c] px-4">
          <div className="h-9 w-12 rounded-lg border-2 border-cyan-300/75 bg-cyan-400/25" />
          <div className="guide-anim-bomb flex h-9 w-12 items-center justify-center rounded-lg border-2 border-orange-400 bg-orange-500/35 text-xs font-black text-amber-200">
            !
          </div>
          <div className="guide-anim-float h-9 w-12 rounded-lg border-2 border-sky-300/75 bg-sky-400/25" />
          <span className="text-sm font-black text-amber-300">★</span>
        </div>
      );

    case 'kingdom-scene':
      return (
        <div className="relative h-24 w-full overflow-hidden rounded-xl border border-emerald-400/35 bg-[#1b6d85] shadow-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/games/kingdom-war/guide-scene.png"
            alt="Krallıkların Savaşı adası: kale, kışla, köylü ve askerler"
            width={480}
            height={208}
            loading="lazy"
            className="h-full w-full object-cover"
            style={{ imageRendering: 'pixelated' }}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent px-2.5 py-1">
            <span className="text-[10px] font-extrabold text-amber-200">
              👑 Yönetim · ⚔️ Kışla · 🪵🪙🍖 Ekonomi
            </span>
          </div>
        </div>
      );

    case 'pirate-islands':
      return (
        <div className="relative flex h-24 w-full items-center justify-between overflow-hidden rounded-xl border border-sky-400/35 bg-gradient-to-b from-[#082c47] to-[#051a2d] px-4 shadow-inner">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-black text-amber-300">
              🏝️ Ada → ⚓ Tersane → 🏴‍☠️ Savaş
            </span>
            <span className="text-[11px] font-semibold text-sky-100/85">
              Dokun &amp; Yönlendir · Yan Top Otomatik · Havan Hedefli
            </span>
          </div>
          <div className="guide-anim-float flex h-12 w-12 items-center justify-center rounded-xl border border-amber-300/40 bg-amber-400/15 text-2xl">
            ⛵
          </div>
        </div>
      );

    default:
      return (
        <div className="relative flex h-24 w-full items-center justify-center gap-2.5 overflow-hidden rounded-xl border border-indigo-400/25 bg-[#110d2d] px-4">
          <div className="guide-anim-float h-11 w-14 rounded-xl border border-amber-400/50 bg-amber-400/15" />
          <div className="h-11 w-14 rounded-xl border border-pink-400/50 bg-pink-500/15" />
          <div className="guide-anim-float h-11 w-14 rounded-xl border border-cyan-400/50 bg-cyan-500/15" />
        </div>
      );
  }
}

export function GameHowToPlayCard({ gameId, gameName, compact = false }: GameHowToPlayCardProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const guide = getGameGuide(gameId);

  return (
    <section className="party-card flex flex-col gap-3 border-white/15 bg-gradient-to-br from-[#1b1636]/95 via-[#081E52]/95 to-[#1c142e]/95 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/60 bg-amber-300/20 text-amber-200 shadow-sm">
            <BookOpen className="h-4 w-4" />
          </span>
          <div>
            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
              Nasıl Oynanır?
            </span>
            <h3 className="font-display text-sm font-bold text-white sm:text-base">{gameName}</h3>
          </div>
        </div>

        {!compact ? (
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            {isExpanded ? (
              <>
                Gizle <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Göster <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        ) : null}
      </div>

      {isExpanded ? (
        <div className="grid items-center gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <GuideMiniAnimation kind={guide.animationKind} />
          </div>

          <div className="flex flex-col gap-2 md:col-span-7">
            <p className="text-xs font-semibold text-indigo-100/90">{guide.summary}</p>
            <ol className="flex flex-col gap-1 text-xs text-indigo-100/80">
              {guide.steps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400/20 font-mono text-[10px] font-black text-amber-300">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <div className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
              <Sparkles className="h-3 w-3 shrink-0 text-emerald-300" />
              <span>İpucu: {guide.winTip}</span>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
