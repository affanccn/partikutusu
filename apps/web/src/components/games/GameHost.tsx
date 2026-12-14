'use client';

import {
  BLUFF_GAME_ID,
  DRAW_GAME_ID,
  MAFIA_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  SPY_GAME_ID,
  TELEPHONE_GAME_ID,
  WORD_CHAIN_GAME_ID,
  type BluffGamePrivateState,
  type BluffGamePublicState,
  type DrawGamePrivateState,
  type DrawGamePublicState,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamPayload,
  type GameStreamSnapshotPayload,
  type MafiaGamePrivateState,
  type MafiaGamePublicState,
  type SecretCounterPrivateState,
  type SecretCounterPublicState,
  type SpyGamePrivateState,
  type SpyGamePublicState,
  type TelephoneGamePrivateState,
  type TelephoneGamePublicState,
  type WordChainPrivateState,
  type WordChainPublicState,
} from '@parti/shared';
import { getGameVisualMeta } from '../../lib/gameCatalog';
import { BluffGameView } from './BluffGameView';
import { DrawGameView } from './DrawGameView';
import { MafiaGameView } from './MafiaGameView';
import { SecretCounterView } from './SecretCounterView';
import { SpyGameView } from './SpyGameView';
import { TelephoneGameView } from './TelephoneGameView';
import { WordChainView } from './WordChainView';

interface GameHostProps {
  gamePublic: GamePublicStatePayload | null;
  gamePrivate: GamePrivateStatePayload | null;
  gameStreamSnapshot: GameStreamSnapshotPayload | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onSendStream: (payload: unknown) => void;
  onSubscribeStream: (listener: (payload: GameStreamPayload) => void) => () => void;
  onReturnToLobby: () => Promise<void>;
}

export function GameHost({
  gamePublic,
  gamePrivate,
  gameStreamSnapshot,
  currentPlayerId,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onSendStream,
  onSubscribeStream,
  onReturnToLobby,
}: GameHostProps) {
  if (!gamePublic) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center text-sm text-zinc-400">
        Oyun durumu yükleniyor...
      </div>
    );
  }

  const visual = getGameVisualMeta(gamePublic.gameId);

  const renderGameBody = () => {
    switch (gamePublic.gameId) {
      case SECRET_COUNTER_GAME_ID:
        return (
          <SecretCounterView
            publicState={gamePublic.state as SecretCounterPublicState}
            privateState={(gamePrivate?.state as SecretCounterPrivateState | null) ?? null}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case SPY_GAME_ID:
        return (
          <SpyGameView
            publicState={gamePublic.state as SpyGamePublicState}
            privateState={(gamePrivate?.state as SpyGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case BLUFF_GAME_ID:
        return (
          <BluffGameView
            publicState={gamePublic.state as BluffGamePublicState}
            privateState={(gamePrivate?.state as BluffGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case DRAW_GAME_ID:
        return (
          <DrawGameView
            publicState={gamePublic.state as DrawGamePublicState}
            privateState={(gamePrivate?.state as DrawGamePrivateState | null) ?? null}
            streamSnapshot={gameStreamSnapshot}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onSendStream={onSendStream}
            onSubscribeStream={onSubscribeStream}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case MAFIA_GAME_ID:
        return (
          <MafiaGameView
            publicState={gamePublic.state as MafiaGamePublicState}
            privateState={(gamePrivate?.state as MafiaGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case WORD_CHAIN_GAME_ID:
        return (
          <WordChainView
            publicState={gamePublic.state as WordChainPublicState}
            privateState={(gamePrivate?.state as WordChainPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            actionError={actionError}
            onClearError={onClearError}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case TELEPHONE_GAME_ID:
        return (
          <TelephoneGameView
            publicState={gamePublic.state as TelephoneGamePublicState}
            privateState={(gamePrivate?.state as TelephoneGamePrivateState | null) ?? null}
            streamSnapshot={gameStreamSnapshot}
            isHost={isHost}
            isActionPending={isActionPending}
            actionError={actionError}
            onClearError={onClearError}
            onAction={onAction}
            onSendStream={onSendStream}
            onReturnToLobby={onReturnToLobby}
          />
        );

      default:
        return (
          <div className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center">
            <p className="text-sm text-zinc-300">
              Bu oyun için istemci arayüzü bulunamadı: <code>{gamePublic.gameId}</code>
            </p>
            {isHost ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onReturnToLobby()}
                className="h-12 w-full rounded-xl bg-violet-600 font-bold text-white"
              >
                Lobiye Dön
              </button>
            ) : null}
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3 overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#130f32]/90 p-2.5 shadow-lg">
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#09071a]">
          <img src={visual.coverImage} alt={visual.name} className="h-full w-full object-cover" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2">
            <span className="truncate font-display text-base font-bold text-white">
              {visual.name}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${visual.badgeClass}`}
            >
              {visual.category}
            </span>
          </div>
          <span className="truncate text-[11px] text-indigo-200/70">{visual.tagline}</span>
        </div>
        <div
          className={`h-8 w-1.5 shrink-0 rounded-full bg-gradient-to-b ${visual.accentGradient}`}
        />
      </div>

      {renderGameBody()}
    </div>
  );
}
