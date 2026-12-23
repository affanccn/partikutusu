'use client';

import type { SortGamePrivateState, SortGamePublicState } from '@parti/shared';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  GripVertical,
  Lock,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface SortGameViewProps {
  publicState: SortGamePublicState;
  privateState: SortGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function SortGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: SortGameViewProps) {
  const [orderedIds, setOrderedIds] = useState<string[]>(() => publicState.items.map((i) => i.id));
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [selectedSwapIdx, setSelectedSwapIdx] = useState<number | null>(null);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);
  const itemsRef = useRef(publicState.items);
  itemsRef.current = publicState.items;

  const roundItemKey = `${publicState.roundIndex}:${publicState.items.map((i) => i.id).join(',')}`;
  const myOrderKey =
    privateState?.myOrder && privateState.myOrder.length === publicState.items.length
      ? privateState.myOrder.join(',')
      : '';

  useEffect(() => {
    setOrderedIds(itemsRef.current.map((i) => i.id));
    setSelectedSwapIdx(null);
  }, [roundItemKey]);

  useEffect(() => {
    if (myOrderKey) {
      setOrderedIds(myOrderKey.split(','));
    }
  }, [myOrderKey]);

  const itemsById = useMemo(
    () => new Map(publicState.items.map((i) => [i.id, i])),
    [publicState.items],
  );

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Sırala Bitti!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= orderedIds.length || fromIdx === toIdx) {
      return;
    }
    setOrderedIds((prev) => {
      const next = [...prev];
      const [picked] = next.splice(fromIdx, 1);
      if (!picked) return prev;
      next.splice(toIdx, 0, picked);
      return next;
    });
  };

  const handleTapSwap = (idx: number) => {
    if (selectedSwapIdx === null) {
      setSelectedSwapIdx(idx);
      return;
    }
    if (selectedSwapIdx === idx) {
      setSelectedSwapIdx(null);
      return;
    }
    setOrderedIds((prev) => {
      const next = [...prev];
      const temp = next[selectedSwapIdx];
      const target = next[idx];
      if (!temp || !target) return prev;
      next[selectedSwapIdx] = target;
      next[idx] = temp;
      return next;
    });
    setSelectedSwapIdx(null);
  };

  return (
    <div className="flex flex-col gap-4 pb-8">
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-500/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-300">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200">
            {publicState.phase === 'SORTING' ? 'Sırala & Kilitle' : 'Doğru Sıra'}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4 shadow-xl">
        <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
          Sıralama Ölçütü
        </span>
        <p className="mt-0.5 text-lg font-extrabold text-white">{publicState.criteria}</p>
        {publicState.phase === 'SORTING' ? (
          <p className="mt-1 text-xs text-indigo-200/75">
            Yukarıdan aşağıya doğru sırala ({publicState.lockedCount}/{publicState.totalActiveCount}{' '}
            kişi kilitledi)
          </p>
        ) : null}
      </section>

      {publicState.phase === 'SORTING' ? (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1 text-[11px] font-bold uppercase tracking-wider text-cyan-300/80">
            <span>↑ 1. En Küçük / En Eski / En Az</span>
            <span>En Son 5. ↓</span>
          </div>
          <p className="px-1 text-[11px] font-medium text-indigo-200/75">
            Öğelere dokunarak yer değiştir veya okları kullan.
          </p>

          {orderedIds.map((id, idx) => {
            const item = itemsById.get(id);
            if (!item) return null;
            const isSwapSelected = selectedSwapIdx === idx;
            return (
              <div
                key={id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDragEnd={() => setDragIndex(null)}
                onDrop={() => {
                  if (dragIndex !== null) {
                    moveItem(dragIndex, idx);
                    setDragIndex(null);
                    setSelectedSwapIdx(null);
                  }
                }}
                className={`flex min-h-[56px] items-center justify-between gap-2 rounded-2xl border px-3 py-2 shadow transition-all ${
                  dragIndex === idx
                    ? 'scale-[0.99] border-cyan-400 bg-cyan-500/15 opacity-80'
                    : isSwapSelected
                      ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/50'
                      : 'border-indigo-400/25 bg-[#081E52]/95'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleTapSwap(idx)}
                  aria-pressed={isSwapSelected}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <GripVertical className="h-4 w-4 shrink-0 text-indigo-300/60" />
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 font-mono text-xs font-extrabold text-cyan-200">
                    {idx + 1}
                  </span>
                  <span className="truncate text-sm font-bold text-white">{item.label}</span>
                </button>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0 || isActionPending}
                    onClick={() => {
                      setSelectedSwapIdx(null);
                      moveItem(idx, idx - 1);
                    }}
                    aria-label="Yukarı taşı"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/25 bg-[#05143B] text-indigo-200 transition hover:border-cyan-400 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedIds.length - 1 || isActionPending}
                    onClick={() => {
                      setSelectedSwapIdx(null);
                      moveItem(idx, idx + 1);
                    }}
                    aria-label="Aşağı taşı"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/25 bg-[#05143B] text-indigo-200 transition hover:border-cyan-400 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onAction({ type: 'LOCK_ORDER', orderedIds })}
            className="mt-1 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 py-3 text-base font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
          >
            <Lock className="h-4 w-4" />
            {privateState?.hasLocked ? 'Sıralamayı Güncelle' : 'Sıralamayı Kilitle'}
          </button>

          {privateState?.hasLocked ? (
            <p className="inline-flex items-center justify-center gap-1 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Sıralaman kilitlendi! Diğerleri bekleniyor...
            </p>
          ) : null}
        </section>
      ) : null}

      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="flex flex-col gap-2">
            {publicState.reveal.correctItems.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-400 text-xs font-black text-slate-950">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-bold text-white">{item.label}</span>
                </div>
                <span className="font-mono text-xs font-extrabold text-emerald-200">
                  {item.displayValue}
                </span>
              </div>
            ))}
          </div>

          <ul className="flex flex-col gap-2 border-t border-white/10 pt-3">
            {publicState.reveal.playerResults.map((res) => (
              <li
                key={res.playerId}
                className="flex items-center justify-between rounded-xl bg-[#05143B]/80 px-3 py-2 text-xs"
              >
                <div className="flex flex-col">
                  <span className="font-bold text-white">{res.nickname}</span>
                  <span className="text-indigo-200/70">
                    Yer: +{res.exactMatches} • Yan yana: +{res.adjacentPairs}
                    {res.perfectBonus > 0 ? ` • Kusursuz: +${res.perfectBonus}` : ''}
                  </span>
                </div>
                <span className="rounded-md bg-cyan-500/20 px-2.5 py-1 font-extrabold text-cyan-200">
                  +{res.pointsAwarded}
                </span>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 font-extrabold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Final Skorları Gör'
                : 'Sonraki Tur'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
