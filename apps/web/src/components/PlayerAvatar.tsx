'use client';

import {
  DEFAULT_PLAYER_AVATAR,
  getPlayerColorDefinition,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import { Crown } from 'lucide-react';

export interface PlayerColorTheme {
  label: string;
  gradient: string;
  swatch: string;
  cardBorder: string;
  cardBg: string;
  glow: string;
  textAccent: string;
}

export const PLAYER_COLOR_THEMES: Record<PlayerColorId, PlayerColorTheme> = {
  amber: {
    label: 'Altın',
    gradient: 'from-amber-400 to-orange-500 text-slate-950',
    swatch: 'bg-amber-400',
    cardBorder: 'border-amber-400/50',
    cardBg: 'bg-amber-500/10',
    glow: 'shadow-amber-500/20',
    textAccent: 'text-amber-300',
  },
  rose: {
    label: 'Mercan',
    gradient: 'from-rose-500 to-pink-600 text-white',
    swatch: 'bg-rose-600',
    cardBorder: 'border-rose-400/50',
    cardBg: 'bg-rose-500/10',
    glow: 'shadow-rose-500/20',
    textAccent: 'text-rose-300',
  },
  violet: {
    label: 'Mor',
    gradient: 'from-violet-600 to-indigo-700 text-white',
    swatch: 'bg-violet-700',
    cardBorder: 'border-violet-400/50',
    cardBg: 'bg-violet-500/10',
    glow: 'shadow-violet-500/20',
    textAccent: 'text-violet-300',
  },
  emerald: {
    label: 'Zümrüt',
    gradient: 'from-emerald-400 to-teal-500 text-slate-950',
    swatch: 'bg-emerald-500',
    cardBorder: 'border-emerald-400/50',
    cardBg: 'bg-emerald-500/10',
    glow: 'shadow-emerald-500/20',
    textAccent: 'text-emerald-300',
  },
  cyan: {
    label: 'Turkuaz',
    gradient: 'from-cyan-400 to-blue-500 text-slate-950',
    swatch: 'bg-cyan-500',
    cardBorder: 'border-cyan-400/50',
    cardBg: 'bg-cyan-500/10',
    glow: 'shadow-cyan-500/20',
    textAccent: 'text-cyan-300',
  },
  fuchsia: {
    label: 'Fuşya',
    gradient: 'from-fuchsia-600 to-purple-700 text-white',
    swatch: 'bg-fuchsia-700',
    cardBorder: 'border-fuchsia-400/50',
    cardBg: 'bg-fuchsia-500/10',
    glow: 'shadow-fuchsia-500/20',
    textAccent: 'text-fuchsia-300',
  },
  orange: {
    label: 'Turuncu',
    gradient: 'from-orange-400 to-amber-500 text-slate-950',
    swatch: 'bg-orange-500',
    cardBorder: 'border-orange-400/50',
    cardBg: 'bg-orange-500/10',
    glow: 'shadow-orange-500/20',
    textAccent: 'text-orange-300',
  },
  sky: {
    label: 'Gökyüzü',
    gradient: 'from-sky-400 to-cyan-500 text-slate-950',
    swatch: 'bg-sky-400',
    cardBorder: 'border-sky-400/50',
    cardBg: 'bg-sky-500/10',
    glow: 'shadow-sky-500/20',
    textAccent: 'text-sky-300',
  },
  lime: {
    label: 'Limon',
    gradient: 'from-lime-400 to-emerald-400 text-slate-950',
    swatch: 'bg-lime-500',
    cardBorder: 'border-lime-400/50',
    cardBg: 'bg-lime-500/10',
    glow: 'shadow-lime-500/20',
    textAccent: 'text-lime-300',
  },
  pink: {
    label: 'Şeker',
    gradient: 'from-pink-400 to-rose-400 text-slate-950',
    swatch: 'bg-pink-400',
    cardBorder: 'border-pink-400/50',
    cardBg: 'bg-pink-500/10',
    glow: 'shadow-pink-500/20',
    textAccent: 'text-pink-300',
  },
  teal: {
    label: 'Deniz',
    gradient: 'from-teal-400 to-emerald-500 text-slate-950',
    swatch: 'bg-teal-500',
    cardBorder: 'border-teal-400/50',
    cardBg: 'bg-teal-500/10',
    glow: 'shadow-teal-500/20',
    textAccent: 'text-teal-300',
  },
  indigo: {
    label: 'Çivit',
    gradient: 'from-indigo-600 to-blue-700 text-white',
    swatch: 'bg-indigo-700',
    cardBorder: 'border-indigo-400/50',
    cardBg: 'bg-indigo-500/10',
    glow: 'shadow-indigo-500/20',
    textAccent: 'text-indigo-300',
  },
};

interface PlayerAvatarProps {
  id?: string;
  nickname: string;
  avatar?: PlayerAvatarId;
  color?: PlayerColorId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isHost?: boolean;
  isConnected?: boolean;
}

export function PlayerAvatar({
  avatar = DEFAULT_PLAYER_AVATAR,
  color = 'amber',
  size = 'md',
  isHost = false,
  isConnected = true,
}: PlayerAvatarProps) {
  const colorDef = getPlayerColorDefinition(color);

  const sizeClass =
    size === 'xs'
      ? 'h-7 w-7 text-sm rounded-full'
      : size === 'sm'
        ? 'h-9 w-9 text-lg rounded-full'
        : size === 'lg'
          ? 'h-14 w-14 text-2xl rounded-full'
          : 'h-11 w-11 text-xl rounded-full';

  return (
    <div className="relative shrink-0">
      <div
        style={{ backgroundColor: colorDef.bgHex, color: colorDef.textHex }}
        className={`flex items-center justify-center font-bold shadow-md ring-2 ring-white/15 transition-all duration-200 ${sizeClass} ${
          !isConnected ? 'opacity-45 grayscale' : ''
        }`}
      >
        <span aria-hidden="true" className="leading-none">
          {avatar}
        </span>
      </div>
      {isHost ? (
        <span
          title="Host"
          className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border border-[#09071a] bg-amber-300 text-slate-950 shadow"
        >
          <Crown className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">Oda kurucusu</span>
        </span>
      ) : null}
    </div>
  );
}
