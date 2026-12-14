'use client';

import { Crown } from 'lucide-react';

const AVATAR_GRADIENTS = [
  'from-amber-400 to-orange-500 text-slate-950',
  'from-pink-500 to-rose-500 text-white',
  'from-violet-500 to-indigo-600 text-white',
  'from-emerald-400 to-teal-500 text-slate-950',
  'from-cyan-400 to-blue-500 text-slate-950',
  'from-fuchsia-500 to-purple-600 text-white',
  'from-yellow-400 to-amber-500 text-slate-950',
  'from-orange-500 to-pink-500 text-white',
] as const;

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
  size?: 'sm' | 'md' | 'lg';
  isHost?: boolean;
  isConnected?: boolean;
}

export function PlayerAvatar({
  id,
  nickname,
  size = 'md',
  isHost = false,
  isConnected = true,
}: PlayerAvatarProps) {
  const hash = hashString(id || nickname);
  const gradient = AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]!;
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
        className={`flex items-center justify-center bg-gradient-to-br font-display font-bold shadow-md ${sizeClass} ${gradient} ${
          !isConnected ? 'opacity-45 grayscale' : ''
        }`}
      >
        <span>{initial}</span>
      </div>
      {isHost ? (
        <span
          title="Host"
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-[#09071a] bg-amber-400 text-slate-950 shadow"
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
