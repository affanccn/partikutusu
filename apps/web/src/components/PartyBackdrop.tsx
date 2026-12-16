'use client';

import { Crown, Dices, Gamepad2, Palette, Sparkles, Star, Trophy } from 'lucide-react';

export function PartyBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="party-bg-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* 1. Canlı Hareketli Resimli Duvar Kağıdı */}
      <div
        className="party-bg-drift absolute inset-0 opacity-45"
        style={{
          backgroundImage: "url('/images/party-scene-bg.svg')",
          backgroundSize: '420px 420px',
          backgroundRepeat: 'repeat',
        }}
      />

      {/* 2. İnce Parlak Nokta Dokusu */}
      <div className="party-pattern absolute inset-0 opacity-35" />

      {/* 3. Sahne Işıkları ve Canlı Renk Huzmeleri */}
      <div className="party-aurora absolute -left-24 -top-24 h-[36rem] w-[36rem] rounded-full bg-cyan-400/35 blur-[110px]" />
      <div className="party-aurora-delayed absolute -right-24 -top-16 h-[34rem] w-[34rem] rounded-full bg-pink-500/35 blur-[115px]" />
      <div className="party-aurora absolute left-1/3 top-1/4 h-[30rem] w-[30rem] -translate-x-1/2 rounded-full bg-amber-400/25 blur-[120px]" />
      <div className="party-aurora-delayed absolute -bottom-28 -left-16 h-[32rem] w-[32rem] rounded-full bg-emerald-400/20 blur-[110px]" />
      <div className="party-aurora absolute -bottom-24 right-0 h-[36rem] w-[36rem] rounded-full bg-fuchsia-500/30 blur-[120px]" />

      {/* Dönen Sahne Projektör Hüzmeleri */}
      <div className="party-spotlight absolute -top-32 left-[18%] h-[75vh] w-44 -rotate-12 bg-gradient-to-b from-amber-300/20 via-pink-400/10 to-transparent blur-2xl" />
      <div
        className="party-spotlight absolute -top-32 right-[18%] h-[75vh] w-44 rotate-12 bg-gradient-to-b from-cyan-300/20 via-indigo-400/10 to-transparent blur-2xl"
        style={{ animationDelay: '3.5s' }}
      />

      {/* 4. Köşelerde Süzülen Yüzen Oyun Kartı Görselleri (Geniş Ekranlar) */}
      <div className="party-float-slow hidden 2xl:block absolute left-6 top-28 h-28 w-44 -rotate-12 overflow-hidden rounded-2xl border border-white/25 bg-white/10 p-1 opacity-35 shadow-2xl backdrop-blur-sm">
        <img
          src="/images/games/draw-game.jpg"
          alt=""
          className="h-full w-full rounded-xl object-cover"
        />
      </div>
      <div className="party-float hidden 2xl:block absolute right-6 top-32 h-28 w-44 rotate-12 overflow-hidden rounded-2xl border border-white/25 bg-white/10 p-1 opacity-35 shadow-2xl backdrop-blur-sm">
        <img
          src="/images/games/where-is.svg"
          alt=""
          className="h-full w-full rounded-xl object-cover"
        />
      </div>
      <div className="party-float hidden 2xl:block absolute left-8 bottom-24 h-28 w-44 rotate-6 overflow-hidden rounded-2xl border border-white/25 bg-white/10 p-1 opacity-30 shadow-2xl backdrop-blur-sm">
        <img
          src="/images/games/spy-game.jpg"
          alt=""
          className="h-full w-full rounded-xl object-cover"
        />
      </div>
      <div className="party-float-slow hidden 2xl:block absolute right-8 bottom-24 h-28 w-44 -rotate-6 overflow-hidden rounded-2xl border border-white/25 bg-white/10 p-1 opacity-30 shadow-2xl backdrop-blur-sm">
        <img
          src="/images/games/eyeball.svg"
          alt=""
          className="h-full w-full rounded-xl object-cover"
        />
      </div>

      {/* 5. Parıldayan Konfeti Yıldızları */}
      <span className="party-twinkle absolute left-[18%] top-[22%] h-2.5 w-2.5 rounded-full bg-amber-300/85 blur-[0.5px]" />
      <span
        className="party-twinkle absolute right-[16%] top-[30%] h-3 w-3 rounded-full bg-pink-300/85 blur-[0.5px]"
        style={{ animationDelay: '1.1s' }}
      />
      <span
        className="party-twinkle absolute left-[42%] bottom-[20%] h-2.5 w-2.5 rounded-full bg-cyan-300/85 blur-[0.5px]"
        style={{ animationDelay: '2.2s' }}
      />
      <span
        className="party-twinkle absolute right-[30%] bottom-[16%] h-2.5 w-2.5 rounded-full bg-emerald-300/85 blur-[0.5px]"
        style={{ animationDelay: '0.6s' }}
      />

      {/* Süzülen Vektör Oyun İkonları */}
      <Dices className="party-float-slow absolute left-[3%] top-[14%] h-14 w-14 -rotate-12 text-amber-200/25 sm:h-20 sm:w-20" />
      <Gamepad2 className="party-float absolute right-[4%] top-[18%] h-16 w-16 rotate-12 text-cyan-200/25 sm:h-24 sm:w-24" />
      <Crown className="party-float-slow absolute left-[5%] bottom-[14%] h-14 w-14 rotate-12 text-yellow-200/25 sm:h-20 sm:w-20" />
      <Palette className="party-float absolute right-[5%] bottom-[12%] h-16 w-16 -rotate-12 text-pink-200/25 sm:h-20 sm:w-20" />
      <Trophy className="hidden lg:block party-float absolute left-[7%] top-[52%] h-16 w-16 -rotate-6 text-emerald-200/20" />
      <Sparkles className="hidden lg:block party-float-slow absolute right-[7%] top-[54%] h-16 w-16 rotate-12 text-amber-200/20" />
      <Star className="party-float absolute left-[48%] top-[5%] h-8 w-8 rotate-12 text-amber-200/25" />

      {/* Alt Dalgalı Işıltı Şeridi */}
      <svg
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 h-28 w-full opacity-25"
      >
        <path
          d="M0,96 C240,144 480,32 720,84 C960,136 1200,48 1440,88 L1440,160 L0,160 Z"
          fill="#fbbf24"
        />
        <path
          d="M0,120 C300,64 600,152 960,104 C1180,74 1340,120 1440,112 L1440,160 L0,160 Z"
          fill="#ec4899"
        />
      </svg>
    </div>
  );
}
