'use client';

import {
  BLUFF_GAME_ID,
  DEFAULT_BLUFF_GAME_SETTINGS,
  DEFAULT_DRAW_GAME_SETTINGS,
  DEFAULT_MAFIA_GAME_SETTINGS,
  DEFAULT_SPY_GAME_SETTINGS,
  DEFAULT_TELEPHONE_GAME_SETTINGS,
  DEFAULT_WORD_CHAIN_SETTINGS,
  DRAW_GAME_ID,
  GAME_DURATION_FILTERS,
  GAME_DURATION_LABELS,
  GAME_TAGS,
  GAME_TAG_LABELS,
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_KINGDOM_IDS,
  KINGDOM_WAR_KINGDOM_SPECS,
  MAFIA_GAME_ID,
  SPY_GAME_ID,
  TELEPHONE_DRAW_DURATION_OPTIONS,
  TELEPHONE_GAME_ID,
  TELEPHONE_MAX_DRAW_DURATION_SECONDS,
  TELEPHONE_MIN_DRAW_DURATION_SECONDS,
  TELEPHONE_WRITE_DURATION_OPTIONS,
  WORD_CHAIN_GAME_ID,
  WORD_CHAIN_INITIAL_DURATION_OPTIONS,
  WORD_CHAIN_ROUND_COUNT_OPTIONS,
  type BluffGameSettings,
  type DrawGameSettings,
  type GameDurationFilter,
  type GameTag,
  type KingdomWarKingdomId,
  type MafiaGameSettings,
  type PlayerAvatarId,
  type PlayerColorId,
  type PublicRoomState,
  type SpyGameSettings,
  type TelephoneChainLength,
  type TelephoneGameSettings,
  type WordChainSettings,
} from '@parti/shared';
import {
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Dices,
  Gamepad2,
  HelpCircle,
  LogOut,
  Play,
  QrCode,
  Settings2,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserX,
  Users,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { saveAppearancePreference } from '../lib/appearanceStorage';
import {
  GAME_FILTER_TABS,
  getGameDisplayRank,
  getGameFilterGroup,
  getGameVisualMeta,
  type GameFilterGroup,
} from '../lib/gameCatalog';
import { AppearancePicker } from './AppearancePicker';
import { GameCoverImage } from './GameCoverImage';
import { GameHowToPlayCard } from './GameHowToPlayCard';
import { PartyGameSettingsPanel } from './PartyGameSettingsPanel';
import { PLAYER_COLOR_THEMES } from './PlayerAvatar';
import { PlayerBadge } from './PlayerBadge';
import { RoomQrCode } from './RoomQrCode';

const TournamentSetupPanel = dynamic(
  () => import('./TournamentSetupPanel').then((m) => m.TournamentSetupPanel),
  { ssr: false },
);

interface LobbyViewProps {
  room: PublicRoomState;
  currentPlayerId: string;
  isActionPending: boolean;
  onToggleReady: (nextReady: boolean) => Promise<void>;
  onSelectColor: (color: PlayerColorId) => Promise<void>;
  onSelectAppearance?: (input: { avatar?: PlayerAvatarId; color?: PlayerColorId }) => Promise<void>;
  onSelectKingdom?: (kingdomId: KingdomWarKingdomId) => Promise<void>;
  onSelectGame: (gameId: string) => Promise<void>;
  onPickRandomGame?: (filter?: {
    duration?: GameDurationFilter;
    tag?: GameTag | 'any';
  }) => Promise<unknown>;
  onStartTournament?: (gameIds: string[]) => Promise<void>;
  onUpdateGameSettings: (settings: unknown) => Promise<void>;
  onKickPlayer: (targetPlayerId: string) => Promise<void>;
  onTransferHost: (targetPlayerId: string) => Promise<void>;
  onSetProfanityFilter?: (enabled: boolean) => Promise<void>;
  onAddDevBot?: (count?: number) => Promise<void>;
  onRemoveDevBots?: () => Promise<void>;
  onStartGame: (matchPlayerIds?: [string, string]) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

function parseSpySettings(raw: unknown): SpyGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_SPY_GAME_SETTINGS;
  }
  const obj = raw as Partial<SpyGameSettings>;
  return {
    roundCount:
      typeof obj.roundCount === 'number' && obj.roundCount >= 1 && obj.roundCount <= 5
        ? obj.roundCount
        : DEFAULT_SPY_GAME_SETTINGS.roundCount,
    questionDurationMinutes:
      obj.questionDurationMinutes === 3 ||
      obj.questionDurationMinutes === 5 ||
      obj.questionDurationMinutes === 8
        ? obj.questionDurationMinutes
        : DEFAULT_SPY_GAME_SETTINGS.questionDurationMinutes,
    spyCount: obj.spyCount === 2 ? 2 : 1,
    voteDurationSeconds:
      obj.voteDurationSeconds === 20 ||
      obj.voteDurationSeconds === 30 ||
      obj.voteDurationSeconds === 45
        ? obj.voteDurationSeconds
        : DEFAULT_SPY_GAME_SETTINGS.voteDurationSeconds,
  };
}

function parseBluffSettings(raw: unknown): BluffGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_BLUFF_GAME_SETTINGS;
  }
  const obj = raw as Partial<BluffGameSettings>;
  return {
    questionCount:
      obj.questionCount === 5 || obj.questionCount === 7 || obj.questionCount === 10
        ? obj.questionCount
        : DEFAULT_BLUFF_GAME_SETTINGS.questionCount,
    writingDurationSeconds:
      obj.writingDurationSeconds === 30 ||
      obj.writingDurationSeconds === 45 ||
      obj.writingDurationSeconds === 60
        ? obj.writingDurationSeconds
        : DEFAULT_BLUFF_GAME_SETTINGS.writingDurationSeconds,
    selectingDurationSeconds:
      obj.selectingDurationSeconds === 20 ||
      obj.selectingDurationSeconds === 30 ||
      obj.selectingDurationSeconds === 45
        ? obj.selectingDurationSeconds
        : DEFAULT_BLUFF_GAME_SETTINGS.selectingDurationSeconds,
  };
}

function parseDrawSettings(raw: unknown): DrawGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_DRAW_GAME_SETTINGS;
  }
  const obj = raw as Partial<DrawGameSettings>;
  return {
    roundCount:
      obj.roundCount === 1 || obj.roundCount === 2 || obj.roundCount === 3 || obj.roundCount === 4
        ? obj.roundCount
        : DEFAULT_DRAW_GAME_SETTINGS.roundCount,
    drawDurationSeconds:
      obj.drawDurationSeconds === 45 ||
      obj.drawDurationSeconds === 60 ||
      obj.drawDurationSeconds === 80 ||
      obj.drawDurationSeconds === 100 ||
      obj.drawDurationSeconds === 120
        ? obj.drawDurationSeconds
        : DEFAULT_DRAW_GAME_SETTINGS.drawDurationSeconds,
  };
}

function parseMafiaSettings(raw: unknown): MafiaGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_MAFIA_GAME_SETTINGS;
  }
  const obj = raw as Partial<MafiaGameSettings>;
  return {
    discussionDurationSeconds:
      obj.discussionDurationSeconds === 60 ||
      obj.discussionDurationSeconds === 120 ||
      obj.discussionDurationSeconds === 180
        ? obj.discussionDurationSeconds
        : DEFAULT_MAFIA_GAME_SETTINGS.discussionDurationSeconds,
    nightDurationSeconds:
      obj.nightDurationSeconds === 30 ||
      obj.nightDurationSeconds === 45 ||
      obj.nightDurationSeconds === 60
        ? obj.nightDurationSeconds
        : DEFAULT_MAFIA_GAME_SETTINGS.nightDurationSeconds,
    votingDurationSeconds:
      obj.votingDurationSeconds === 20 ||
      obj.votingDurationSeconds === 30 ||
      obj.votingDurationSeconds === 45
        ? obj.votingDurationSeconds
        : DEFAULT_MAFIA_GAME_SETTINGS.votingDurationSeconds,
    enableSpecialRoles:
      typeof obj.enableSpecialRoles === 'boolean'
        ? obj.enableSpecialRoles
        : DEFAULT_MAFIA_GAME_SETTINGS.enableSpecialRoles,
    revealRoleOnDeath:
      typeof obj.revealRoleOnDeath === 'boolean'
        ? obj.revealRoleOnDeath
        : DEFAULT_MAFIA_GAME_SETTINGS.revealRoleOnDeath,
  };
}

function parseWordChainSettings(raw: unknown): WordChainSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_WORD_CHAIN_SETTINGS;
  }
  const obj = raw as Partial<WordChainSettings>;
  return {
    initialDurationSeconds:
      obj.initialDurationSeconds === 10 ||
      obj.initialDurationSeconds === 15 ||
      obj.initialDurationSeconds === 20
        ? obj.initialDurationSeconds
        : DEFAULT_WORD_CHAIN_SETTINGS.initialDurationSeconds,
    speedUp: typeof obj.speedUp === 'boolean' ? obj.speedUp : DEFAULT_WORD_CHAIN_SETTINGS.speedUp,
    roundCount:
      obj.roundCount === 1 || obj.roundCount === 3 || obj.roundCount === 5
        ? obj.roundCount
        : DEFAULT_WORD_CHAIN_SETTINGS.roundCount,
  };
}

function parseTelephoneSettings(raw: unknown): TelephoneGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_TELEPHONE_GAME_SETTINGS;
  }
  const obj = raw as Partial<TelephoneGameSettings>;
  return {
    chainLength:
      obj.chainLength === 'short' || obj.chainLength === 'medium' || obj.chainLength === 'long'
        ? obj.chainLength
        : DEFAULT_TELEPHONE_GAME_SETTINGS.chainLength,
    writeDurationSeconds:
      obj.writeDurationSeconds === 30 ||
      obj.writeDurationSeconds === 45 ||
      obj.writeDurationSeconds === 60
        ? obj.writeDurationSeconds
        : DEFAULT_TELEPHONE_GAME_SETTINGS.writeDurationSeconds,
    drawDurationSeconds:
      typeof obj.drawDurationSeconds === 'number' &&
      Number.isInteger(obj.drawDurationSeconds) &&
      obj.drawDurationSeconds >= TELEPHONE_MIN_DRAW_DURATION_SECONDS &&
      obj.drawDurationSeconds <= TELEPHONE_MAX_DRAW_DURATION_SECONDS
        ? obj.drawDurationSeconds
        : DEFAULT_TELEPHONE_GAME_SETTINGS.drawDurationSeconds,
  };
}

function formatDurationSummary(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} sn`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${seconds} sn (${mins} dk)` : `${seconds} sn (${mins} dk ${rem} sn)`;
}

const CHAIN_LENGTH_LABELS: Record<TelephoneChainLength, string> = {
  short: 'Kısa (3)',
  medium: 'Orta (5)',
  long: 'Uzun (7)',
};

export function LobbyView({
  room,
  currentPlayerId,
  isActionPending,
  onToggleReady,
  onSelectColor,
  onSelectAppearance,
  onSelectKingdom,
  onSelectGame,
  onPickRandomGame,
  onStartTournament,
  onUpdateGameSettings,
  onKickPlayer,
  onTransferHost,
  onSetProfanityFilter,
  onAddDevBot,
  onRemoveDevBots,
  onStartGame,
  onLeaveRoom,
}: LobbyViewProps) {
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showQrOnMobile, setShowQrOnMobile] = useState(false);
  const [shareUrl, setShareUrl] = useState(`/oda/${room.code}`);
  const [activeFilter, setActiveFilter] = useState<GameFilterGroup>('all');
  const [lobbyMode, setLobbyMode] = useState<'single' | 'tournament'>('single');
  const [randomDuration, setRandomDuration] = useState<GameDurationFilter>('any');
  const [randomTag, setRandomTag] = useState<GameTag | 'any'>('any');
  const [confirmTransferId, setConfirmTransferId] = useState<string | null>(null);
  const [guideModalGameId, setGuideModalGameId] = useState<string | null>(null);
  const [selectedMatchPlayerIds, setSelectedMatchPlayerIds] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setShareUrl(`${window.location.origin}/oda/${room.code}`);
    }
  }, [room.code]);

  useEffect(() => {
    if (!confirmTransferId) {
      return;
    }
    const timer = setTimeout(() => {
      setConfirmTransferId(null);
    }, 4000);
    return () => clearTimeout(timer);
  }, [confirmTransferId]);

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId);
  const isHost = room.hostPlayerId === currentPlayerId;
  const selectedGame = room.availableGames.find((g) => g.id === room.selectedGameId);
  const selectedVisual = getGameVisualMeta(room.selectedGameId);
  const filteredGames = (
    activeFilter === 'all'
      ? [...room.availableGames]
      : room.availableGames.filter((g) => getGameFilterGroup(g.id) === activeFilter)
  ).sort((a, b) => getGameDisplayRank(a.id) - getGameDisplayRank(b.id));

  const connectedPlayers = room.players.filter((p) => p.isConnected);
  const minPlayers = selectedGame?.minPlayers ?? 2;
  const maxPlayers = selectedGame?.maxPlayers ?? room.maxPlayers;
  const unreadyNonHosts = connectedPlayers.filter((p) => !p.isHost && !p.isReady);

  const isSpyGame = room.selectedGameId === SPY_GAME_ID;
  const spySettings = parseSpySettings(room.gameSettings);
  const canSelectTwoSpies = connectedPlayers.length >= 9;
  const isBluffGame = room.selectedGameId === BLUFF_GAME_ID;
  const bluffSettings = parseBluffSettings(room.gameSettings);
  const isDrawGame = room.selectedGameId === DRAW_GAME_ID;
  const drawSettings = parseDrawSettings(room.gameSettings);
  const isMafiaGame = room.selectedGameId === MAFIA_GAME_ID;
  const mafiaSettings = parseMafiaSettings(room.gameSettings);
  const isWordChainGame = room.selectedGameId === WORD_CHAIN_GAME_ID;
  const wordChainSettings = parseWordChainSettings(room.gameSettings);
  const isTelephoneGame = room.selectedGameId === TELEPHONE_GAME_ID;
  const telephoneSettings = parseTelephoneSettings(room.gameSettings);
  const [customDrawInput, setCustomDrawInput] = useState(
    String(telephoneSettings.drawDurationSeconds),
  );

  useEffect(() => {
    setCustomDrawInput(String(telephoneSettings.drawDurationSeconds));
  }, [telephoneSettings.drawDurationSeconds]);

  const parsedCustomDraw = Number(customDrawInput.trim());
  const isCustomDrawValid =
    customDrawInput.trim().length > 0 &&
    Number.isInteger(parsedCustomDraw) &&
    parsedCustomDraw >= TELEPHONE_MIN_DRAW_DURATION_SECONDS &&
    parsedCustomDraw <= TELEPHONE_MAX_DRAW_DURATION_SECONDS;

  const isTwoPlayerMatchGame = selectedGame?.matchFormat === 'two-player-match';

  let startDisabledReason: string | null = null;
  if (connectedPlayers.length < minPlayers) {
    startDisabledReason = `En az ${minPlayers} bağlı oyuncu gerekli (${connectedPlayers.length}/${minPlayers}).`;
  } else if (!isTwoPlayerMatchGame && connectedPlayers.length > maxPlayers) {
    startDisabledReason = `Bu oyun en fazla ${maxPlayers} oyuncu destekliyor.`;
  } else if (unreadyNonHosts.length > 0) {
    startDisabledReason = `${unreadyNonHosts.length} oyuncu henüz hazır değil.`;
  } else if (isSpyGame && spySettings.spyCount === 2 && !canSelectTwoSpies) {
    startDisabledReason = '2 ajan seçeneği için en az 9 bağlı oyuncu gerekli.';
  } else if (
    isTwoPlayerMatchGame &&
    connectedPlayers.length > 2 &&
    selectedMatchPlayerIds.length === 1
  ) {
    startDisabledReason = 'Maç için 2 oyuncu seç veya seçimi temizleyip rastgele başlat.';
  }

  const toggleMatchPlayer = (id: string) => {
    setSelectedMatchPlayerIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 2) {
        return [prev[1]!, id];
      }
      return [...prev, id];
    });
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API kısıtlıysa sessiz geç
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API kısıtlıysa sessiz geç
    }
  };

  const handleShareLink = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Vopika — Oda ${room.code}`,
          text: `${room.code} kodlu Vopika odasına katıl!`,
          url: shareUrl,
        });
        return;
      } catch {
        // Kullanıcı paylaşımı iptal ettiyse veya başarısızsa panoya kopyala
      }
    }
    await handleCopyLink();
  };

  const updateSpyField = (patch: Partial<SpyGameSettings>) => {
    void onUpdateGameSettings({
      ...spySettings,
      ...patch,
    });
  };

  const updateBluffField = (patch: Partial<BluffGameSettings>) => {
    void onUpdateGameSettings({
      ...bluffSettings,
      ...patch,
    });
  };

  const updateDrawField = (patch: Partial<DrawGameSettings>) => {
    void onUpdateGameSettings({
      ...drawSettings,
      ...patch,
    });
  };

  const updateMafiaField = (patch: Partial<MafiaGameSettings>) => {
    void onUpdateGameSettings({
      ...mafiaSettings,
      ...patch,
    });
  };

  const updateWordChainField = (patch: Partial<WordChainSettings>) => {
    void onUpdateGameSettings({
      ...wordChainSettings,
      ...patch,
    });
  };

  const updateTelephoneField = (patch: Partial<TelephoneGameSettings>) => {
    void onUpdateGameSettings({
      ...telephoneSettings,
      ...patch,
    });
  };

  const handleStepTelephoneDrawDuration = (delta: number) => {
    const next = Math.min(
      TELEPHONE_MAX_DRAW_DURATION_SECONDS,
      Math.max(TELEPHONE_MIN_DRAW_DURATION_SECONDS, telephoneSettings.drawDurationSeconds + delta),
    );
    if (next !== telephoneSettings.drawDurationSeconds) {
      updateTelephoneField({ drawDurationSeconds: next });
    }
  };

  const handleApplyCustomDrawDuration = () => {
    if (!isCustomDrawValid || parsedCustomDraw === telephoneSettings.drawDurationSeconds) {
      return;
    }
    updateTelephoneField({ drawDurationSeconds: parsedCustomDraw });
  };

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* Üst Bölüm: Oda Kodu/Davet (Sol) + Oyuncular, Hazır & Renk Seçici (Sağ) */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Oda Kodu, Davet Bağlantısı, QR ve Çıkış */}
        <section className="party-card party-fade-up relative flex flex-col justify-between gap-5 overflow-hidden p-5 sm:p-6 xl:col-span-4">
          <div className="relative flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2.5">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-amber-200">
                  Oda Kodu
                </span>
                <div className="flex items-center gap-2">
                  {Array.from(room.code).map((digit, i) => (
                    <span
                      key={i}
                      className="flex h-12 w-11 items-center justify-center rounded-2xl border border-white/15 bg-[#05143B] font-display text-2xl font-bold text-amber-300 shadow-inner shadow-black/40 transition duration-200 hover:scale-105 hover:border-amber-300/60 sm:h-14 sm:w-12 sm:text-3xl"
                    >
                      {digit}
                    </span>
                  ))}
                </div>
              </div>

              <div className={`${showQrOnMobile ? 'flex' : 'hidden'} shrink-0 sm:flex`}>
                <RoomQrCode url={shareUrl} size={96} />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-indigo-400/25 bg-[#05143B]/90 px-3 text-xs font-bold text-slate-100 transition hover:border-amber-400/50 active:scale-[0.98]"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Kod Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-amber-300" />
                    Kodu Kopyala
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex min-h-11 flex-[1.1] items-center justify-center gap-1.5 rounded-xl border border-purple-400/35 bg-purple-500/20 px-3 text-xs font-bold text-purple-100 transition hover:bg-purple-500/30 active:scale-[0.98]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Kopyalandı!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-pink-300" />
                    Linki Kopyala
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleShareLink()}
                aria-label="Oda davetini paylaş"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-[0.98]"
              >
                <Share2 className="h-4 w-4" />
                Paylaş
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowQrOnMobile((prev) => !prev)}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-xl border border-indigo-400/20 bg-indigo-950/60 px-3.5 text-xs font-semibold text-indigo-200 sm:hidden"
            >
              <QrCode className="h-3.5 w-3.5 text-amber-300" />
              {showQrOnMobile ? 'QR Kodu Gizle' : 'QR Kodu Göster'}
            </button>
          </div>

          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onLeaveRoom()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-indigo-400/20 bg-[#05143B]/80 px-4 text-xs font-bold text-indigo-200/85 transition hover:border-rose-400/45 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Odadan Ayrıl
          </button>
        </section>

        {/* Oyuncular Paneli: Yanında Hazır Butonu, Renk Seçimi ve Host Devri */}
        <section className="party-card party-fade-up flex flex-col gap-3.5 p-5 sm:p-6 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-300" />
              <h2 className="font-display text-lg font-bold text-white">Oyuncular</h2>
              <span className="text-xs text-indigo-200/65">
                {currentPlayer ? '• Rengini kartından seçebilirsin' : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isHost && onAddDevBot ? (
                <>
                  {selectedGame && room.players.length < selectedGame.minPlayers ? (
                    <button
                      type="button"
                      disabled={isActionPending || room.players.length >= room.maxPlayers}
                      onClick={() =>
                        void onAddDevBot(
                          Math.min(
                            selectedGame.minPlayers - room.players.length,
                            room.maxPlayers - room.players.length,
                          ),
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      Botlarla Doldur (+{selectedGame.minPlayers - room.players.length})
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={isActionPending || room.players.length >= room.maxPlayers}
                    onClick={() => void onAddDevBot(1)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
                  >
                    <Bot className="h-3.5 w-3.5" />+ Bot Ekle
                  </button>
                  {onRemoveDevBots && room.players.some((p) => p.isBot) ? (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() => void onRemoveDevBots()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Botları Çıkar
                    </button>
                  ) : null}
                </>
              ) : null}
              <span className="rounded-full border border-indigo-400/25 bg-[#05143B] px-3 py-1 text-xs font-extrabold text-amber-300">
                {room.players.length} / {room.maxPlayers} Oyuncu
              </span>
            </div>
          </div>

          {room.players.some((p) => p.isBot) ? (
            <p className="rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-100">
              Botlar seçtiğin oyunda otomatik hamle yapar. İstediğin zaman tek tek veya topluca
              çıkarabilirsin.
            </p>
          ) : null}

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#05143B]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF9500] to-[#FF5E00] transition-all duration-500"
              style={{ width: `${Math.min(100, (room.players.length / room.maxPlayers) * 100)}%` }}
            />
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {room.players.map((player) => {
              const isSelf = player.id === currentPlayerId;
              const colorTheme = PLAYER_COLOR_THEMES[player.color] ?? PLAYER_COLOR_THEMES.amber;
              const isTransferArmed = confirmTransferId === player.id;

              return (
                <li
                  key={player.id}
                  className={`flex flex-col gap-3 rounded-2xl border p-3.5 transition-all duration-300 ${
                    isSelf
                      ? `${colorTheme.cardBorder} ${colorTheme.cardBg} shadow-lg ${colorTheme.glow}`
                      : 'border-indigo-400/15 bg-[#05143B]/85 hover:border-indigo-300/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <PlayerBadge
                      playerId={player.id}
                      nickname={player.nickname}
                      avatar={player.avatar}
                      color={player.color}
                      size="md"
                      isHost={player.isHost}
                      isSelf={isSelf}
                      isConnected={player.isConnected}
                      isBot={player.isBot}
                      subtitle={
                        !player.isConnected
                          ? undefined
                          : player.isHost
                            ? `Oda Kurucusu • ${colorTheme.label}`
                            : player.isReady
                              ? 'Hazır ✓'
                              : 'Hazır Değil'
                      }
                      className="min-w-0 flex-1"
                    />

                    {/* Sağ Taraf Aksiyonları: Kendi Satırında Hazır Butonu veya Host Kontrolleri */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isSelf && !player.isHost ? (
                        <button
                          type="button"
                          disabled={isActionPending}
                          onClick={() => void onToggleReady(!player.isReady)}
                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition-all duration-200 active:scale-95 disabled:opacity-50 ${
                            player.isReady
                              ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                              : 'party-glow-pulse bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-md shadow-emerald-500/30 hover:brightness-110'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{player.isReady ? 'Hazır ✓' : 'Hazırım!'}</span>
                        </button>
                      ) : null}

                      {isHost && !isSelf ? (
                        <>
                          {player.isConnected ? (
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => {
                                if (!isTransferArmed) {
                                  setConfirmTransferId(player.id);
                                  return;
                                }
                                setConfirmTransferId(null);
                                void onTransferHost(player.id);
                              }}
                              title={
                                isTransferArmed
                                  ? 'Hostluğu devretmek için tekrar tıkla'
                                  : `Hostluğu ${player.nickname} oyuncusuna devret`
                              }
                              className={`inline-flex h-9 items-center justify-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-all disabled:opacity-50 ${
                                isTransferArmed
                                  ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-md shadow-amber-500/30'
                                  : 'border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                              }`}
                            >
                              <Crown className="h-3.5 w-3.5" />
                              <span>{isTransferArmed ? 'Devret?' : 'Host Yap'}</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={isActionPending}
                            onClick={() => void onKickPlayer(player.id)}
                            title={`${player.nickname} oyuncusunu at`}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Kendi Avatar ve Renk Seçicisi */}
          {currentPlayer ? (
            <AppearancePicker
              avatar={currentPlayer.avatar}
              color={currentPlayer.color}
              nicknamePreview={currentPlayer.nickname}
              takenColors={
                new Set(room.players.filter((p) => p.id !== currentPlayerId).map((p) => p.color))
              }
              disabled={isActionPending}
              collapsible
              defaultOpen={false}
              onChangeAvatar={(avatar) => {
                saveAppearancePreference({ avatar });
                if (onSelectAppearance) {
                  void onSelectAppearance({ avatar });
                }
              }}
              onChangeColor={(color) => {
                saveAppearancePreference({ color });
                if (onSelectAppearance) {
                  void onSelectAppearance({ color });
                } else {
                  void onSelectColor(color);
                }
              }}
            />
          ) : null}
        </section>
      </div>

      {/* Oyun Modu Seçici (Tek Oyun | Turnuva) ve Host Rastgele Oyun Barı */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#071B4C]/90 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
            Oyun Modu:
          </span>
          <div
            role="group"
            aria-label="Oyun modu seçimi"
            className="inline-flex rounded-xl border border-white/15 bg-black/30 p-0.5"
          >
            <button
              type="button"
              onClick={() => setLobbyMode('single')}
              aria-pressed={lobbyMode === 'single'}
              className={`min-h-10 rounded-lg px-3.5 text-xs font-extrabold transition ${
                lobbyMode === 'single'
                  ? 'bg-amber-300 text-slate-950'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              Tek Oyun
            </button>
            <button
              type="button"
              onClick={() => setLobbyMode('tournament')}
              aria-pressed={lobbyMode === 'tournament'}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-xs font-extrabold transition ${
                lobbyMode === 'tournament'
                  ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Turnuva
            </button>
          </div>
        </div>

        {lobbyMode === 'single' && isHost && onPickRandomGame ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="random-duration-filter">
              Süre filtresi
            </label>
            <select
              id="random-duration-filter"
              value={randomDuration}
              onChange={(e) => setRandomDuration(e.target.value as GameDurationFilter)}
              className="h-11 rounded-xl border border-white/15 bg-[#0c091c] px-2.5 text-xs font-bold text-slate-100 focus:border-amber-300 focus:outline-none"
            >
              {GAME_DURATION_FILTERS.map((d) => (
                <option key={d} value={d}>
                  {GAME_DURATION_LABELS[d]}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="random-tag-filter">
              Tür filtresi
            </label>
            <select
              id="random-tag-filter"
              value={randomTag}
              onChange={(e) => setRandomTag(e.target.value as GameTag | 'any')}
              className="h-11 rounded-xl border border-white/15 bg-[#0c091c] px-2.5 text-xs font-bold text-slate-100 focus:border-amber-300 focus:outline-none"
            >
              <option value="any">Tüm Türler</option>
              {GAME_TAGS.map((tag) => (
                <option key={tag} value={tag}>
                  {GAME_TAG_LABELS[tag]}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={isActionPending || connectedPlayers.length < 2}
              onClick={() => void onPickRandomGame({ duration: randomDuration, tag: randomTag })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-violet-300/50 bg-violet-500/20 px-4 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/35 disabled:opacity-40"
            >
              <Dices className="h-4 w-4 text-amber-300" aria-hidden="true" />
              Rastgele Oyun
            </button>
          </div>
        ) : null}
      </section>

      {lobbyMode === 'tournament' && onStartTournament ? (
        <TournamentSetupPanel
          availableGames={room.availableGames}
          connectedPlayerCount={connectedPlayers.length}
          unreadyCount={unreadyNonHosts.length}
          isHost={isHost}
          isActionPending={isActionPending}
          onStartTournament={onStartTournament}
        />
      ) : null}

      {/* Seçili Oyun Kontrol Şeridi + Nasıl Oynanır (Yan Yana Komut Paneli) */}
      {lobbyMode === 'single' ? (
        <>
          <div className="grid items-stretch gap-5 xl:grid-cols-12">
            <section className="party-card flex flex-col justify-between gap-4 border-white/15 bg-gradient-to-br from-[#221a33]/95 via-[#081E52]/95 to-[#181430]/95 p-4 sm:flex-row sm:items-center sm:p-5 xl:col-span-6">
              <div className="flex items-center gap-3.5">
                <div className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#05143B] shadow-md">
                  <GameCoverImage
                    src={selectedVisual.coverImage}
                    alt={`${selectedGame?.name ?? selectedVisual.name} oyun kapağı`}
                    sizes="80px"
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-300/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                      <Gamepad2 className="h-3 w-3" />
                      Seçili Oyun
                    </span>
                    {selectedGame ? (
                      <span className="text-xs font-bold text-white/80">
                        {selectedGame.matchFormat === 'two-player-match'
                          ? '2 kişilik (3-4 kişide sırayla maç)'
                          : selectedGame.minPlayers === selectedGame.maxPlayers
                            ? `${selectedGame.minPlayers} Oyuncu`
                            : `${selectedGame.minPlayers}-${selectedGame.maxPlayers} Oyuncu`}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="truncate font-display text-lg font-bold text-white sm:text-xl">
                    {selectedGame?.name ?? selectedVisual.name}
                  </h3>
                  <p className="line-clamp-2 text-xs text-white/80">
                    {selectedGame?.description ?? selectedVisual.tagline}
                  </p>
                </div>
              </div>

              {isHost ? (
                <div className="flex shrink-0 flex-col items-stretch gap-1.5 sm:items-end">
                  <button
                    type="button"
                    disabled={isActionPending || startDisabledReason !== null}
                    onClick={() => {
                      const validPair =
                        isTwoPlayerMatchGame &&
                        connectedPlayers.length > 2 &&
                        selectedMatchPlayerIds.length === 2 &&
                        selectedMatchPlayerIds.every((id) =>
                          connectedPlayers.some((p) => p.id === id),
                        )
                          ? ([selectedMatchPlayerIds[0]!, selectedMatchPlayerIds[1]!] as [
                              string,
                              string,
                            ])
                          : undefined;
                      void onStartGame(validPair);
                    }}
                    className="party-btn-3d party-shimmer party-glow-orange inline-flex h-12 min-w-[180px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF9500] to-[#FF5E00] px-5 text-sm font-extrabold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Oyunu Başlat
                  </button>
                  {isHost && onSetProfanityFilter ? (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() =>
                        void onSetProfanityFilter(!(room.profanityFilterEnabled ?? true))
                      }
                      className={`inline-flex h-8 w-fit items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold transition ${
                        (room.profanityFilterEnabled ?? true)
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                          : 'border-white/15 bg-white/5 text-slate-300'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Küfür Filtresi: {(room.profanityFilterEnabled ?? true) ? 'Açık' : 'Kapalı'}
                    </button>
                  ) : null}
                  {startDisabledReason ? (
                    <p className="text-center text-xs font-bold text-amber-200 sm:text-right">
                      {startDisabledReason}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    {currentPlayer?.isReady
                      ? 'Hazırsın! Host bekleniyor.'
                      : 'Kartından "Hazırım!"a bas.'}
                  </span>
                </div>
              )}
            </section>

            <div className="xl:col-span-6">
              <GameHowToPlayCard
                gameId={room.selectedGameId}
                gameName={selectedGame?.name ?? selectedVisual.name}
              />
            </div>
          </div>

          {isTwoPlayerMatchGame && connectedPlayers.length > 2 ? (
            <section className="party-card flex flex-col gap-3 border-sky-400/35 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-black text-white">
                    2 Kişilik Maç Oyuncuları
                  </h3>
                  <p className="text-xs text-slate-300">
                    {isHost
                      ? '2 oyuncu seç veya boş bırak (rastgele 2 kişi seçilir). Diğerleri "İzliyor" rozetiyle izler.'
                      : 'Oda kurucusu maçı oynayacak 2 kişiyi seçer; diğer oyuncular seyirci olarak izler.'}
                  </p>
                </div>
                {isHost && selectedMatchPlayerIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSelectedMatchPlayerIds([])}
                    className="min-h-9 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 hover:bg-white/10"
                  >
                    Rastgele Bırak
                  </button>
                ) : null}
              </div>
              {isHost ? (
                <div className="flex flex-wrap gap-2">
                  {connectedPlayers.map((p) => {
                    const picked = selectedMatchPlayerIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={picked}
                        onClick={() => toggleMatchPlayer(p.id)}
                        className={`min-h-11 rounded-xl border px-3 py-1.5 text-left transition ${
                          picked
                            ? 'border-amber-300 bg-amber-400/20 text-white'
                            : 'border-white/15 bg-[#0e0b22] text-slate-200 hover:border-white/35'
                        }`}
                      >
                        <PlayerBadge
                          playerId={p.id}
                          nickname={p.nickname}
                          isSelf={p.id === currentPlayerId}
                          size="xs"
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Ajan Kim? Oyun Ayarları */}
          {isSpyGame ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
                </div>
                {!isHost ? (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Salt okunur
                  </span>
                ) : null}
              </div>

              {isHost ? (
                <div className="flex flex-col gap-3.5">
                  {/* Tur Sayısı */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Tur Sayısı</span>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((count) => (
                        <button
                          key={count}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateSpyField({ roundCount: count })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            spySettings.roundCount === count
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {count}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Soru Turu Süresi */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Soru Turu Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([3, 5, 8] as const).map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateSpyField({ questionDurationMinutes: minutes })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            spySettings.questionDurationMinutes === minutes
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {minutes} dk
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Ajan Sayısı */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Ajan Sayısı</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isActionPending}
                        onClick={() => updateSpyField({ spyCount: 1 })}
                        className={`h-11 rounded-xl border text-sm font-bold transition ${
                          spySettings.spyCount === 1
                            ? 'border-violet-500 bg-violet-600 text-white'
                            : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        1 Ajan
                      </button>
                      <button
                        type="button"
                        disabled={
                          isActionPending || (!canSelectTwoSpies && spySettings.spyCount !== 2)
                        }
                        onClick={() => updateSpyField({ spyCount: 2 })}
                        className={`h-11 rounded-xl border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                          spySettings.spyCount === 2
                            ? 'border-violet-500 bg-violet-600 text-white'
                            : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        2 Ajan (9+ kişi)
                      </button>
                    </div>
                  </div>

                  {/* Oylama Süresi */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Oylama Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([20, 30, 45] as const).map((seconds) => (
                        <button
                          key={seconds}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateSpyField({ voteDurationSeconds: seconds })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            spySettings.voteDurationSeconds === seconds
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {seconds} sn
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Tur</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {spySettings.roundCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Süre</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {spySettings.questionDurationMinutes} dk
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Ajan</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {spySettings.spyCount} Ajan
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Oylama</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {spySettings.voteDurationSeconds} sn
                    </div>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Yalan Makinesi Oyun Ayarları */}
          {isBluffGame ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
                </div>
                {!isHost ? (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Salt okunur
                  </span>
                ) : null}
              </div>

              {isHost ? (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Soru Sayısı</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([5, 7, 10] as const).map((count) => (
                        <button
                          key={count}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateBluffField({ questionCount: count })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            bluffSettings.questionCount === count
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {count} Soru
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Yazma Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([30, 45, 60] as const).map((seconds) => (
                        <button
                          key={seconds}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateBluffField({ writingDurationSeconds: seconds })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            bluffSettings.writingDurationSeconds === seconds
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {seconds} sn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Seçim Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([20, 30, 45] as const).map((seconds) => (
                        <button
                          key={seconds}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateBluffField({ selectingDurationSeconds: seconds })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            bluffSettings.selectingDurationSeconds === seconds
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {seconds} sn
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Soru Sayısı</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {bluffSettings.questionCount} Soru
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Yazma Süresi</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {bluffSettings.writingDurationSeconds} sn
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Seçim Süresi</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {bluffSettings.selectingDurationSeconds} sn
                    </div>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Çiz & Tahmin Et Oyun Ayarları */}
          {isDrawGame ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
                </div>
                {!isHost ? (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Salt okunur
                  </span>
                ) : null}
              </div>

              {isHost ? (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">
                      Tur Sayısı (Herkes 1 Kez Çizer)
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      {([1, 2, 3, 4] as const).map((count) => (
                        <button
                          key={count}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateDrawField({ roundCount: count })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            drawSettings.roundCount === count
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {count} Tur
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Çizim Süresi</span>
                    <div className="grid grid-cols-5 gap-2">
                      {([45, 60, 80, 100, 120] as const).map((seconds) => (
                        <button
                          key={seconds}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateDrawField({ drawDurationSeconds: seconds })}
                          className={`h-11 rounded-xl border text-xs font-bold transition sm:text-sm ${
                            drawSettings.drawDurationSeconds === seconds
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {seconds} sn
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Tur Sayısı</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {drawSettings.roundCount} Tur
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Çizim Süresi</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {drawSettings.drawDurationSeconds} sn
                    </div>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Mafya / Kasaba Oyun Ayarları */}
          {isMafiaGame ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
                </div>
                {!isHost ? (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Salt okunur
                  </span>
                ) : null}
              </div>

              {isHost ? (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Tartışma Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([60, 120, 180] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateMafiaField({ discussionDurationSeconds: sec })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            mafiaSettings.discussionDurationSeconds === sec
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sec} sn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Gece Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([30, 45, 60] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateMafiaField({ nightDurationSeconds: sec })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            mafiaSettings.nightDurationSeconds === sec
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sec} sn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Oylama Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {([20, 30, 45] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateMafiaField({ votingDurationSeconds: sec })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            mafiaSettings.votingDurationSeconds === sec
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sec} sn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() =>
                        updateMafiaField({ enableSpecialRoles: !mafiaSettings.enableSpecialRoles })
                      }
                      className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        mafiaSettings.enableSpecialRoles
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      <span>Doktor & Dedektif</span>
                      <span className="mt-0.5 text-[11px] opacity-80">
                        {mafiaSettings.enableSpecialRoles ? 'Açık' : 'Kapalı'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() =>
                        updateMafiaField({ revealRoleOnDeath: !mafiaSettings.revealRoleOnDeath })
                      }
                      className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        mafiaSettings.revealRoleOnDeath
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                      }`}
                    >
                      <span>Ölünce Rolü Göster</span>
                      <span className="mt-0.5 text-[11px] opacity-80">
                        {mafiaSettings.revealRoleOnDeath ? 'Açık' : 'Kapalı'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-5">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Tartışma</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {mafiaSettings.discussionDurationSeconds} sn
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Gece</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {mafiaSettings.nightDurationSeconds} sn
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Oylama</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {mafiaSettings.votingDurationSeconds} sn
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Özel Roller</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {mafiaSettings.enableSpecialRoles ? 'Açık' : 'Kapalı'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Ölünce Rol</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {mafiaSettings.revealRoleOnDeath ? 'Açık' : 'Kapalı'}
                    </div>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Kelime Zinciri Oyun Ayarları */}
          {isWordChainGame ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
                </div>
                {!isHost ? (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Salt okunur
                  </span>
                ) : null}
              </div>

              {isHost ? (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Başlangıç Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {WORD_CHAIN_INITIAL_DURATION_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateWordChainField({ initialDurationSeconds: sec })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            wordChainSettings.initialDurationSeconds === sec
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sec} sn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Tur Sayısı</span>
                    <div className="grid grid-cols-3 gap-2">
                      {WORD_CHAIN_ROUND_COUNT_OPTIONS.map((count) => (
                        <button
                          key={count}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateWordChainField({ roundCount: count })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            wordChainSettings.roundCount === count
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {count} Tur
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => updateWordChainField({ speedUp: !wordChainSettings.speedUp })}
                    className={`flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2 text-xs font-bold transition ${
                      wordChainSettings.speedUp
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                    }`}
                  >
                    <span>Hızlanma (Her 10 kelimede -1 sn, min 7 sn)</span>
                    <span className="rounded-md bg-black/25 px-2 py-0.5 text-[11px]">
                      {wordChainSettings.speedUp ? 'Açık' : 'Kapalı'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Süre</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {wordChainSettings.initialDurationSeconds} sn
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Tur</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {wordChainSettings.roundCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Hızlanma</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {wordChainSettings.speedUp ? 'Açık' : 'Kapalı'}
                    </div>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Çizim Telefonu Oyun Ayarları */}
          {isTelephoneGame ? (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-violet-400" />
                  <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
                </div>
                {!isHost ? (
                  <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                    Salt okunur
                  </span>
                ) : null}
              </div>

              {isHost ? (
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Zincir Uzunluğu</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['short', 'medium', 'long'] as const).map((len) => (
                        <button
                          key={len}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateTelephoneField({ chainLength: len })}
                          className={`h-11 rounded-xl border text-xs font-bold transition ${
                            telephoneSettings.chainLength === len
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {CHAIN_LENGTH_LABELS[len]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-zinc-400">Yazma Süresi</span>
                    <div className="grid grid-cols-3 gap-2">
                      {TELEPHONE_WRITE_DURATION_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateTelephoneField({ writeDurationSeconds: sec })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            telephoneSettings.writeDurationSeconds === sec
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sec} sn
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-400">Çizim Süresi</span>
                      <span className="text-xs font-bold text-violet-300">
                        {formatDurationSummary(telephoneSettings.drawDurationSeconds)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {TELEPHONE_DRAW_DURATION_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => updateTelephoneField({ drawDurationSeconds: sec })}
                          className={`h-11 rounded-xl border text-sm font-bold transition ${
                            telephoneSettings.drawDurationSeconds === sec
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sec} sn
                        </button>
                      ))}
                    </div>

                    <div className="mt-1 flex flex-col gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                      <span className="text-[11px] font-medium text-zinc-400">
                        Özel Süre ({TELEPHONE_MIN_DRAW_DURATION_SECONDS}–
                        {TELEPHONE_MAX_DRAW_DURATION_SECONDS} sn)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            isActionPending ||
                            telephoneSettings.drawDurationSeconds <=
                              TELEPHONE_MIN_DRAW_DURATION_SECONDS
                          }
                          onClick={() => handleStepTelephoneDrawDuration(-15)}
                          className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-bold text-zinc-200 transition hover:border-zinc-500 disabled:opacity-40"
                        >
                          -15
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={TELEPHONE_MIN_DRAW_DURATION_SECONDS}
                          max={TELEPHONE_MAX_DRAW_DURATION_SECONDS}
                          value={customDrawInput}
                          disabled={isActionPending}
                          onChange={(e) => setCustomDrawInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyCustomDrawDuration();
                            }
                          }}
                          aria-label="Özel çizim süresi (saniye)"
                          className="h-11 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-center text-base font-bold text-white outline-none focus:border-violet-500"
                        />
                        <button
                          type="button"
                          disabled={
                            isActionPending ||
                            telephoneSettings.drawDurationSeconds >=
                              TELEPHONE_MAX_DRAW_DURATION_SECONDS
                          }
                          onClick={() => handleStepTelephoneDrawDuration(15)}
                          className="h-10 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-bold text-zinc-200 transition hover:border-zinc-500 disabled:opacity-40"
                        >
                          +15
                        </button>
                        <button
                          type="button"
                          disabled={
                            isActionPending ||
                            !isCustomDrawValid ||
                            parsedCustomDraw === telephoneSettings.drawDurationSeconds
                          }
                          onClick={handleApplyCustomDrawDuration}
                          className="h-10 rounded-lg bg-violet-600 px-3 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-40"
                        >
                          Uygula
                        </button>
                      </div>
                      {customDrawInput.trim().length > 0 && !isCustomDrawValid ? (
                        <span className="text-[11px] font-medium text-rose-400">
                          Süre {TELEPHONE_MIN_DRAW_DURATION_SECONDS} ile{' '}
                          {TELEPHONE_MAX_DRAW_DURATION_SECONDS} arasında tam sayı olmalıdır.
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Zincir</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {CHAIN_LENGTH_LABELS[telephoneSettings.chainLength]}
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Yazma</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {telephoneSettings.writeDurationSeconds} sn
                    </div>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                    <div className="text-[11px] text-zinc-400">Çizim</div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {formatDurationSummary(telephoneSettings.drawDurationSeconds)}
                    </div>
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* 20 Parti Oyunu Ayarları */}
          <PartyGameSettingsPanel
            gameId={room.selectedGameId}
            rawSettings={room.gameSettings}
            isHost={isHost}
            isActionPending={isActionPending}
            onUpdateGameSettings={onUpdateGameSettings}
          />

          {/* Krallıkların Savaşı — Her Oyuncunun Bağımsız Krallık Seçimi (Takım Renkleri Ayrı Kalır) */}
          {room.selectedGameId === KINGDOM_WAR_GAME_ID && onSelectKingdom ? (
            <section className="party-card flex flex-col gap-3.5 border-emerald-400/35 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-white">Krallık Seçimi</h2>
                </div>
                <span className="rounded-md bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
                  Aynı krallığı birden çok oyuncu seçebilir · Takım renkleri ayrıdır
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                {KINGDOM_WAR_KINGDOM_IDS.map((kId) => {
                  const spec = KINGDOM_WAR_KINGDOM_SPECS[kId];
                  const myPlayer = room.players.find((p) => p.id === currentPlayerId);
                  const isMine = (myPlayer?.kingdomId ?? 'merchant') === kId;
                  const pickers = room.players.filter((p) => (p.kingdomId ?? 'merchant') === kId);

                  return (
                    <button
                      key={kId}
                      type="button"
                      disabled={isActionPending}
                      aria-pressed={isMine}
                      onClick={() => void onSelectKingdom(kId)}
                      className={`flex min-h-[92px] flex-col justify-between gap-2 rounded-2xl border p-3 text-left transition active:scale-[0.98] disabled:opacity-50 ${
                        isMine
                          ? 'border-amber-300 bg-gradient-to-br from-amber-400/25 via-emerald-500/15 to-[#081E52] ring-2 ring-amber-300/60'
                          : 'border-white/15 bg-white/5 hover:border-white/35 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display text-sm font-black text-white">
                          {spec.emoji} {spec.name}
                        </span>
                        {isMine ? (
                          <span className="rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                            Seçili
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] font-semibold leading-snug text-emerald-100/90">
                        {spec.bonusSummary}
                      </p>
                      {pickers.length > 0 ? (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {pickers.map((p) => (
                            <span
                              key={p.id}
                              className="rounded-md bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-200"
                            >
                              {p.nickname}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Oyun Seçimi — Tam Genişlik 4'lü Sıra */}
          <section className="party-card flex flex-col gap-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-xl font-bold text-white">Oyun Seçimi</h2>
                <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-extrabold text-amber-200">
                  {filteredGames.length} Oyun
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {GAME_FILTER_TABS.map((tab) => {
                  const isTabSelected = activeFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveFilter(tab.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-extrabold transition duration-150 ${
                        isTabSelected
                          ? 'border-amber-200 bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 shadow-sm shadow-amber-400/25'
                          : 'border-white/15 bg-[#120f24] text-slate-200 hover:border-white/30 hover:bg-[#1a1632]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredGames.map((game) => {
                const isSelected = game.id === room.selectedGameId;
                const visual = getGameVisualMeta(game.id);
                return (
                  <div key={game.id} className="relative flex flex-col">
                    <button
                      type="button"
                      disabled={!isHost || isActionPending}
                      onClick={() => void onSelectGame(game.id)}
                      className={`group flex flex-1 flex-col overflow-hidden rounded-2xl border text-left transition-[transform,border-color] duration-200 ${
                        isSelected
                          ? 'border-amber-300 bg-gradient-to-b from-[#2a2146] to-[#17132c] text-white shadow-xl shadow-amber-400/15 ring-2 ring-amber-300/50'
                          : 'party-card-interactive border-white/10 bg-[#081E52]/95 text-slate-100 hover:border-amber-300/50'
                      } disabled:cursor-default`}
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-xl border-b border-white/10 bg-[#05143B] shadow-inner">
                        <GameCoverImage
                          src={visual.coverImage}
                          alt={`${game.name} oyun kapağı`}
                          sizes="(max-width: 640px) 46vw, (max-width: 1024px) 32vw, 240px"
                          loading="lazy"
                          className="object-cover transition duration-300 group-hover:scale-105"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081E52] via-transparent to-transparent" />
                        <span
                          className={`absolute left-2.5 top-2.5 rounded-full border bg-[#100d20]/90 px-2 py-0.5 text-[10px] font-bold ${visual.badgeClass}`}
                        >
                          {visual.category}
                        </span>
                        {isSelected ? (
                          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 shadow-md">
                            <Check className="h-3 w-3 stroke-[3]" />
                            Seçili
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3.5 pt-1.5">
                        <div className="flex flex-col gap-1">
                          <span className="truncate font-display text-base font-bold text-white">
                            {game.name}
                          </span>
                          <p className="line-clamp-2 text-[11px] leading-snug text-indigo-200/75">
                            {game.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] font-bold text-indigo-200/80">
                          <span>
                            {game.matchFormat === 'two-player-match'
                              ? '2 kişilik (3-4 kişide sırayla maç)'
                              : game.minPlayers === game.maxPlayers
                                ? `${game.minPlayers} kişi`
                                : `${game.minPlayers}-${game.maxPlayers} kişi`}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-amber-300" />
                            {visual.estimatedDuration}
                          </span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGuideModalGameId(game.id)}
                      title={`${game.name} nasıl oynanır?`}
                      aria-label={`${game.name} nasıl oynanır?`}
                      className="absolute right-2.5 top-2.5 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/60 bg-[#05143B]/95 text-amber-300 shadow-lg transition hover:scale-110 hover:bg-amber-400 hover:text-slate-950"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : null}

      {guideModalGameId ? (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setGuideModalGameId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="relative w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setGuideModalGameId(null)}
              aria-label="Kapat"
              className="absolute -top-3 right-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#081E52] text-white shadow-lg hover:bg-rose-500"
            >
              <X className="h-4 w-4" />
            </button>
            <GameHowToPlayCard
              gameId={guideModalGameId}
              gameName={getGameVisualMeta(guideModalGameId).name}
              compact
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
