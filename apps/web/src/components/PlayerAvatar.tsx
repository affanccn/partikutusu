'use client';

import type { PlayerColorId } from '@parti/shared';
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
    swatch: 'bg-rose-500',
    cardBorder: 'border-rose-400/50',
    cardBg: 'bg-rose-500/10',
    glow: 'shadow-rose-500/20',
    textAccent: 'text-rose-300',
  },
  violet: {
    label: 'Mor',
    gradient: 'from-violet-500 to-indigo-600 text-white',
    swatch: 'bg-violet-500',
    cardBorder: 'border-violet-400/50',
    cardBg: 'bg-violet-500/10',
    glow: 'shadow-violet-500/20',
    textAccent: 'text-violet-300',
  },
  emerald: {
    label: 'Zümrüt',
    gradient: 'from-emerald-400 to-teal-500 text-slate-950',
    swatch: 'bg-emerald-400',
    cardBorder: 'border-emerald-400/50',
    cardBg: 'bg-emerald-500/10',
    glow: 'shadow-emerald-500/20',
    textAccent: 'text-emerald-300',
  },
  cyan: {
    label: 'Turkuaz',
    gradient: 'from-cyan-400 to-blue-500 text-slate-950',
    swatch: 'bg-cyan-400',
    cardBorder: 'border-cyan-400/50',
    cardBg: 'bg-cyan-500/10',
    glow: 'shadow-cyan-500/20',
    textAccent: 'text-cyan-300',
  },
  fuchsia: {
    label: 'Fuşya',
    gradient: 'from-fuchsia-500 to-purple-600 text-white',
    swatch: 'bg-fuchsia-500',
    cardBorder: 'border-fuchsia-400/50',
    cardBg: 'bg-fuchsia-500/10',
    glow: 'shadow-fuchsia-500/20',
    textAccent: 'text-fuchsia-300',
  },
  orange: {
    label: 'Turuncu',
    gradient: 'from-orange-400 to-red-500 text-slate-950',
    swatch: 'bg-orange-500',
    cardBorder: 'border-orange-400/50',
    cardBg: 'bg-orange-500/10',
    glow: 'shadow-orange-500/20',
    textAccent: 'text-orange-300',
  },
  sky: {
    label: 'Gökyüzü',
    gradient: 'from-sky-400 to-indigo-500 text-slate-950',
    swatch: 'bg-sky-400',
    cardBorder: 'border-sky-400/50',
    cardBg: 'bg-sky-500/10',
    glow: 'shadow-sky-500/20',
    textAccent: 'text-sky-300',
  },
  lime: {
    label: 'Limon',
    gradient: 'from-lime-400 to-emerald-500 text-slate-950',
    swatch: 'bg-lime-400',
    cardBorder: 'border-lime-400/50',
    cardBg: 'bg-lime-500/10',
    glow: 'shadow-lime-500/20',
    textAccent: 'text-lime-300',
  },
  pink: {
    label: 'Şeker',
    gradient: 'from-pink-400 to-rose-500 text-slate-950',
    swatch: 'bg-pink-400',
    cardBorder: 'border-pink-400/50',
    cardBg: 'bg-pink-500/10',
    glow: 'shadow-pink-500/20',
    textAccent: 'text-pink-300',
  },
};

const FALLBACK_GRADIENTS = Object.values(PLAYER_COLOR_THEMES).map((theme) => theme.gradient);
const AVATAR_BADGES = ['🎮', '🦊', '🚀', '⚡', '🎨', '🕵️', '🌟', '🎲'] as const;

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

interface PlayerAvatarProps {
  id: string;
  nickname: string;
  color?: PlayerColorId;
  size?: 'sm' | 'md' | 'lg';
  isHost?: boolean;
  isConnected?: boolean;
}

export function PlayerAvatar({
  id,
  nickname,
  color,
  size = 'md',
  isHost = false,
  isConnected = true,
}: PlayerAvatarProps) {
  const hash = hashString(id || nickname);
  const gradient = color
    ? PLAYER_COLOR_THEMES[color].gradient
    : FALLBACK_GRADIENTS[hash % FALLBACK_GRADIENTS.length]!;
  const badge = AVATAR_BADGES[(hash >> 3) % AVATAR_BADGES.length]!;
  const initial = nickname.trim().charAt(0).toLocaleUpperCase('tr-TR') || '?';

  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-sm rounded-xl'
      : size === 'lg'
        ? 'h-14 w-14 text-xl rounded-2xl'
        : 'h-11 w-11 text-base rounded-2xl';

  return (
    <div className="relative shrink-0">
      <div
        className={`flex items-center justify-center bg-gradient-to-br font-display font-bold shadow-md transition-all duration-300 ${sizeClass} ${gradient} ${
          !isConnected ? 'opacity-45 grayscale' : ''
        }`}
      >
        <span>{initial}</span>
      </div>
      {isHost ? (
        <span
          title="Host"
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#09071a] bg-amber-400 text-slate-950 shadow transition-transform duration-300"
        >
          <Crown className="h-3 w-3" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#09071a] bg-[#1b1742] text-[10px] leading-none"
        >
          {badge}
        </span>
      )}
    </div>
  );
}
