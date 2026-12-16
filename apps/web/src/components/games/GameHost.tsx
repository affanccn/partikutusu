'use client';

import {
  BLUFF_GAME_ID,
  BOMB_GAME_ID,
  CLOSEST_GAME_ID,
  DELAY_GAME_ID,
  DIAL_GAME_ID,
  DRAW_GAME_ID,
  EMOJI_GUESS_GAME_ID,
  EYEBALL_GAME_ID,
  FAUCET_GAME_ID,
  HERD_GAME_ID,
  MAFIA_GAME_ID,
  NAME_CITY_GAME_ID,
  ONE_CARD_GAME_ID,
  ONE_CLUE_GAME_ID,
  ONE_TWO_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  SORT_GAME_ID,
  SPOONERISM_GAME_ID,
  SPY_GAME_ID,
  STORY_CHAIN_GAME_ID,
  TELEPHONE_GAME_ID,
  THIS_OR_THAT_GAME_ID,
  TIMING_GAME_ID,
  TWO_TRUTHS_GAME_ID,
  WATER_FIGHT_GAME_ID,
  WHERE_IS_GAME_ID,
  WHO_AM_I_GAME_ID,
  WHO_MOST_GAME_ID,
  WHO_SAID_GAME_ID,
  WORD_CHAIN_GAME_ID,
  type BluffGamePrivateState,
  type BluffGamePublicState,
  type BombGamePrivateState,
  type BombGamePublicState,
  type ClosestGamePrivateState,
  type ClosestGamePublicState,
  type DelayGamePrivateState,
  type DelayGamePublicState,
  type DialGamePrivateState,
  type DialGamePublicState,
  type DrawGamePrivateState,
  type DrawGamePublicState,
  type EmojiGuessGamePrivateState,
  type EmojiGuessGamePublicState,
  type EyeballGamePrivateState,
  type EyeballGamePublicState,
  type FaucetGamePrivateState,
  type FaucetGamePublicState,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamPayload,
  type GameStreamSnapshotPayload,
  type HerdGamePrivateState,
  type HerdGamePublicState,
  type MafiaGamePrivateState,
  type MafiaGamePublicState,
  type NameCityGamePrivateState,
  type NameCityGamePublicState,
  type OneCardGamePrivateState,
  type OneCardGamePublicState,
  type OneClueGamePrivateState,
  type OneClueGamePublicState,
  type OneTwoGamePrivateState,
  type OneTwoGamePublicState,
  type SecretCounterPrivateState,
  type SecretCounterPublicState,
  type SortGamePrivateState,
  type SortGamePublicState,
  type SpoonerismGamePrivateState,
  type SpoonerismGamePublicState,
  type SpyGamePrivateState,
  type SpyGamePublicState,
  type StoryChainGamePrivateState,
  type StoryChainGamePublicState,
  type TelephoneGamePrivateState,
  type TelephoneGamePublicState,
  type ThisOrThatGamePrivateState,
  type ThisOrThatGamePublicState,
  type TimingGamePrivateState,
  type TimingGamePublicState,
  type TwoTruthsGamePrivateState,
  type TwoTruthsGamePublicState,
  type WaterFightGamePrivateState,
  type WaterFightGamePublicState,
  type WhereIsGamePrivateState,
  type WhereIsGamePublicState,
  type WhoAmIGamePrivateState,
  type WhoAmIGamePublicState,
  type WhoMostGamePrivateState,
  type WhoMostGamePublicState,
  type WhoSaidGamePrivateState,
  type WhoSaidGamePublicState,
  type WordChainPrivateState,
  type WordChainPublicState,
} from '@parti/shared';
import { HelpCircle, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getGameVisualMeta } from '../../lib/gameCatalog';
import { isFeedbackEnabled, setFeedbackEnabled, triggerActionFeedback } from '../../lib/feedback';
import { GameCoverImage } from '../GameCoverImage';
import { GameHowToPlayCard } from '../GameHowToPlayCard';
import { BluffGameView } from './BluffGameView';
import { BombGameView } from './BombGameView';
import { ClosestGameView } from './ClosestGameView';
import { DelayGameView } from './DelayGameView';
import { DialGameView } from './DialGameView';
import { DrawGameView } from './DrawGameView';
import { EmojiGuessGameView } from './EmojiGuessGameView';
import { EyeballGameView } from './EyeballGameView';
import { FaucetGameView } from './FaucetGameView';
import { HerdGameView } from './HerdGameView';
import { MafiaGameView } from './MafiaGameView';
import { NameCityGameView } from './NameCityGameView';
import { OneCardGameView } from './OneCardGameView';
import { OneClueGameView } from './OneClueGameView';
import { OneTwoGameView } from './OneTwoGameView';
import { SecretCounterView } from './SecretCounterView';
import { SortGameView } from './SortGameView';
import { SpoonerismGameView } from './SpoonerismGameView';
import { SpyGameView } from './SpyGameView';
import { StoryChainGameView } from './StoryChainGameView';
import { TelephoneGameView } from './TelephoneGameView';
import { ThisOrThatGameView } from './ThisOrThatGameView';
import { TimingGameView } from './TimingGameView';
import { TwoTruthsGameView } from './TwoTruthsGameView';
import { WaterFightGameView } from './WaterFightGameView';
import { WhereIsGameView } from './WhereIsGameView';
import { WhoAmIGameView } from './WhoAmIGameView';
import { WhoMostGameView } from './WhoMostGameView';
import { WhoSaidGameView } from './WhoSaidGameView';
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
  const [showGuide, setShowGuide] = useState(false);
  const [feedbackOn, setFeedbackOn] = useState(false);

  const activeGameId = gamePublic?.gameId ?? '';

  useEffect(() => {
    setFeedbackOn(isFeedbackEnabled());
  }, []);

  useEffect(() => {
    if (!activeGameId || typeof window === 'undefined') {
      return;
    }
    const key = `parti:seen-guide:${activeGameId}`;
    try {
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, '1');
        setShowGuide(true);
      } else {
        setShowGuide(false);
      }
    } catch {
      setShowGuide(false);
    }
  }, [activeGameId]);

  if (!gamePublic) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center text-sm text-zinc-400">
        Oyun durumu yükleniyor...
      </div>
    );
  }

  const visual = getGameVisualMeta(gamePublic.gameId);

  const toggleFeedback = () => {
    const next = !feedbackOn;
    setFeedbackOn(next);
    setFeedbackEnabled(next);
    if (next) {
      triggerActionFeedback('tap');
    }
  };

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

      case HERD_GAME_ID:
        return (
          <HerdGameView
            publicState={gamePublic.state as HerdGamePublicState}
            privateState={(gamePrivate?.state as HerdGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case DIAL_GAME_ID:
        return (
          <DialGameView
            publicState={gamePublic.state as DialGamePublicState}
            privateState={(gamePrivate?.state as DialGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case TWO_TRUTHS_GAME_ID:
        return (
          <TwoTruthsGameView
            publicState={gamePublic.state as TwoTruthsGamePublicState}
            privateState={(gamePrivate?.state as TwoTruthsGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case WHO_SAID_GAME_ID:
        return (
          <WhoSaidGameView
            publicState={gamePublic.state as WhoSaidGamePublicState}
            privateState={(gamePrivate?.state as WhoSaidGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case CLOSEST_GAME_ID:
        return (
          <ClosestGameView
            publicState={gamePublic.state as ClosestGamePublicState}
            privateState={(gamePrivate?.state as ClosestGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case SORT_GAME_ID:
        return (
          <SortGameView
            publicState={gamePublic.state as SortGamePublicState}
            privateState={(gamePrivate?.state as SortGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case DELAY_GAME_ID:
        return (
          <DelayGameView
            publicState={gamePublic.state as DelayGamePublicState}
            privateState={(gamePrivate?.state as DelayGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case SPOONERISM_GAME_ID:
        return (
          <SpoonerismGameView
            publicState={gamePublic.state as SpoonerismGamePublicState}
            privateState={(gamePrivate?.state as SpoonerismGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case NAME_CITY_GAME_ID:
        return (
          <NameCityGameView
            publicState={gamePublic.state as NameCityGamePublicState}
            privateState={(gamePrivate?.state as NameCityGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case EMOJI_GUESS_GAME_ID:
        return (
          <EmojiGuessGameView
            publicState={gamePublic.state as EmojiGuessGamePublicState}
            privateState={(gamePrivate?.state as EmojiGuessGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case ONE_CLUE_GAME_ID:
        return (
          <OneClueGameView
            publicState={gamePublic.state as OneClueGamePublicState}
            privateState={(gamePrivate?.state as OneClueGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case BOMB_GAME_ID:
        return (
          <BombGameView
            publicState={gamePublic.state as BombGamePublicState}
            privateState={(gamePrivate?.state as BombGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            actionError={actionError}
            onClearError={onClearError}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case STORY_CHAIN_GAME_ID:
        return (
          <StoryChainGameView
            publicState={gamePublic.state as StoryChainGamePublicState}
            privateState={(gamePrivate?.state as StoryChainGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case WHO_MOST_GAME_ID:
        return (
          <WhoMostGameView
            publicState={gamePublic.state as WhoMostGamePublicState}
            privateState={(gamePrivate?.state as WhoMostGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case THIS_OR_THAT_GAME_ID:
        return (
          <ThisOrThatGameView
            publicState={gamePublic.state as ThisOrThatGamePublicState}
            privateState={(gamePrivate?.state as ThisOrThatGamePrivateState | null) ?? null}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case TIMING_GAME_ID:
        return (
          <TimingGameView
            publicState={gamePublic.state as TimingGamePublicState}
            privateState={(gamePrivate?.state as TimingGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case FAUCET_GAME_ID:
        return (
          <FaucetGameView
            publicState={gamePublic.state as FaucetGamePublicState}
            privateState={(gamePrivate?.state as FaucetGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case ONE_TWO_GAME_ID:
        return (
          <OneTwoGameView
            publicState={gamePublic.state as OneTwoGamePublicState}
            privateState={(gamePrivate?.state as OneTwoGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case WATER_FIGHT_GAME_ID:
        return (
          <WaterFightGameView
            publicState={gamePublic.state as WaterFightGamePublicState}
            privateState={(gamePrivate?.state as WaterFightGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case ONE_CARD_GAME_ID:
        return (
          <OneCardGameView
            publicState={gamePublic.state as OneCardGamePublicState}
            privateState={(gamePrivate?.state as OneCardGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case WHERE_IS_GAME_ID:
        return (
          <WhereIsGameView
            publicState={gamePublic.state as WhereIsGamePublicState}
            privateState={(gamePrivate?.state as WhereIsGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case EYEBALL_GAME_ID:
        return (
          <EyeballGameView
            publicState={gamePublic.state as EyeballGamePublicState}
            privateState={(gamePrivate?.state as EyeballGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case WHO_AM_I_GAME_ID:
        return (
          <WhoAmIGameView
            publicState={gamePublic.state as WhoAmIGamePublicState}
            privateState={(gamePrivate?.state as WhoAmIGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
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
      <div className="flex items-center gap-3 overflow-hidden rounded-2xl border border-indigo-400/20 bg-[#130f32]/95 p-2.5 shadow-lg">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#09071a]">
          <GameCoverImage src={visual.coverImage} alt={visual.name} sizes="48px" />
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
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleFeedback}
            aria-label={feedbackOn ? 'Ses ve titreşimi kapat' : 'Ses ve titreşimi aç'}
            title={feedbackOn ? 'Ses/Titreşim Açık' : 'Ses/Titreşim Kapalı'}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border text-xs transition ${
              feedbackOn
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {feedbackOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            aria-expanded={showGuide}
            aria-label="Nasıl oynanır rehberini aç veya kapat"
            title="Nasıl Oynanır?"
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              showGuide
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            <HelpCircle className="h-4 w-4 text-amber-300" />
            <span className="hidden sm:inline">Nasıl Oynanır?</span>
          </button>
        </div>
      </div>

      {showGuide ? (
        <div className="relative">
          <GameHowToPlayCard gameId={gamePublic.gameId} gameName={visual.name} compact />
        </div>
      ) : null}

      {renderGameBody()}
    </div>
  );
}
