'use client';

import {
  CLIENT_EVENTS,
  DEFAULT_PLAYER_AVATAR,
  ROOM_REACTION_EMOJIS,
  SERVER_EVENTS,
  getPlayerColorDefinition,
  type PlayerAvatarId,
  type PlayerColorId,
  type PublicPlayer,
  type RoomReactionEmoji,
  type RoomReactionPayload,
} from '@parti/shared';
import { Eye, EyeOff, Smile } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadHideReactions, saveHideReactions } from '../lib/appearanceStorage';
import { isFeedbackEnabled, triggerActionFeedback } from '../lib/feedback';
import { getSocket } from '../lib/socket';

interface FloatingReaction {
  key: string;
  avatar: PlayerAvatarId;
  colorBg: string;
  colorText: string;
  emoji: RoomReactionEmoji;
  leftPercent: number;
}

const MAX_CONCURRENT_BUBBLES = 10;

interface RoomReactionsLayerProps {
  players: readonly PublicPlayer[];
}

/**
 * İzole oda içi emoji tepki bileşeni.
 * Socket dinleyicisi ve baloncuk durumu burada tutulur; gelen tepkiler oyun ağacını yeniden çizmez.
 */
export function RoomReactionsLayer({ players }: RoomReactionsLayerProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [hideReactions, setHideReactions] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [bubbles, setBubbles] = useState<FloatingReaction[]>([]);

  const playersRef = useRef(players);
  playersRef.current = players;
  const hideRef = useRef(hideReactions);
  hideRef.current = hideReactions;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const seqRef = useRef(0);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    setHideReactions(loadHideReactions());
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener?.('change', onChange);
      return () => mq.removeEventListener?.('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) {
      return;
    }

    const onReaction = (payload: RoomReactionPayload) => {
      if (hideRef.current) {
        return;
      }

      const sender = playersRef.current.find((p) => p.id === payload.playerId);
      const colorDef = getPlayerColorDefinition((sender?.color ?? 'amber') as PlayerColorId);
      const avatar = (sender?.avatar ?? DEFAULT_PLAYER_AVATAR) as PlayerAvatarId;

      seqRef.current += 1;
      const key = `${payload.ts}-${seqRef.current}`;
      const leftPercent = 12 + ((seqRef.current * 19) % 76);

      setBubbles((prev) => {
        if (prev.length >= MAX_CONCURRENT_BUBBLES) {
          return prev;
        }
        return [
          ...prev,
          {
            key,
            avatar,
            colorBg: colorDef.bgHex,
            colorText: colorDef.textHex,
            emoji: payload.emoji,
            leftPercent,
          },
        ];
      });

      const lifetimeMs = reducedRef.current ? 1_500 : 2_200;
      const timer = setTimeout(() => {
        timersRef.current.delete(timer);
        setBubbles((prev) => prev.filter((item) => item.key !== key));
      }, lifetimeMs);
      timersRef.current.add(timer);
    };

    socket.on(SERVER_EVENTS.ROOM_REACTION, onReaction);
    return () => {
      socket.off(SERVER_EVENTS.ROOM_REACTION, onReaction);
      for (const timer of timersRef.current) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
    };
  }, []);

  const handleSendReaction = useCallback((emoji: RoomReactionEmoji) => {
    const socket = getSocket();
    if (socket?.connected) {
      socket.emit(CLIENT_EVENTS.ROOM_REACTION_SEND, { emoji });
      if (isFeedbackEnabled()) {
        triggerActionFeedback('tap');
      }
    }
    setPickerOpen(false);
  }, []);

  const handleToggleHide = useCallback(() => {
    setHideReactions((prev) => {
      const next = !prev;
      saveHideReactions(next);
      if (next) {
        setBubbles([]);
      }
      return next;
    });
  }, []);

  return (
    <>
      <div className="relative flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          aria-label="Emoji tepkisi gönder"
          title="Emoji tepkisi gönder"
          className={`inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl border px-2.5 text-sm font-bold transition ${
            pickerOpen
              ? 'border-[#FF9500]/75 bg-[#FF9500]/20 text-white'
              : 'border-white/15 bg-[#05143B] text-white hover:bg-[#0B2A6F]'
          }`}
        >
          <Smile className="h-4 w-4 text-[#FF9500]" aria-hidden="true" />
          <span className="hidden text-xs sm:inline">Tepki</span>
        </button>

        <button
          type="button"
          onClick={handleToggleHide}
          aria-pressed={hideReactions}
          aria-label={hideReactions ? 'Tepkileri göster' : 'Tepkileri gizle'}
          title={hideReactions ? 'Tepkileri göster' : 'Tepkileri gizle'}
          className={`inline-flex h-11 min-w-11 items-center justify-center rounded-xl border px-2.5 text-xs font-bold transition ${
            hideReactions
              ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
              : 'border-white/15 bg-[#05143B] text-[#C2D4F4] hover:bg-[#0B2A6F]'
          }`}
        >
          {hideReactions ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {pickerOpen ? (
          <div
            role="toolbar"
            aria-label="Tepki emojileri"
            className="absolute right-0 top-12 z-30 grid w-max max-w-[calc(100vw-2rem)] grid-cols-4 items-center gap-1 rounded-2xl border border-white/20 bg-[#071B4C]/95 p-1.5 shadow-2xl shadow-black/70 backdrop-blur-md sm:flex"
          >
            {ROOM_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`Tepki gönder: ${emoji}`}
                onClick={() => handleSendReaction(emoji)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-xl transition hover:scale-110 hover:bg-white/10 active:scale-95"
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Süzülen Baloncuk / Hareketsiz Etiket Katmanı (pointer-events-none, aria-hidden) */}
      {!hideReactions && bubbles.length > 0 ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-[42vh] overflow-hidden"
        >
          {reducedMotion ? (
            <div className="absolute bottom-4 right-4 flex flex-wrap justify-end gap-2">
              {bubbles.map((b) => (
                <div
                  key={b.key}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#14102b]/95 px-2.5 py-1 shadow-lg"
                >
                  <span
                    style={{ backgroundColor: b.colorBg, color: b.colorText }}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-xs"
                  >
                    {b.avatar}
                  </span>
                  <span className="text-lg leading-none">{b.emoji}</span>
                </div>
              ))}
            </div>
          ) : (
            bubbles.map((b) => (
              <div
                key={b.key}
                style={{ left: `${b.leftPercent}%` }}
                className="party-reaction-bubble absolute bottom-2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#14102b]/90 px-2.5 py-1 shadow-xl"
              >
                <span
                  style={{ backgroundColor: b.colorBg, color: b.colorText }}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-xs"
                >
                  {b.avatar}
                </span>
                <span className="text-xl leading-none">{b.emoji}</span>
              </div>
            ))
          )}
        </div>
      ) : null}
    </>
  );
}
