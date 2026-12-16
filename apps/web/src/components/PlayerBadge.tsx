'use client';

import {
  DEFAULT_PLAYER_AVATAR,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import { Bot, Eye, Skull, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { PlayerAvatar } from './PlayerAvatar';
import { useRoomPlayer } from './RoomPlayersContext';

export interface PlayerBadgeProps {
  playerId?: string;
  nickname: string;
  avatar?: PlayerAvatarId;
  color?: PlayerColorId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isHost?: boolean;
  isSelf?: boolean;
  isConnected?: boolean;
  isEliminated?: boolean;
  isSpectator?: boolean;
  isBot?: boolean;
  subtitle?: string;
  trailing?: ReactNode;
  className?: string;
}

export function PlayerBadge({
  playerId,
  nickname,
  avatar,
  color,
  size = 'sm',
  isHost,
  isSelf = false,
  isConnected,
  isEliminated = false,
  isSpectator = false,
  isBot,
  subtitle,
  trailing,
  className = '',
}: PlayerBadgeProps) {
  const ctxPlayer = useRoomPlayer(playerId);

  const resolvedAvatar = avatar ?? ctxPlayer?.avatar ?? DEFAULT_PLAYER_AVATAR;
  const resolvedColor = color ?? ctxPlayer?.color ?? 'amber';
  const resolvedHost = isHost ?? ctxPlayer?.isHost ?? false;
  const resolvedConnected = isConnected ?? ctxPlayer?.isConnected ?? true;
  const resolvedBot = isBot ?? ctxPlayer?.isBot ?? false;

  return (
    <div className={`flex min-w-0 items-center justify-between gap-2 ${className}`}>
      <div className="flex min-w-0 items-center gap-2.5">
        <PlayerAvatar
          id={playerId}
          nickname={nickname}
          avatar={resolvedAvatar}
          color={resolvedColor}
          size={size}
          isHost={resolvedHost}
          isConnected={resolvedConnected && !isEliminated}
        />
        <div className="flex min-w-0 flex-col">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`truncate font-bold leading-tight ${
                size === 'xs' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm'
              } ${isEliminated ? 'text-slate-400 line-through' : 'text-white'}`}
            >
              {nickname}
            </span>
            {isSelf ? (
              <span className="shrink-0 rounded-full bg-violet-500/25 px-1.5 py-0.5 text-[10px] font-extrabold text-violet-200">
                Sen
              </span>
            ) : null}
            {resolvedBot ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-200">
                <Bot className="h-2.5 w-2.5" aria-hidden="true" />
                Bot
              </span>
            ) : null}
            {!resolvedConnected ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                Çevrimdışı
              </span>
            ) : null}
            {isEliminated ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                <Skull className="h-2.5 w-2.5" aria-hidden="true" />
                Elendi
              </span>
            ) : null}
            {isSpectator ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-slate-600/40 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                İzleyici
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <span className="truncate text-[11px] font-medium text-slate-300">{subtitle}</span>
          ) : null}
        </div>
      </div>

      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </div>
  );
}

export interface PlayerListItem {
  id: string;
  nickname: string;
  avatar?: PlayerAvatarId;
  color?: PlayerColorId;
  isHost?: boolean;
  isConnected?: boolean;
  isEliminated?: boolean;
  isSpectator?: boolean;
  isBot?: boolean;
  subtitle?: string;
  trailing?: ReactNode;
  highlightClass?: string;
}

interface PlayerListProps {
  items: readonly PlayerListItem[];
  currentPlayerId?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function PlayerList({
  items,
  currentPlayerId,
  size = 'sm',
  className = '',
}: PlayerListProps) {
  return (
    <ul className={`flex flex-col gap-2 ${className}`}>
      {items.map((item) => (
        <li
          key={item.id}
          className={`rounded-xl border px-3 py-2.5 ${
            item.highlightClass ?? 'border-white/10 bg-[#0d0a1f]/80'
          }`}
        >
          <PlayerBadge
            playerId={item.id}
            nickname={item.nickname}
            avatar={item.avatar}
            color={item.color}
            size={size}
            isHost={item.isHost}
            isSelf={currentPlayerId !== undefined && item.id === currentPlayerId}
            isConnected={item.isConnected}
            isEliminated={item.isEliminated}
            isSpectator={item.isSpectator}
            isBot={item.isBot}
            subtitle={item.subtitle}
            trailing={item.trailing}
          />
        </li>
      ))}
    </ul>
  );
}
