'use client';

import {
  getPlayerColorDefinition,
  rowColToSq,
  type TurkishCheckersPrivateState,
  type TurkishCheckersPublicState,
} from '@parti/shared';
import { AlertTriangle, Clock, Crown } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { useRoomPlayer } from '../RoomPlayersContext';
import { formatClock, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface TurkishCheckersGameViewProps {
  publicState: TurkishCheckersPublicState;
  privateState: TurkishCheckersPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function TurkishCheckersGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: TurkishCheckersGameViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);
  const [selectedFromSq, setSelectedFromSq] = useState<number | null>(null);

  const seat0Player = publicState.players.find((p) => p.seat === 0) ?? publicState.players[0]!;
  const seat1Player = publicState.players.find((p) => p.seat === 1) ?? publicState.players[1]!;

  const roomP0 = useRoomPlayer(seat0Player.id);
  const roomP1 = useRoomPlayer(seat1Player.id);
  const color0 = getPlayerColorDefinition(roomP0?.color ?? 'amber');
  const color1 = getPlayerColorDefinition(roomP1?.color ?? 'indigo');

  const isMyTurn = Boolean(privateState?.isMyTurn) && publicState.phase === 'PLAYING';

  // Çoklu atlama zincirindeyken kaynak kare otomatik kilitlenir
  useEffect(() => {
    if (publicState.activeChain && isMyTurn) {
      setSelectedFromSq(publicState.activeChain.pieceSquare);
    } else if (!isMyTurn) {
      setSelectedFromSq(null);
    }
  }, [isMyTurn, publicState.activeChain]);

  const legalFromSquares = useMemo(
    () => new Set(publicState.legalSteps.map((s) => s.from)),
    [publicState.legalSteps],
  );

  const legalTargetsForSelected = useMemo(() => {
    if (selectedFromSq === null) return new Set<number>();
    return new Set(
      publicState.legalSteps.filter((s) => s.from === selectedFromSq).map((s) => s.to),
    );
  }, [publicState.legalSteps, selectedFromSq]);

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Türk Daması Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        winnerIds={publicState.winnerIds}
        isDraw={publicState.isDraw}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  // İkinci oyuncu kendi taşlarını altta görür (tahta 180 derece çevrilir)
  const flipBoard = privateState?.mySeat === 1;
  const topPlayer = flipBoard ? seat0Player : seat1Player;
  const bottomPlayer = flipBoard ? seat1Player : seat0Player;

  const capturedPendingSet = new Set(publicState.activeChain?.capturedSquares ?? []);

  const handleSquareClick = (sq: number) => {
    if (!isMyTurn || isActionPending) return;

    if (selectedFromSq !== null && legalTargetsForSelected.has(sq)) {
      const from = selectedFromSq;
      setSelectedFromSq(null);
      void onAction({ type: 'MOVE_STEP', from, to: sq });
      return;
    }

    if (legalFromSquares.has(sq)) {
      setSelectedFromSq(sq);
      return;
    }

    if (!publicState.activeChain) {
      setSelectedFromSq(null);
    }
  };

  return (
    <div className="flex flex-col gap-3.5 pb-8">
      {/* Üst Bilgi Çubuğu */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
              isMyTurn ? 'bg-emerald-500/25 text-emerald-200' : 'bg-amber-400/15 text-amber-200'
            }`}
          >
            {isMyTurn ? 'Sıra Sende!' : `Sıra: ${publicState.currentTurnNickname}`}
          </span>
          {publicState.mustCapture ? (
            <span
              role="status"
              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-xs font-extrabold text-rose-200"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Alma Zorunlu! (En çok taş alan)
            </span>
          ) : null}
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Üst Oyuncu */}
      <div className="rounded-2xl border border-white/10 bg-[#130f2b]/90 px-3.5 py-2">
        <PlayerBadge
          playerId={topPlayer.id}
          nickname={topPlayer.nickname}
          isSelf={topPlayer.id === currentPlayerId}
          isConnected={topPlayer.isConnected}
          size="xs"
          trailing={
            <span className="font-mono text-xs font-black text-slate-200">
              {topPlayer.pieceCount} taş{' '}
              {topPlayer.kingCount > 0 ? `(${topPlayer.kingCount} ♛)` : ''}
            </span>
          }
        />
      </div>

      {/* 8×8 Türk Daması Tahtası */}
      <section className="mx-auto w-full max-w-[440px]">
        <div
          role="group"
          aria-label="8 çarpı 8 Türk Daması tahtası"
          className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-2xl border-2 border-amber-400/45 bg-[#1a132c] shadow-2xl"
        >
          {Array.from({ length: 64 }).map((_, visualIdx) => {
            const vRow = Math.floor(visualIdx / 8);
            const vCol = visualIdx % 8;
            const row = flipBoard ? 7 - vRow : vRow;
            const col = flipBoard ? 7 - vCol : vCol;
            const sq = rowColToSq(row, col);

            const piece = publicState.board[sq];
            const isLight = (row + col) % 2 === 0;
            const isSelected = selectedFromSq === sq;
            const isLegalSource = isMyTurn && legalFromSquares.has(sq);
            const isLegalTarget = isMyTurn && legalTargetsForSelected.has(sq);
            const isLast = publicState.lastMoveFrom === sq || publicState.lastMoveTo === sq;
            const isPendingCapture = capturedPendingSet.has(sq);

            const pieceTheme = piece ? (piece.owner === 0 ? color0 : color1) : null;

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                aria-label={`Satır ${row + 1} Sütun ${col + 1}${piece ? (piece.isKing ? ' Dama' : ' Taş') : ' Boş'}${isLegalTarget ? ' (Yasal hedef)' : ''}`}
                className={`relative flex aspect-square items-center justify-center p-1 transition focus:z-10 focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                  isSelected
                    ? 'bg-amber-400/45'
                    : isLegalTarget
                      ? 'bg-emerald-500/40 hover:bg-emerald-500/55'
                      : isLast
                        ? isLight
                          ? 'bg-amber-200/35'
                          : 'bg-amber-500/25'
                        : isLight
                          ? 'bg-[#e7d8c2]/20'
                          : 'bg-[#1f1638]/90'
                }`}
              >
                {isLegalTarget && !piece ? (
                  <span
                    className="h-3.5 w-3.5 rounded-full bg-emerald-300 shadow-md ring-2 ring-emerald-950/60"
                    aria-hidden="true"
                  />
                ) : null}

                {piece && pieceTheme ? (
                  <span
                    style={{ backgroundColor: pieceTheme.bgHex, color: pieceTheme.textHex }}
                    className={`flex h-[82%] w-[82%] items-center justify-center rounded-full border-2 shadow-md transition ${
                      isPendingCapture
                        ? 'border-rose-400 opacity-45'
                        : isSelected
                          ? 'scale-105 border-white ring-2 ring-amber-300'
                          : isLegalSource
                            ? 'border-emerald-300 ring-2 ring-emerald-400/60'
                            : piece.owner === 0
                              ? 'border-white/80'
                              : 'border-slate-950/80'
                    }`}
                  >
                    {piece.isKing ? (
                      <Crown className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="text-[9px] font-black leading-none opacity-85"
                      >
                        {piece.owner === 0 ? '●' : '◆'}
                      </span>
                    )}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Alt Oyuncu */}
      <div className="rounded-2xl border border-emerald-400/25 bg-[#130f2b]/90 px-3.5 py-2">
        <PlayerBadge
          playerId={bottomPlayer.id}
          nickname={bottomPlayer.nickname}
          isSelf={bottomPlayer.id === currentPlayerId}
          isConnected={bottomPlayer.isConnected}
          size="xs"
          subtitle={publicState.statusMessage ?? undefined}
          trailing={
            <span className="font-mono text-xs font-black text-emerald-200">
              {bottomPlayer.pieceCount} taş{' '}
              {bottomPlayer.kingCount > 0 ? `(${bottomPlayer.kingCount} ♛)` : ''}
            </span>
          }
        />
      </div>
    </div>
  );
}
