'use client';

import { Crown, Dices, Gamepad2, Palette, Sparkles, Star, Trophy } from 'lucide-react';

export function PartyBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="party-bg-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* İnce geometrik nokta/ızgara dokusu */}
      <div className="party-pattern absolute inset-0 opacity-45" />

      {/* Canlı aurora & sahne ışığı parlamaları */}
      <div className="party-aurora absolute -left-32 -top-28 h-[34rem] w-[34rem] rounded-full bg-violet-600/35 blur-[110px]" />
      <div className="party-aurora-delayed absolute -right-28 -top-16 h-[32rem] w-[32rem] rounded-full bg-fuchsia-500/30 blur-[110px]" />
      <div className="party-aurora absolute left-1/4 top-1/3 h-[28rem] w-[28rem] -translate-x-1/2 rounded-full bg-indigo-500/25 blur-[120px]" />
      <div className="party-aurora-delayed absolute -bottom-32 -left-20 h-[30rem] w-[30rem] rounded-full bg-amber-500/25 blur-[110px]" />
      <div className="party-aurora absolute -bottom-28 right-0 h-[34rem] w-[34rem] rounded-full bg-pink-500/25 blur-[120px]" />
      <div className="party-aurora-delayed hidden xl:block absolute right-1/4 top-1/2 h-[22rem] w-[22rem] rounded-full bg-cyan-400/15 blur-[100px]" />

      {/* Parıldayan sahne yıldızları */}
      <span className="party-twinkle absolute left-[22%] top-[24%] h-2 w-2 rounded-full bg-amber-300/70 blur-[1px]" />
      <span
        className="party-twinkle absolute right-[18%] top-[34%] h-2.5 w-2.5 rounded-full bg-pink-300/70 blur-[1px]"
        style={{ animationDelay: '1.2s' }}
      />
      <span
        className="party-twinkle absolute left-[38%] bottom-[22%] h-2 w-2 rounded-full bg-cyan-300/70 blur-[1px]"
        style={{ animationDelay: '2.4s' }}
      />
      <span
        className="party-twinkle absolute right-[32%] bottom-[18%] h-2 w-2 rounded-full bg-violet-300/70 blur-[1px]"
        style={{ animationDelay: '0.7s' }}
      />

      {/* Köşelerde yumuşak süzülen yarı saydam parti oyun ikonları */}
      <Dices className="party-float-slow absolute left-[3%] top-[14%] h-14 w-14 -rotate-12 text-amber-300/15 sm:h-20 sm:w-20" />
      <Gamepad2 className="party-float absolute right-[4%] top-[18%] h-16 w-16 rotate-12 text-pink-300/15 sm:h-24 sm:w-24" />
      <Crown className="party-float-slow absolute left-[5%] bottom-[16%] h-14 w-14 rotate-12 text-yellow-300/15 sm:h-20 sm:w-20" />
      <Palette className="party-float absolute right-[5%] bottom-[14%] h-16 w-16 -rotate-12 text-cyan-300/15 sm:h-20 sm:w-20" />
      <Trophy className="hidden lg:block party-float absolute left-[8%] top-[52%] h-16 w-16 -rotate-6 text-orange-300/15" />
      <Sparkles className="hidden lg:block party-float-slow absolute right-[7%] top-[54%] h-16 w-16 rotate-12 text-violet-300/15" />
      <Star className="party-float absolute left-[46%] top-[6%] h-8 w-8 rotate-12 text-amber-300/15" />

      {/* Alt kısımda hafif karartma ile okunabilirlik */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#08051a]/45" />
    </div>
  );
}
