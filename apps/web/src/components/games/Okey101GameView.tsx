'use client';

import {
  isRealOkeyTile,
  validateOkeyMeld,
  validateOkeyPair,
  type Okey101PrivateState,
  type Okey101PublicState,
  type OkeySpec,
  type OkeyTile,
  type OkeyTileColor,
} from '@parti/shared';
import {
  ArrowDownUp,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Layers,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, useServerCountdown } from './partyGameUi';

interface Okey101GameViewProps {
  publicState: Okey101PublicState;
  privateState: Okey101PrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const TILE_COLOR_META: Record<
  OkeyTileColor,
  { textClass: string; symbol: string; label: string; sortOrder: number }
> = {
  red: { textClass: 'text-rose-600', symbol: '●', label: 'Kırmızı', sortOrder: 0 },
  blue: { textClass: 'text-sky-600', symbol: '■', label: 'Mavi', sortOrder: 1 },
  black: { textClass: 'text-slate-900', symbol: '▲', label: 'Siyah', sortOrder: 2 },
  yellow: { textClass: 'text-amber-600', symbol: '◆', label: 'Sarı', sortOrder: 3 },
};

const RACK_SLOT_COUNT = 26; // 2 sıra × 13 yuva (boşluk bırakarak el dizmek için)

function OkeyTileChip({
  tile,
  okeySpec,
  size = 'md',
  selected = false,
  highlighted = false,
}: {
  tile: OkeyTile;
  okeySpec: OkeySpec;
  size?: 'xs' | 'sm' | 'md';
  selected?: boolean;
  highlighted?: boolean;
}) {
  const isOkey = isRealOkeyTile(tile, okeySpec);
  const meta = tile.color ? TILE_COLOR_META[tile.color] : null;
  const dims =
    size === 'xs'
      ? 'h-9 w-7 text-[11px] rounded-md'
      : size === 'sm'
        ? 'h-12 w-9 text-sm rounded-lg'
        : 'h-14 w-10 sm:h-16 sm:w-11 text-base rounded-xl';

  return (
    <span
      className={`relative inline-flex flex-col items-center justify-between border-2 bg-[#faf6ee] px-0.5 py-1 font-black shadow-md transition ${dims} ${
        selected
          ? '-translate-y-1.5 border-amber-400 ring-2 ring-amber-300'
          : highlighted
            ? 'border-emerald-400 ring-2 ring-emerald-400/50'
            : isOkey
              ? 'border-amber-400'
              : 'border-amber-200/80'
      }`}
    >
      {tile.isFakeOkey ? (
        <>
          <span className="text-[10px] font-black text-violet-700">S</span>
          <span className="text-sm leading-none text-violet-700" aria-hidden="true">
            ★
          </span>
        </>
      ) : (
        <>
          <span className={`leading-none ${meta?.textClass ?? 'text-slate-900'}`}>
            {tile.number}
          </span>
          <span
            aria-hidden="true"
            className={`text-[10px] leading-none ${meta?.textClass ?? 'text-slate-900'}`}
          >
            {meta?.symbol ?? '●'}
          </span>
        </>
      )}
      {isOkey ? (
        <span
          title="Okey (Joker)"
          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[9px] text-slate-950 shadow"
        >
          ♛
        </span>
      ) : null}
    </span>
  );
}

export function Okey101GameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onReturnToLobby,
}: Okey101GameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  // 2 sıralı 26 yuvalı yerel ıstaka düzeni (null = boş yuva, string = tileId)
  const [rackSlots, setRackSlots] = useState<Array<string | null>>(() =>
    Array.from({ length: RACK_SLOT_COUNT }, () => null),
  );
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [builderMode, setBuilderMode] = useState<'none' | 'series' | 'pairs' | 'addMeld'>('none');
  const [stagedMelds, setStagedMelds] = useState<string[][]>([]);
  const [currentDraftIds, setCurrentDraftIds] = useState<string[]>([]);

  useEffect(() => {
    setBuilderMode('none');
    setStagedMelds([]);
    setCurrentDraftIds([]);
  }, [
    publicState.openedMelds.length,
    privateState?.hasOpened,
    publicState.handIndex,
    publicState.currentTurnPlayerId,
  ]);

  const handMap = useMemo(() => {
    const map = new Map<string, OkeyTile>();
    for (const t of privateState?.hand ?? []) {
      map.set(t.id, t);
    }
    return map;
  }, [privateState?.hand]);

  // Sunucudan gelen el değiştiğinde yerel ıstaka yuvalarını koruyarak senkronize et
  useEffect(() => {
    const hand = privateState?.hand ?? [];
    const present = new Set(hand.map((t) => t.id));

    setRackSlots((prev) => {
      const next = prev.map((id) => (id && present.has(id) ? id : null));
      const placed = new Set(next.filter((id): id is string => id !== null));
      for (const tile of hand) {
        if (placed.has(tile.id)) continue;
        const emptyIdx = next.findIndex((slot) => slot === null);
        if (emptyIdx >= 0) {
          next[emptyIdx] = tile.id;
          placed.add(tile.id);
        }
      }
      return next;
    });

    setCurrentDraftIds((prev) => prev.filter((id) => present.has(id)));
    setStagedMelds((prev) =>
      prev.map((m) => m.filter((id) => present.has(id))).filter((m) => m.length >= 2),
    );
  }, [privateState?.hand]);

  const sortByColor = () => {
    const sorted = [...(privateState?.hand ?? [])].sort((a, b) => {
      if (a.isFakeOkey !== b.isFakeOkey) return a.isFakeOkey ? 1 : -1;
      const ca = a.color ? TILE_COLOR_META[a.color].sortOrder : 9;
      const cb = b.color ? TILE_COLOR_META[b.color].sortOrder : 9;
      if (ca !== cb) return ca - cb;
      return (a.number ?? 99) - (b.number ?? 99);
    });
    const next: Array<string | null> = Array.from({ length: RACK_SLOT_COUNT }, () => null);
    sorted.forEach((t, i) => {
      if (i < RACK_SLOT_COUNT) next[i] = t.id;
    });
    setRackSlots(next);
    setSelectedSlotIdx(null);
  };

  const sortByNumber = () => {
    const sorted = [...(privateState?.hand ?? [])].sort((a, b) => {
      if (a.isFakeOkey !== b.isFakeOkey) return a.isFakeOkey ? 1 : -1;
      const na = a.number ?? 99;
      const nb = b.number ?? 99;
      if (na !== nb) return na - nb;
      const ca = a.color ? TILE_COLOR_META[a.color].sortOrder : 9;
      const cb = b.color ? TILE_COLOR_META[b.color].sortOrder : 9;
      return ca - cb;
    });
    const next: Array<string | null> = Array.from({ length: RACK_SLOT_COUNT }, () => null);
    sorted.forEach((t, i) => {
      if (i < RACK_SLOT_COUNT) next[i] = t.id;
    });
    setRackSlots(next);
    setSelectedSlotIdx(null);
  };

  if (publicState.phase === 'GAME_OVER') {
    const sorted = [...publicState.players].sort((a, b) => a.totalPenalty - b.totalPenalty);
    return (
      <div className="flex flex-col gap-4 pb-8">
        <section className="flex flex-col items-center gap-3 rounded-3xl border border-amber-400/40 bg-gradient-to-b from-amber-500/20 via-[#0B2A6F] to-[#05143B] p-6 text-center shadow-2xl">
          <Trophy className="h-10 w-10 text-amber-300" aria-hidden="true" />
          <h2 className="font-display text-2xl font-black text-white">101 Okey Tamamlandı!</h2>
          <p className="text-xs text-slate-300">En az ceza puanına sahip oyuncu kazanır.</p>

          <ul className="mt-2 flex w-full flex-col gap-2 text-left">
            {sorted.map((p, idx) => (
              <li
                key={p.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${
                  publicState.winnerIds.includes(p.id)
                    ? 'border-amber-300/60 bg-amber-400/15'
                    : 'border-white/10 bg-[#05143B]/85'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="font-mono text-xs font-black text-amber-200">#{idx + 1}</span>
                  <PlayerBadge
                    playerId={p.id}
                    nickname={p.nickname}
                    isSelf={p.id === currentPlayerId}
                    size="sm"
                    className="min-w-0 flex-1"
                  />
                </div>
                <span className="font-mono text-base font-black text-rose-200">
                  {p.totalPenalty} ceza
                </span>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onReturnToLobby()}
              className="mt-3 inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-orange-400 px-6 text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              Lobiye Dön
            </button>
          ) : null}
        </section>
      </div>
    );
  }

  const isMyTurn = Boolean(privateState?.isMyTurn) && publicState.phase === 'PLAYING';
  const myTurnStage = privateState?.turnStage ?? publicState.turnStage;
  const selectedTileId = selectedSlotIdx !== null ? (rackSlots[selectedSlotIdx] ?? null) : null;
  const allStagedTileIds = new Set([...stagedMelds.flat(), ...currentDraftIds]);

  // Taslak per toplamı
  const stagedSeriesPoints = stagedMelds.reduce((sum, ids) => {
    const tiles = ids.map((id) => handMap.get(id)).filter((t): t is OkeyTile => Boolean(t));
    const v = validateOkeyMeld(tiles, publicState.okeySpec);
    return sum + (v?.points ?? 0);
  }, 0);

  const currentDraftTiles = currentDraftIds
    .map((id) => handMap.get(id))
    .filter((t): t is OkeyTile => Boolean(t));
  const isAddingPair = builderMode === 'addMeld' && privateState?.openedMode === 'pairs';
  const currentDraftValidMeld =
    builderMode === 'pairs' || isAddingPair
      ? null
      : validateOkeyMeld(currentDraftTiles, publicState.okeySpec);
  const currentDraftValidPair =
    (builderMode === 'pairs' || isAddingPair) && currentDraftTiles.length === 2
      ? validateOkeyPair([currentDraftTiles[0]!, currentDraftTiles[1]!], publicState.okeySpec)
      : null;

  const handleRackSlotClick = (slotIdx: number) => {
    onClearError?.();
    const tileId = rackSlots[slotIdx] ?? null;

    // Per/Çift oluşturma modundaysa taş seç/kaldır
    if (builderMode !== 'none') {
      if (!tileId) return;
      if (stagedMelds.some((m) => m.includes(tileId))) return;
      setCurrentDraftIds((prev) =>
        prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId],
      );
      return;
    }

    // Normal mod: taş seç -> yuvaya taşı / yer değiştir
    if (selectedSlotIdx === null) {
      if (tileId) {
        setSelectedSlotIdx(slotIdx);
      }
      return;
    }
    if (selectedSlotIdx === slotIdx) {
      setSelectedSlotIdx(null);
      return;
    }
    setRackSlots((prev) => {
      const next = [...prev];
      const temp = next[selectedSlotIdx] ?? null;
      next[selectedSlotIdx] = next[slotIdx] ?? null;
      next[slotIdx] = temp;
      return next;
    });
    setSelectedSlotIdx(null);
  };

  const handleCommitDraftToStaged = () => {
    if (builderMode === 'pairs') {
      if (currentDraftValidPair?.valid && currentDraftIds.length === 2) {
        setStagedMelds((prev) => [...prev, [...currentDraftIds]]);
        setCurrentDraftIds([]);
      }
      return;
    }
    if (currentDraftValidMeld) {
      setStagedMelds((prev) => [...prev, [...currentDraftIds]]);
      setCurrentDraftIds([]);
    }
  };

  const handleSubmitBuilder = async () => {
    const meldsToSubmit =
      currentDraftValidMeld || (builderMode === 'pairs' && currentDraftValidPair?.valid)
        ? [...stagedMelds, currentDraftIds]
        : stagedMelds;

    if (builderMode === 'series') {
      await onAction({ type: 'OPEN_SERIES', melds: meldsToSubmit });
    } else if (builderMode === 'pairs') {
      await onAction({
        type: 'OPEN_PAIRS',
        pairs: meldsToSubmit.filter((p) => p.length === 2),
      });
    } else if (builderMode === 'addMeld' && meldsToSubmit[0]) {
      await onAction({ type: 'ADD_MELD', tileIds: meldsToSubmit[0] });
    }
  };

  const okeyColorMeta = TILE_COLOR_META[publicState.okeySpec.color];

  return (
    <div className="flex flex-col gap-3.5 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#081E52]/95 p-3 shadow-lg">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 font-extrabold text-amber-200">
            El {publicState.handIndex + 1}/{publicState.totalHands}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white">
            Sıra: {publicState.currentTurnNickname} (
            {publicState.turnStage === 'DRAW' ? 'Taş Çek' : 'Taş At'})
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 font-extrabold text-amber-200">
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            Okey: {okeyColorMeta.label} {publicState.okeySpec.number} ({okeyColorMeta.symbol})
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Oyuncular & Ceza Skorları */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {publicState.players.map((p) => {
          const isTurn =
            p.id === publicState.currentTurnPlayerId && publicState.phase === 'PLAYING';
          return (
            <div
              key={p.id}
              className={`flex flex-col gap-1 rounded-xl border p-2.5 text-xs ${
                isTurn ? 'border-amber-300 bg-amber-400/15' : 'border-white/10 bg-[#0e0b22]/90'
              }`}
            >
              <PlayerBadge
                playerId={p.id}
                nickname={p.nickname}
                isSelf={p.id === currentPlayerId}
                isConnected={p.isConnected}
                size="xs"
                trailing={
                  <span className="font-mono text-[11px] font-black text-rose-200">
                    {p.totalPenalty}c
                  </span>
                }
              />
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>{p.tileCount} taş</span>
                <span className={p.hasOpened ? 'font-bold text-emerald-300' : 'text-slate-400'}>
                  {p.hasOpened ? 'Açtı' : 'Kapalı'}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* El Sonu Ceza Özeti */}
      {publicState.phase === 'HAND_RESULT' && publicState.handResult ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-400/40 bg-[#141030]/95 p-5 shadow-xl">
          <h2 className="text-center font-display text-xl font-black text-amber-300">
            {publicState.handResult.handIndex + 1}. El Sonucu
          </h2>
          <p className="text-center text-xs font-semibold text-slate-200">
            {publicState.handResult.reason}
          </p>

          <ul className="flex flex-col gap-2">
            {publicState.handResult.rows.map((row) => (
              <li
                key={row.playerId}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05143B]/90 px-3.5 py-2.5 text-xs"
              >
                <PlayerBadge
                  playerId={row.playerId}
                  nickname={row.nickname}
                  isSelf={row.playerId === currentPlayerId}
                  size="xs"
                  subtitle={
                    row.isFinisher
                      ? 'Eli bitirdi!'
                      : row.hasOpened
                        ? 'Elini açtı'
                        : 'El açmadı (202)'
                  }
                />
                <div className="text-right font-mono">
                  <span
                    className={`font-black ${row.handPenalty === 0 ? 'text-emerald-300' : 'text-rose-300'}`}
                  >
                    +{row.handPenalty} ceza
                  </span>
                  <div className="text-[11px] text-slate-400">Toplam: {row.totalPenalty}</div>
                </div>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_HAND' })}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              Sonraki Ele Geç
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </section>
      ) : (
        <>
          {/* Yeşil Masa: Gösterge, Deste, Yerdeki Taş & Açılan Perler */}
          <section className="flex flex-col gap-3 rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950 via-[#0d2722] to-[#0b1c1f] p-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-around gap-3">
              {/* Gösterge */}
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/80">
                  Gösterge
                </span>
                <OkeyTileChip
                  tile={publicState.indicatorTile}
                  okeySpec={publicState.okeySpec}
                  size="sm"
                />
              </div>

              {/* Deste (Çekme Butonu) */}
              <button
                type="button"
                disabled={!isMyTurn || myTurnStage !== 'DRAW' || isActionPending}
                onClick={() => void onAction({ type: 'DRAW_DECK' })}
                className={`flex min-h-14 min-w-[104px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                  isMyTurn && myTurnStage === 'DRAW'
                    ? 'cursor-pointer border-amber-300 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30 active:scale-95'
                    : 'cursor-not-allowed border-white/15 bg-black/30 text-slate-300 opacity-75'
                }`}
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                <span>Desteden Çek</span>
                <span className="font-mono text-[10px] text-amber-200">
                  {publicState.deckRemaining} taş
                </span>
              </button>

              {/* Yerdeki Son Atılan Taş */}
              <button
                type="button"
                disabled={
                  !isMyTurn || myTurnStage !== 'DRAW' || !publicState.topDiscard || isActionPending
                }
                onClick={() => void onAction({ type: 'DRAW_DISCARD' })}
                className={`flex min-h-14 min-w-[104px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                  isMyTurn && myTurnStage === 'DRAW' && publicState.topDiscard
                    ? 'cursor-pointer border-sky-300 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30 active:scale-95'
                    : 'cursor-not-allowed border-white/15 bg-black/30 text-slate-300 opacity-75'
                }`}
              >
                {publicState.topDiscard ? (
                  <>
                    <OkeyTileChip
                      tile={publicState.topDiscard}
                      okeySpec={publicState.okeySpec}
                      size="xs"
                    />
                    <span className="text-[10px]">Yerden Al</span>
                  </>
                ) : (
                  <span className="text-[11px] text-slate-400">Yer Boş</span>
                )}
              </button>
            </div>

            {/* Açılmış Perler Masası (El açtıysan taş seçip tıkla -> İşle!) */}
            <div className="rounded-2xl border border-white/10 bg-black/25 p-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-emerald-200/85">
                <span>Açılmış Perler ({publicState.openedMelds.length})</span>
                {isMyTurn &&
                myTurnStage === 'DISCARD' &&
                privateState?.hasOpened &&
                privateState.openedMode !== 'pairs' &&
                selectedTileId ? (
                  <span className="text-amber-300">İşlemek için bir pere dokun!</span>
                ) : null}
              </div>

              {publicState.openedMelds.length === 0 ? (
                <p className="py-2 text-center text-xs text-slate-400">
                  Henüz masaya per açılmadı.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {publicState.openedMelds.map((meld) => {
                    const canLayOffHere =
                      isMyTurn &&
                      myTurnStage === 'DISCARD' &&
                      Boolean(privateState?.hasOpened) &&
                      Boolean(selectedTileId) &&
                      meld.kind !== 'pair' &&
                      builderMode === 'none';

                    return (
                      <button
                        key={meld.id}
                        type="button"
                        disabled={!canLayOffHere || isActionPending}
                        onClick={() => {
                          if (!selectedTileId) return;
                          void onAction({
                            type: 'LAY_OFF',
                            tileId: selectedTileId,
                            targetMeldId: meld.id,
                          });
                          setSelectedSlotIdx(null);
                        }}
                        className={`flex items-center gap-1 rounded-xl border p-1.5 transition ${
                          canLayOffHere
                            ? 'cursor-pointer border-amber-300 bg-amber-400/15 hover:bg-amber-400/25'
                            : 'cursor-default border-white/10 bg-black/30'
                        }`}
                      >
                        {meld.tiles.map((t) => (
                          <OkeyTileChip
                            key={t.id}
                            tile={t}
                            okeySpec={publicState.okeySpec}
                            size="xs"
                          />
                        ))}
                        <span className="ml-1 font-mono text-[10px] font-bold text-emerald-200">
                          {meld.points}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {actionError ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-center text-xs font-bold text-rose-200"
            >
              {actionError}
            </p>
          ) : null}

          {/* El Aç / Per Ekle Taslak Paneli */}
          {builderMode !== 'none' ? (
            <section className="flex flex-col gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-amber-200">
                  {builderMode === 'series'
                    ? `El Aç (101+) • Hazır Toplam: ${stagedSeriesPoints + (currentDraftValidMeld?.points ?? 0)} / 101`
                    : builderMode === 'pairs'
                      ? `5 Çift Aç • Hazır Çift: ${stagedMelds.length + (currentDraftValidPair?.valid ? 1 : 0)} / 5`
                      : `Yeni Per Ekle • Puan: ${currentDraftValidMeld?.points ?? 0}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBuilderMode('none');
                    setStagedMelds([]);
                    setCurrentDraftIds([]);
                  }}
                  className="min-h-11 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200"
                >
                  İptal
                </button>
              </div>

              <p className="text-[11px] text-slate-300">
                Aşağıdaki ıstakadan taşlara dokunarak bir per seç, &ldquo;Peri Ekle&rdquo; ile
                listeye al, sonra &ldquo;Masaya Aç&rdquo;a bas.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {builderMode !== 'addMeld' ? (
                  <button
                    type="button"
                    disabled={
                      builderMode === 'pairs'
                        ? !currentDraftValidPair?.valid
                        : !currentDraftValidMeld
                    }
                    onClick={handleCommitDraftToStaged}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3.5 text-xs font-extrabold text-emerald-100 disabled:opacity-45"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {builderMode === 'pairs' ? 'Çifti Ekle' : 'Peri Ekle'}
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={
                    isActionPending ||
                    (builderMode === 'series' &&
                      stagedSeriesPoints + (currentDraftValidMeld?.points ?? 0) < 101) ||
                    (builderMode === 'pairs' &&
                      stagedMelds.length + (currentDraftValidPair?.valid ? 1 : 0) < 5) ||
                    (builderMode === 'addMeld' &&
                      !(isAddingPair ? currentDraftValidPair?.valid : currentDraftValidMeld))
                  }
                  onClick={() => void handleSubmitBuilder()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-black text-slate-950 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Masaya Aç
                </button>

                {stagedMelds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStagedMelds([]);
                      setCurrentDraftIds([]);
                    }}
                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Temizle
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* 2 Sıralı Istaka + Kontroller */}
          <section className="flex flex-col gap-3 rounded-2xl border border-amber-700/50 bg-gradient-to-b from-[#3c2414] to-[#26150b] p-3 shadow-xl sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={sortByColor}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-amber-300/35 bg-black/35 px-3 text-xs font-extrabold text-amber-100 hover:bg-black/50"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Renge Göre Diz
                </button>
                <button
                  type="button"
                  onClick={sortByNumber}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-amber-300/35 bg-black/35 px-3 text-xs font-extrabold text-amber-100 hover:bg-black/50"
                >
                  <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Sayıya Göre Diz
                </button>
              </div>

              {isMyTurn && myTurnStage === 'DISCARD' && builderMode === 'none' ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {!privateState?.hasOpened ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSlotIdx(null);
                          setBuilderMode('series');
                        }}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-amber-400 px-3 text-xs font-black text-slate-950"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        El Aç (101+)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSlotIdx(null);
                          setBuilderMode('pairs');
                        }}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-sky-300/50 bg-sky-500/20 px-3 text-xs font-extrabold text-sky-100"
                      >
                        5 Çift Aç
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSlotIdx(null);
                        setBuilderMode('addMeld');
                      }}
                      className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-emerald-400 px-3 text-xs font-black text-slate-950"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {privateState?.openedMode === 'pairs' ? 'Çift Ekle' : 'Per Ekle'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!selectedTileId || isActionPending}
                    onClick={() => {
                      if (!selectedTileId) return;
                      void onAction({ type: 'DISCARD', tileId: selectedTileId });
                      setSelectedSlotIdx(null);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 text-xs font-black text-white disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    Seçili Taşı At
                  </button>
                </div>
              ) : null}
            </div>

            {/* 2 Sıra × 13 Yuvalı Istaka (taş seç -> yuvaya dokunarak taşı) */}
            <div className="text-center text-[10px] font-bold text-amber-200/75 sm:hidden">
              ← Istakayı sağa / sola kaydır →
            </div>
            <div className="flex touch-pan-x flex-col gap-2 overflow-x-auto pb-1">
              {[0, 1].map((row) => (
                <div
                  key={row}
                  className="grid min-w-[540px] grid-cols-[repeat(13,minmax(0,1fr))] gap-1 rounded-xl border border-amber-900/70 bg-black/30 p-1.5"
                >
                  {Array.from({ length: 13 }).map((_, col) => {
                    const slotIdx = row * 13 + col;
                    const tileId = rackSlots[slotIdx];
                    const tile = tileId ? handMap.get(tileId) : undefined;
                    const isSelected =
                      builderMode === 'none'
                        ? selectedSlotIdx === slotIdx
                        : Boolean(tileId && allStagedTileIds.has(tileId));
                    const isNewlyDrawn =
                      Boolean(tileId) && privateState?.lastDrawnTileId === tileId;

                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => handleRackSlotClick(slotIdx)}
                        aria-label={
                          tile
                            ? tile.isFakeOkey
                              ? 'Sahte Okey taşı'
                              : `${TILE_COLOR_META[tile.color!].label} ${tile.number}`
                            : `Boş ıstaka yuvası ${slotIdx + 1}`
                        }
                        className={`flex min-h-[60px] items-center justify-center rounded-lg transition focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                          tile
                            ? 'bg-transparent'
                            : selectedSlotIdx !== null
                              ? 'border border-dashed border-amber-300/60 bg-amber-400/10'
                              : 'border border-dashed border-white/10 bg-black/15'
                        }`}
                      >
                        {tile ? (
                          <OkeyTileChip
                            tile={tile}
                            okeySpec={publicState.okeySpec}
                            size="md"
                            selected={isSelected}
                            highlighted={isNewlyDrawn && !isSelected}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <p className="text-[11px] font-medium text-amber-200/75">
              Taş taşımak için bir taşa, ardından hedef yuvaya dokun. Renk sembolleri: ● Kırmızı, ■
              Mavi, ▲ Siyah, ◆ Sarı.
            </p>
          </section>
        </>
      )}
    </div>
  );
}
