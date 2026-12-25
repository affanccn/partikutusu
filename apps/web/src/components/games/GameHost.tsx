'use client';

import {
  BLUFF_GAME_ID,
  BACKROOMS_GAME_ID,
  BOMB_GAME_ID,
  CLOSEST_GAME_ID,
  DELAY_GAME_ID,
  DIAL_GAME_ID,
  DRAW_GAME_ID,
  EMOJI_GUESS_GAME_ID,
  EYEBALL_GAME_ID,
  FAUCET_GAME_ID,
  FLAG_CAPITAL_GAME_ID,
  HERD_GAME_ID,
  HIGHER_LOWER_GAME_ID,
  KINGDOM_WAR_GAME_ID,
  MAFIA_GAME_ID,
  MANGALA_GAME_ID,
  NAME_CITY_GAME_ID,
  OKEY101_GAME_ID,
  ONE_CARD_GAME_ID,
  ONE_CLUE_GAME_ID,
  ONE_TWO_GAME_ID,
  PISTI_GAME_ID,
  SECRET_COUNTER_GAME_ID,
  SKY_DROP_GAME_ID,
  SORT_GAME_ID,
  SPOONERISM_GAME_ID,
  SPY_GAME_ID,
  STORY_CHAIN_GAME_ID,
  TELEPHONE_GAME_ID,
  THIS_OR_THAT_GAME_ID,
  TIMING_GAME_ID,
  TINY_SWORDS_CHESS_GAME_ID,
  TURKISH_CHECKERS_GAME_ID,
  TWO_TRUTHS_GAME_ID,
  WATER_FIGHT_GAME_ID,
  WHERE_IS_GAME_ID,
  WHO_AM_I_GAME_ID,
  WHO_MOST_GAME_ID,
  WHO_SAID_GAME_ID,
  WORD_CHAIN_GAME_ID,
  type BluffGamePrivateState,
  type BluffGamePublicState,
  type BackroomsPublicState,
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
  type FlagCapitalPrivateState,
  type FlagCapitalPublicState,
  type GamePrivateStatePayload,
  type GamePublicStatePayload,
  type GameStreamPayload,
  type GameStreamSnapshotPayload,
  type HerdGamePrivateState,
  type HerdGamePublicState,
  type HigherLowerGamePrivateState,
  type HigherLowerGamePublicState,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type MafiaGamePrivateState,
  type MafiaGamePublicState,
  type MangalaPrivateState,
  type MangalaPublicState,
  type NameCityGamePrivateState,
  type NameCityGamePublicState,
  type Okey101PrivateState,
  type Okey101PublicState,
  type OneCardGamePrivateState,
  type OneCardGamePublicState,
  type OneClueGamePrivateState,
  type OneClueGamePublicState,
  type OneTwoGamePrivateState,
  type OneTwoGamePublicState,
  type PistiPrivateState,
  type PistiPublicState,
  type SecretCounterPrivateState,
  type SecretCounterPublicState,
  type SkyDropPublicState,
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
  type TinySwordsChessPrivateState,
  type TinySwordsChessPublicState,
  type TurkishCheckersPrivateState,
  type TurkishCheckersPublicState,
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
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { useGameFullscreen } from '../../hooks/useGameFullscreen';
import { getGameVisualMeta } from '../../lib/gameCatalog';
import { isFeedbackEnabled, setFeedbackEnabled, triggerActionFeedback } from '../../lib/feedback';
import { GameCoverImage } from '../GameCoverImage';
import { GameFullscreenButton } from '../GameFullscreenButton';
import { GameHowToPlayCard } from '../GameHowToPlayCard';

function GameLoadingSkeleton() {
  return (
    <div className="party-card flex min-h-[260px] flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#FF9500] border-t-transparent" />
      <p className="text-sm font-semibold text-[#C2D4F4]">Oyun arayüzü yükleniyor…</p>
    </div>
  );
}

const BluffGameView = dynamic(() => import('./BluffGameView').then((m) => m.BluffGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const BackroomsGame = dynamic(() => import('../../app/backrooms/BackroomsGame'), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const SkyDropGame = dynamic(() => import('../../app/gokyuzu-parkuru/SkyDropGame'), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const BombGameView = dynamic(() => import('./BombGameView').then((m) => m.BombGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const ClosestGameView = dynamic(() => import('./ClosestGameView').then((m) => m.ClosestGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const DelayGameView = dynamic(() => import('./DelayGameView').then((m) => m.DelayGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const DialGameView = dynamic(() => import('./DialGameView').then((m) => m.DialGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const DrawGameView = dynamic(() => import('./DrawGameView').then((m) => m.DrawGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const EmojiGuessGameView = dynamic(
  () => import('./EmojiGuessGameView').then((m) => m.EmojiGuessGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const EyeballGameView = dynamic(() => import('./EyeballGameView').then((m) => m.EyeballGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const FaucetGameView = dynamic(() => import('./FaucetGameView').then((m) => m.FaucetGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const HerdGameView = dynamic(() => import('./HerdGameView').then((m) => m.HerdGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const HigherLowerGameView = dynamic(
  () => import('./HigherLowerGameView').then((m) => m.HigherLowerGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const KingdomWarView = dynamic(() => import('./KingdomWarView').then((m) => m.KingdomWarView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const MafiaGameView = dynamic(() => import('./MafiaGameView').then((m) => m.MafiaGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const NameCityGameView = dynamic(
  () => import('./NameCityGameView').then((m) => m.NameCityGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const OneCardGameView = dynamic(() => import('./OneCardGameView').then((m) => m.OneCardGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const OneClueGameView = dynamic(() => import('./OneClueGameView').then((m) => m.OneClueGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const OneTwoGameView = dynamic(() => import('./OneTwoGameView').then((m) => m.OneTwoGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const SecretCounterView = dynamic(
  () => import('./SecretCounterView').then((m) => m.SecretCounterView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const SortGameView = dynamic(() => import('./SortGameView').then((m) => m.SortGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const SpoonerismGameView = dynamic(
  () => import('./SpoonerismGameView').then((m) => m.SpoonerismGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const FlagCapitalGameView = dynamic(
  () => import('./FlagCapitalGameView').then((m) => m.FlagCapitalGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const TurkishCheckersGameView = dynamic(
  () => import('./TurkishCheckersGameView').then((m) => m.TurkishCheckersGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const TinySwordsChessView = dynamic(
  () => import('./TinySwordsChessView').then((m) => m.TinySwordsChessView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const Okey101GameView = dynamic(() => import('./Okey101GameView').then((m) => m.Okey101GameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const MangalaGameView = dynamic(() => import('./MangalaGameView').then((m) => m.MangalaGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const PistiGameView = dynamic(() => import('./PistiGameView').then((m) => m.PistiGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const SpyGameView = dynamic(() => import('./SpyGameView').then((m) => m.SpyGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const StoryChainGameView = dynamic(
  () => import('./StoryChainGameView').then((m) => m.StoryChainGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const TelephoneGameView = dynamic(
  () => import('./TelephoneGameView').then((m) => m.TelephoneGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const ThisOrThatGameView = dynamic(
  () => import('./ThisOrThatGameView').then((m) => m.ThisOrThatGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const TimingGameView = dynamic(() => import('./TimingGameView').then((m) => m.TimingGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const TwoTruthsGameView = dynamic(
  () => import('./TwoTruthsGameView').then((m) => m.TwoTruthsGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const WaterFightGameView = dynamic(
  () => import('./WaterFightGameView').then((m) => m.WaterFightGameView),
  { ssr: false, loading: GameLoadingSkeleton },
);
const WhereIsGameView = dynamic(() => import('./WhereIsGameView').then((m) => m.WhereIsGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const WhoAmIGameView = dynamic(() => import('./WhoAmIGameView').then((m) => m.WhoAmIGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const WhoMostGameView = dynamic(() => import('./WhoMostGameView').then((m) => m.WhoMostGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const WhoSaidGameView = dynamic(() => import('./WhoSaidGameView').then((m) => m.WhoSaidGameView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});
const WordChainView = dynamic(() => import('./WordChainView').then((m) => m.WordChainView), {
  ssr: false,
  loading: GameLoadingSkeleton,
});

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
  onPlayAgain?: () => Promise<void>;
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
  onPlayAgain,
}: GameHostProps) {
  const [showGuide, setShowGuide] = useState(false);
  const [feedbackOn, setFeedbackOn] = useState(false);
  const fullscreenRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen, exitFullscreen } = useGameFullscreen(fullscreenRef);

  const activeGameId = gamePublic?.gameId ?? '';
  const hasOwnFullscreenButton =
    activeGameId === KINGDOM_WAR_GAME_ID ||
    activeGameId === BACKROOMS_GAME_ID ||
    activeGameId === SKY_DROP_GAME_ID;

  useEffect(() => {
    if (!activeGameId) {
      void exitFullscreen();
    }
  }, [activeGameId, exitFullscreen]);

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

  const publicStateRecord =
    gamePublic.state && typeof gamePublic.state === 'object'
      ? (gamePublic.state as Record<string, unknown>)
      : null;
  const rawPhase = typeof publicStateRecord?.phase === 'string' ? publicStateRecord.phase : '';
  const rawStatusMessage =
    typeof publicStateRecord?.statusMessage === 'string' ? publicStateRecord.statusMessage : '';
  const phaseAnnouncementMap: Record<string, string> = {
    COUNTDOWN: 'Geri sayım başladı',
    ROLE_REVEAL: 'Roller dağıtıldı',
    QUESTION_INTRO: 'Yeni soru hazır',
    QUESTIONING: 'Soru sorma aşaması başladı',
    WRITING: 'Yazma aşaması başladı',
    SELECTING: 'Seçim aşaması başladı',
    GUESSING: 'Tahmin aşaması başladı',
    MATCHING: 'Eşleştirme aşaması başladı',
    DRAWING: 'Çizim aşaması başladı',
    VOTING: 'Oylama başladı',
    NIGHT: 'Gece aşaması başladı',
    MORNING: 'Sabah oldu',
    DISCUSSION: 'Tartışma aşaması başladı',
    PREPARATION: 'Hazırlık aşaması başladı',
    FORMATION: 'Ordu dizilimi aşaması başladı',
    BATTLE: 'Savaş başladı',
    REVEAL: 'Sonuçlar açıldı',
    ROUND_RESULT: 'Tur sonucu açıklandı',
    TURN_RESULT: 'Sıra sonucu açıklandı',
    DAY_RESULT: 'Gündüz sonucu açıklandı',
    GAME_OVER: 'Oyun sona erdi',
  };
  const liveAnnouncement = [visual.name, phaseAnnouncementMap[rawPhase] ?? '', rawStatusMessage]
    .filter(Boolean)
    .join(' — ');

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
      case BACKROOMS_GAME_ID:
        return (
          <BackroomsGame
            multiplayer={{
              state: gamePublic.state as BackroomsPublicState,
              currentPlayerId,
              isHost,
              onSendStream,
              onSubscribeStream,
              onReturnToLobby,
            }}
          />
        );

      case SKY_DROP_GAME_ID:
        return (
          <SkyDropGame
            multiplayer={{
              state: gamePublic.state as SkyDropPublicState,
              currentPlayerId,
              isHost,
              onAction,
              onSendStream,
              onSubscribeStream,
              onReturnToLobby,
            }}
          />
        );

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

      case HIGHER_LOWER_GAME_ID:
        return (
          <HigherLowerGameView
            publicState={gamePublic.state as HigherLowerGamePublicState}
            privateState={(gamePrivate?.state as HigherLowerGamePrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case FLAG_CAPITAL_GAME_ID:
        return (
          <FlagCapitalGameView
            publicState={gamePublic.state as FlagCapitalPublicState}
            privateState={(gamePrivate?.state as FlagCapitalPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case PISTI_GAME_ID:
        return (
          <PistiGameView
            publicState={gamePublic.state as PistiPublicState}
            privateState={(gamePrivate?.state as PistiPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case MANGALA_GAME_ID:
        return (
          <MangalaGameView
            publicState={gamePublic.state as MangalaPublicState}
            privateState={(gamePrivate?.state as MangalaPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case TURKISH_CHECKERS_GAME_ID:
        return (
          <TurkishCheckersGameView
            publicState={gamePublic.state as TurkishCheckersPublicState}
            privateState={(gamePrivate?.state as TurkishCheckersPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case TINY_SWORDS_CHESS_GAME_ID:
        return (
          <TinySwordsChessView
            publicState={gamePublic.state as TinySwordsChessPublicState}
            privateState={(gamePrivate?.state as TinySwordsChessPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            actionError={actionError}
            onClearError={onClearError}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
            onPlayAgain={onPlayAgain}
          />
        );

      case OKEY101_GAME_ID:
        return (
          <Okey101GameView
            publicState={gamePublic.state as Okey101PublicState}
            privateState={(gamePrivate?.state as Okey101PrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            actionError={actionError}
            onClearError={onClearError}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
          />
        );

      case KINGDOM_WAR_GAME_ID:
        return (
          <KingdomWarView
            publicState={gamePublic.state as KingdomWarPublicState}
            privateState={(gamePrivate?.state as KingdomWarPrivateState | null) ?? null}
            currentPlayerId={currentPlayerId}
            isHost={isHost}
            isActionPending={isActionPending}
            actionError={actionError}
            onClearError={onClearError}
            onAction={onAction}
            onReturnToLobby={onReturnToLobby}
            onPlayAgain={onPlayAgain}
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
    <div
      ref={fullscreenRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[90] flex h-dvh w-full flex-col gap-3 overflow-y-auto overscroll-contain bg-[#030e2c] px-[max(0.625rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))] pr-[max(0.625rem,env(safe-area-inset-right))] pt-[max(3.75rem,calc(env(safe-area-inset-top)+3.25rem))]'
          : 'flex flex-col gap-3.5'
      }
      style={
        isFullscreen
          ? {
              backgroundImage:
                "url('/images/vopika-pattern-bg.svg'), radial-gradient(circle at 20% 10%, rgba(56,189,248,0.18), transparent 45%), linear-gradient(180deg, #06163d 0%, #030e2c 100%)",
              backgroundSize: '320px 320px, auto, auto',
            }
          : undefined
      }
    >
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {isFullscreen ? (
        <div className="fixed right-[max(0.625rem,env(safe-area-inset-right))] top-[max(0.5rem,env(safe-area-inset-top))] z-[110] flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleFeedback}
            aria-label={feedbackOn ? 'Ses ve titreşimi kapat' : 'Ses ve titreşimi aç'}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-md transition ${
              feedbackOn
                ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-200'
                : 'border-white/20 bg-[#05143B]/90 text-[#C2D4F4]'
            }`}
          >
            {feedbackOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          <GameFullscreenButton
            isFullscreen={isFullscreen}
            onToggle={toggleFullscreen}
            className="bg-[#05143B]/95 shadow-xl backdrop-blur-md"
          />
        </div>
      ) : null}

      <div
        data-game-chrome
        className="flex items-center gap-3 overflow-hidden rounded-2xl border border-white/12 bg-[#081E52]/95 p-2.5 shadow-lg backdrop-blur-md"
      >
        <div className="relative aspect-[4/3] w-14 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#05143B]">
          <GameCoverImage src={visual.coverImage} alt={`${visual.name} oyun kapağı`} sizes="56px" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2">
            <span className="truncate font-display text-base font-extrabold text-white">
              {visual.name}
            </span>
            <span className="hidden rounded-full border border-[#FF9500]/40 bg-[#FF9500]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFD28A] sm:inline-flex">
              {visual.category}
            </span>
          </div>
          <span className="truncate text-[11px] text-[#C2D4F4]">{visual.tagline}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleFeedback}
            aria-label={feedbackOn ? 'Ses ve titreşimi kapat' : 'Ses ve titreşimi aç'}
            title={feedbackOn ? 'Ses/Titreşim Açık' : 'Ses/Titreşim Kapalı'}
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border text-xs transition ${
              feedbackOn
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-white/15 bg-[#05143B] text-[#C2D4F4] hover:bg-[#0B2A6F]'
            }`}
          >
            {feedbackOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          {!hasOwnFullscreenButton ? (
            <GameFullscreenButton isFullscreen={isFullscreen} onToggle={toggleFullscreen} />
          ) : null}
          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            aria-expanded={showGuide}
            aria-label="Nasıl oynanır rehberini aç veya kapat"
            title="Nasıl Oynanır?"
            className={`inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              showGuide
                ? 'border-[#FF9500]/70 bg-[#FF9500]/20 text-white'
                : 'border-white/15 bg-[#05143B] text-white hover:bg-[#0B2A6F]'
            }`}
          >
            <HelpCircle className="h-4 w-4 text-[#FF9500]" />
            <span className="hidden sm:inline">Nasıl Oynanır?</span>
          </button>
        </div>
      </div>

      {showGuide && !isFullscreen ? (
        <div className="relative">
          <GameHowToPlayCard gameId={gamePublic.gameId} gameName={visual.name} compact />
        </div>
      ) : null}

      {renderGameBody()}
    </div>
  );
}
