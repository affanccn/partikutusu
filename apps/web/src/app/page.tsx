'use client';

import {
  CLIENT_EVENTS,
  DEFAULT_PLAYER_AVATAR,
  FLAG_CAPITAL_SOLO_MODES,
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLOR_IDS,
  type CreateOrJoinRoomAckData,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Clock,
  DoorOpen,
  ExternalLink,
  Gamepad2,
  HelpCircle,
  Play,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AppearancePicker } from '../components/AppearancePicker';
import { GameCoverImage } from '../components/GameCoverImage';
import { GameHowToPlayCard } from '../components/GameHowToPlayCard';
import { JoinRoomCard } from '../components/JoinRoomCard';
import { PlayerBadge } from '../components/PlayerBadge';
import { BottomNav, type VeyloTabId } from '../components/veylo/BottomNav';
import { BottomSheet } from '../components/veylo/BottomSheet';
import { useLayoutMode } from '../components/veylo/LayoutModeContext';
import { useConnectionState } from '../hooks/useRoom';
import {
  loadHideReactions,
  loadSavedAppearance,
  saveAppearancePreference,
  saveHideReactions,
} from '../lib/appearanceStorage';
import { loadFlagCapitalBest } from '../lib/flagCapitalStorage';
import {
  GAME_FILTER_TABS,
  HOME_FEATURED_GAMES,
  getGameFilterGroup,
  getGameVisualMeta,
  type GameFilterGroup,
  type GameVisualMeta,
} from '../lib/gameCatalog';
import { readAllHigherLowerBests } from '../lib/higherLowerStorage';
import { saveRoomSession, withDevSlotQuery } from '../lib/sessionStorage';
import { emitWithAck } from '../lib/socket';

const SOLO_SHORTCUTS = [
  { href: '/yuksek-dusuk', title: 'Yüksek mi Düşük mü?', meta: 'Rekor Modu' },
  { href: '/bayrak-baskent', title: 'Bayrak & Başkent', meta: '154 Ülke' },
  { href: '/gokyuzu-parkuru', title: 'Gökyüzü Parkuru', meta: '3D Arena' },
  { href: '/backrooms', title: 'Son Kat: Backrooms', meta: '3D Kaçış' },
] as const;

export default function HomePage() {
  const router = useRouter();
  const { mode, activeHomeTab: activeTab, setActiveHomeTab: setActiveTab } = useLayoutMode();
  const isDesktop = mode === 'desktop';

  const { status, isWakingUp, hasTimedOut, configError, mixedContentWarning, retryNow } =
    useConnectionState();

  const [desktopRoomMode, setDesktopRoomMode] = useState<'create' | 'join'>('create');
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [createNickname, setCreateNickname] = useState('');
  const [avatar, setAvatar] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR);
  const [color, setColor] = useState<PlayerColorId>(PLAYER_COLOR_IDS[0]);
  const [hideReactions, setHideReactions] = useState(false);
  const [selectedPreGameId, setSelectedPreGameId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<GameFilterGroup>('all');
  const [playerCount, setPlayerCount] = useState(0);
  const [query, setQuery] = useState('');
  const [quickCode, setQuickCode] = useState('');
  const [guideModalGameId, setGuideModalGameId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [soloRecords, setSoloRecords] = useState<{
    higherLowerBest: number;
    flagCapitalBest: number;
  }>({ higherLowerBest: 0, flagCapitalBest: 0 });

  const createInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const saved = loadSavedAppearance();
    setAvatar(saved.avatar);
    setColor(saved.color);
    setHideReactions(loadHideReactions());

    const hlMap = readAllHigherLowerBests();
    const hlMax = Object.values(hlMap).reduce((acc, v) => (v > acc ? v : acc), 0);
    const fcMax = FLAG_CAPITAL_SOLO_MODES.reduce(
      (acc, m) => Math.max(acc, loadFlagCapitalBest(m)),
      0,
    );
    setSoloRecords({ higherLowerBest: hlMax, flagCapitalBest: fcMax });
  }, []);

  useEffect(() => {
    const onGoHome = () => {
      setActiveTab('home');
      setCreateSheetOpen(false);
      setGuideModalGameId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('vopika:go-home', onGoHome);
    return () => window.removeEventListener('vopika:go-home', onGoHome);
  }, [setActiveTab]);

  const isConnected = status === 'connected' && !configError;
  const selectedPreGame = selectedPreGameId ? getGameVisualMeta(selectedPreGameId) : null;

  const filteredGames = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('tr');
    return HOME_FEATURED_GAMES.filter(
      (g) =>
        (activeFilter === 'all' || getGameFilterGroup(g.id) === activeFilter) &&
        (playerCount === 0 || (g.minPlayers <= playerCount && g.maxPlayers >= playerCount)) &&
        g.name.toLocaleLowerCase('tr').includes(needle),
    );
  }, [activeFilter, playerCount, query]);

  const pickRandomGame = () => {
    const pick = filteredGames[Math.floor(Math.random() * filteredGames.length)];
    if (pick) openCreateSheet(pick.id);
  };

  const handleQuickJoin = (event: FormEvent) => {
    event.preventDefault();
    if (quickCode.length === 4) router.push(withDevSlotQuery(`/oda/${quickCode}`));
  };

  const openCreateSheet = (gameId?: string) => {
    if (gameId) {
      setSelectedPreGameId(gameId);
    }
    setCreateError(null);
    setCreateSheetOpen(true);
    setTimeout(() => {
      createInputRef.current?.focus();
    }, 180);
  };

  const handleTabChange = (next: VeyloTabId) => {
    setActiveTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateRoom = async (event: FormEvent) => {
    event.preventDefault();
    if (!isConnected) return;
    setCreateError(null);
    setIsCreating(true);
    try {
      saveAppearancePreference({ avatar, color });
      const res = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_CREATE, {
        nickname: createNickname.trim(),
        avatar,
        color,
      });
      if (!res.ok) {
        setCreateError(res.error.message);
        return;
      }

      if (selectedPreGameId) {
        await emitWithAck(CLIENT_EVENTS.LOBBY_SELECT_GAME, { gameId: selectedPreGameId });
      }

      saveRoomSession({
        roomCode: res.data.roomCode,
        playerId: res.data.playerId,
        sessionToken: res.data.sessionToken,
        nickname: createNickname.trim(),
      });
      setCreateSheetOpen(false);
      router.push(withDevSlotQuery(`/oda/${res.data.roomCode}`));
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async (
    roomCode: string,
    nickname: string,
    appearance?: { avatar: PlayerAvatarId; color: PlayerColorId },
  ) => {
    if (!isConnected) return;
    setJoinError(null);
    setIsJoining(true);
    try {
      const res = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname,
        ...(appearance ? { avatar: appearance.avatar, color: appearance.color } : {}),
      });
      if (!res.ok) {
        setJoinError(res.error.message);
        return;
      }

      saveRoomSession({
        roomCode: res.data.roomCode,
        playerId: res.data.playerId,
        sessionToken: res.data.sessionToken,
        nickname,
      });
      router.push(withDevSlotQuery(`/oda/${res.data.roomCode}`));
    } finally {
      setIsJoining(false);
    }
  };

  if (configError) {
    return (
      <div className="veylo-card mx-auto mt-6 w-full max-w-lg p-6 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="mt-3 font-display text-xl font-extrabold text-white">
          Uygulama Yapılandırma Hatası
        </h1>
        <p className="mt-2 text-sm text-[#C2D4F4]">{configError}</p>
        <p className="mt-2 text-xs text-[#89A4D6]">
          Üretim ortamında <code>NEXT_PUBLIC_SERVER_URL</code> ortam değişkeninin oyun sunucusuna
          ayarlanması gerekir.
        </p>
      </div>
    );
  }

  const renderCreateRoomForm = (focusable = false) => (
    <form onSubmit={handleCreateRoom} className="flex flex-col gap-4">
      {selectedPreGame ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#FF9500]/45 bg-[#FF9500]/15 px-3.5 py-2.5 text-xs font-extrabold text-white">
          <span>Başlangıç oyunu: {selectedPreGame.name}</span>
          <button
            type="button"
            onClick={() => setSelectedPreGameId(null)}
            aria-label="Oyun seçimini temizle"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-extrabold uppercase tracking-wider text-[#C2D4F4]">
          Takma Ad ({MIN_NICKNAME_LENGTH}-{MAX_NICKNAME_LENGTH} karakter)
        </span>
        <input
          ref={focusable ? createInputRef : undefined}
          type="text"
          minLength={MIN_NICKNAME_LENGTH}
          maxLength={MAX_NICKNAME_LENGTH}
          required
          value={createNickname}
          onChange={(e) => setCreateNickname(e.target.value)}
          placeholder="Örn. Ece"
          className="h-12 rounded-2xl border border-white/15 bg-[#05143B] px-4 text-base font-bold text-white placeholder:text-[#5F7DB8] focus:border-[#FF9500] focus:outline-none focus:ring-2 focus:ring-[#FF9500]/30"
        />
      </label>

      <AppearancePicker
        avatar={avatar}
        color={color}
        nicknamePreview={createNickname || 'Ece'}
        disabled={isCreating}
        collapsible
        defaultOpen={false}
        onChangeAvatar={(next) => {
          setAvatar(next);
          saveAppearancePreference({ avatar: next });
        }}
        onChangeColor={(next) => {
          setColor(next);
          saveAppearancePreference({ color: next });
        }}
      />

      {createError ? (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl border border-rose-400/50 bg-rose-500/20 px-4 py-3 text-sm font-semibold text-white"
        >
          {createError}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={!isConnected || isCreating || createNickname.trim().length < MIN_NICKNAME_LENGTH}
        className="veylo-btn-primary party-btn-3d inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <PlusCircle className="h-5 w-5" />
        <span>{isCreating ? 'Oda Kuruluyor...' : 'Oda Oluştur'}</span>
      </button>
    </form>
  );

  const renderGameCard = (game: GameVisualMeta, priority = false) => (
    <article
      key={game.id}
      className="veylo-card party-card-interactive flex flex-col overflow-hidden"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-white/10 bg-[#05143B]">
        <GameCoverImage
          src={game.coverImage}
          alt={`${game.name} oyun kapağı`}
          sizes={isDesktop ? '(max-width: 1024px) 30vw, 240px' : '(max-width: 640px) 46vw, 200px'}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          className="object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#081E52]/80 via-transparent to-transparent" />

        <button
          type="button"
          onClick={() => setGuideModalGameId(game.id)}
          aria-label={`${game.name} nasıl oynanır?`}
          className="absolute right-1.5 top-1.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#020B26]/75 text-white/90 backdrop-blur-sm transition active:scale-95 hover:bg-[#FF9500] hover:text-white"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
        <div className="flex flex-col gap-1">
          <h3 className="line-clamp-1 font-display text-[15px] font-extrabold leading-tight text-white">
            {game.name}
          </h3>
          <p className="line-clamp-2 text-xs leading-relaxed text-[#B7C8EA]">{game.tagline}</p>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#9FB7E4]">
            <Users className="h-3 w-3 shrink-0 text-[#FF9500]" />
            <span className="truncate">{game.playersLabel}</span>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <Clock className="h-3 w-3 shrink-0 text-[#89A4D6]" />
            <span className="truncate">{game.estimatedDuration}</span>
          </div>
        </div>

        <div className={isDesktop && game.soloHref ? 'flex gap-2' : 'flex flex-col gap-1.5'}>
          <button
            type="button"
            onClick={() => openCreateSheet(game.id)}
            className="veylo-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold text-white transition active:scale-[0.98] hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Oda Kur
          </button>
          {game.soloHref ? (
            <Link
              href={game.soloHref}
              className={`inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#05143B] px-2.5 text-[11px] font-extrabold text-[#C2D4F4] transition hover:border-[#FF9500]/50 hover:text-white ${
                isDesktop ? 'min-h-[44px] shrink-0 px-3' : 'min-h-[38px] w-full'
              }`}
            >
              Tek Kişilik
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );

  const renderFinder = () => (
    <div className="flex flex-wrap gap-2">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Oyun ara"
        aria-label="Oyun ara"
        className="h-11 min-w-0 flex-1 basis-40 rounded-xl border border-white/15 bg-[#05143B] px-3 text-base text-white placeholder:text-[#89A4D6] focus:border-[#FF9500] focus:outline-none"
      />
      <select
        value={playerCount}
        onChange={(e) => setPlayerCount(Number(e.target.value))}
        aria-label="Kaç kişisiniz?"
        className="h-11 rounded-xl border border-white/15 bg-[#05143B] px-3 text-sm font-bold text-white focus:border-[#FF9500] focus:outline-none"
      >
        <option value={0}>Kaç kişisiniz?</option>
        {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12].map((n) => (
          <option key={n} value={n}>
            {n} kişi
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={pickRandomGame}
        disabled={filteredGames.length === 0}
        className="h-11 rounded-xl border border-[#FF9500]/55 bg-[#FF9500]/15 px-3.5 text-sm font-extrabold text-white disabled:opacity-50"
      >
        Rastgele seç
      </button>
    </div>
  );

  const renderFilterBar = () => (
    <div
      className={
        isDesktop
          ? 'flex flex-wrap gap-2'
          : 'no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1'
      }
    >
      {GAME_FILTER_TABS.map((tab) => {
        const isSelected = activeFilter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id)}
            className={`inline-flex min-h-[40px] shrink-0 items-center rounded-full border px-3.5 text-xs font-extrabold transition ${
              isSelected
                ? 'border-[#FF9500] bg-gradient-to-r from-[#FF9500] to-[#FF5E00] text-white'
                : 'border-white/15 bg-[#081E52] text-[#C2D4F4] hover:border-white/30 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const renderConnectionAlerts = () =>
    mixedContentWarning ||
    (!isConnected && (isWakingUp || hasTimedOut || status === 'disconnected')) ? (
      <div className="flex flex-col gap-2.5">
        {mixedContentWarning ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[#FF9500]/45 bg-[#FF9500]/12 px-3.5 py-3 text-xs text-[#FFE0B2]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9500]" />
            <span>{mixedContentWarning}</span>
          </div>
        ) : null}

        {!isConnected && (isWakingUp || hasTimedOut || status === 'disconnected') ? (
          <div
            role="status"
            aria-live="polite"
            className="veylo-card flex flex-col gap-3 p-4 text-sm text-white sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-1 flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <RefreshCw
                  className={`h-4 w-4 shrink-0 text-[#FF9500] ${hasTimedOut ? '' : 'animate-spin'}`}
                />
                <span className="font-bold">
                  {hasTimedOut
                    ? 'Sunucuya ulaşılamadı.'
                    : isWakingUp
                      ? 'Sunucu uyanıyor, birkaç saniye sürebilir…'
                      : 'Bağlantı kesildi, yeniden bağlanılıyor…'}
                </span>
              </div>
              {!hasTimedOut ? (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#05143B]">
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#FF9500] to-[#FF5E00]" />
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={retryNow}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#FF9500]/50 bg-[#FF9500]/15 px-4 text-xs font-extrabold text-white transition hover:bg-[#FF9500]/25"
            >
              <RefreshCw className="h-4 w-4" />
              Tekrar Dene
            </button>
          </div>
        ) : null}
      </div>
    ) : null;

  const renderProfileSection = () => (
    <section className={isDesktop ? 'grid grid-cols-12 items-start gap-6' : 'flex flex-col gap-4'}>
      <div className={isDesktop ? 'col-span-7 flex flex-col gap-4' : 'flex flex-col gap-4'}>
        <div className="veylo-card flex items-center justify-between gap-3 p-4">
          <PlayerBadge
            nickname={createNickname.trim() || 'Oyuncu Profilin'}
            avatar={avatar}
            color={color}
            size="md"
            subtitle="Bu cihazda kayıtlı görünümün"
          />
        </div>

        <div className="veylo-card flex flex-col gap-3 p-4">
          <h2 className="font-display text-base font-extrabold text-white">
            Avatar ve Oyuncu Rengi
          </h2>
          <AppearancePicker
            avatar={avatar}
            color={color}
            nicknamePreview={createNickname || 'Oyuncu'}
            onChangeAvatar={(next) => {
              setAvatar(next);
              saveAppearancePreference({ avatar: next });
            }}
            onChangeColor={(next) => {
              setColor(next);
              saveAppearancePreference({ color: next });
            }}
          />
        </div>
      </div>

      <div className={isDesktop ? 'col-span-5 flex flex-col gap-4' : 'flex flex-col gap-4'}>
        <div className="veylo-card flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="font-display text-sm font-extrabold text-white">
              Oda Tepkilerini Gizle
            </div>
            <p className="text-xs text-[#C2D4F4]">
              Oyun sırasında ekranda uçan emoji tepkilerini kapat.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hideReactions}
            aria-label="Oda tepkilerini gizle"
            onClick={() => {
              const next = !hideReactions;
              setHideReactions(next);
              saveHideReactions(next);
            }}
            className={`relative inline-flex h-11 w-16 shrink-0 items-center rounded-full border p-1 transition ${
              hideReactions
                ? 'border-[#FF9500] bg-gradient-to-r from-[#FF9500] to-[#FF5E00]'
                : 'border-white/20 bg-[#05143B]'
            }`}
          >
            <span
              className={`h-8 w-8 rounded-full bg-white shadow transition-transform ${
                hideReactions ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="veylo-card flex flex-col gap-3 p-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#FF9500]" />
            <h2 className="font-display text-base font-extrabold text-white">
              Bu Cihazdaki Rekorların
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/yuksek-dusuk"
              className="flex flex-col gap-1 rounded-2xl border border-white/12 bg-[#05143B] p-3.5 transition hover:border-[#FF9500]/50"
            >
              <span className="text-[11px] font-bold text-[#9FB7E4]">Yüksek mi Düşük mü?</span>
              <span className="font-display text-2xl font-black text-white">
                {soloRecords.higherLowerBest}
              </span>
            </Link>
            <Link
              href="/bayrak-baskent"
              className="flex flex-col gap-1 rounded-2xl border border-white/12 bg-[#05143B] p-3.5 transition hover:border-[#FF9500]/50"
            >
              <span className="text-[11px] font-bold text-[#9FB7E4]">Bayrak &amp; Başkent</span>
              <span className="font-display text-2xl font-black text-white">
                {soloRecords.flagCapitalBest}
              </span>
            </Link>
          </div>
        </div>

        <div className="veylo-card flex flex-col divide-y divide-white/10 overflow-hidden">
          <Link
            href="/gizlilik"
            className="flex min-h-[52px] items-center justify-between px-4 text-sm font-bold text-white transition hover:bg-white/5"
          >
            <span className="inline-flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Gizlilik &amp; Kullanım
            </span>
            <ChevronRight className="h-4 w-4 text-[#89A4D6]" />
          </Link>
          <a
            href="https://github.com/affanccn/vopika/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[52px] items-center justify-between px-4 text-sm font-bold text-white transition hover:bg-white/5"
          >
            <span className="inline-flex items-center gap-2.5">
              <ExternalLink className="h-4 w-4 text-[#FF9500]" />
              Geri Bildirim Gönder
            </span>
            <ChevronRight className="h-4 w-4 text-[#89A4D6]" />
          </a>
          <div className="flex items-center justify-between px-4 py-3 text-xs text-[#89A4D6]">
            <span className="font-bold text-white/80">Vopika</span>
            <span>v0.1.0</span>
          </div>
        </div>
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      {renderConnectionAlerts()}

      {/* MASAÜSTÜ (PC) TASARIMI */}
      {isDesktop ? (
        <>
          {activeTab === 'home' ? (
            <div className="flex flex-col gap-8">
              <section className="grid grid-cols-12 items-start gap-6">
                {/* Sol 7 Sütun: Başlık + Tek Başına Oyna */}
                <div className="col-span-7 flex flex-col gap-5">
                  <div className="veylo-card flex flex-col gap-4 p-7">
                    <h1 className="font-display text-4xl font-black leading-[1.1] tracking-tight text-white">
                      Oda kur, kod paylaş, oyna
                    </h1>
                    <p className="max-w-xl text-base leading-relaxed text-[#C2D4F4]">
                      4 haneli oda kodunu paylaş, herkes telefonundan veya bilgisayarından anında
                      masaya katılsın.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3">
                    <h2 className="font-display text-base font-extrabold text-white">
                      Tek Başına Oyna
                    </h2>
                    <div className="grid grid-cols-2 gap-3">
                      {SOLO_SHORTCUTS.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="veylo-card party-card-interactive flex min-h-[76px] items-center justify-between gap-2 px-4 py-3.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-display text-sm font-extrabold text-white">
                              {item.title}
                            </div>
                            <div className="text-xs font-semibold text-[#9FB7E4]">{item.meta}</div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#89A4D6]" />
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sağ 5 Sütun: Doğrudan Oda Oluştur / Odaya Katıl */}
                <div className="col-span-5 flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/12 bg-[#041033]/90 p-1.5">
                    <button
                      type="button"
                      onClick={() => setDesktopRoomMode('create')}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ${
                        desktopRoomMode === 'create'
                          ? 'bg-gradient-to-r from-[#FF9500] to-[#FF5E00] text-white'
                          : 'text-[#C2D4F4] hover:text-white'
                      }`}
                    >
                      <PlusCircle className="h-4 w-4" />
                      Oda Oluştur
                    </button>
                    <button
                      type="button"
                      onClick={() => setDesktopRoomMode('join')}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ${
                        desktopRoomMode === 'join'
                          ? 'bg-gradient-to-r from-[#FF9500] to-[#FF5E00] text-white'
                          : 'text-[#C2D4F4] hover:text-white'
                      }`}
                    >
                      <DoorOpen className="h-4 w-4" />
                      Odaya Katıl
                    </button>
                  </div>

                  {desktopRoomMode === 'create' ? (
                    <div className="veylo-card p-5">{renderCreateRoomForm(false)}</div>
                  ) : (
                    <JoinRoomCard
                      isDisabled={!isConnected}
                      isSubmitting={isJoining}
                      errorMessage={joinError}
                      onSubmit={handleJoinRoom}
                    />
                  )}
                </div>
              </section>

              {/* Tüm Oyunlar 4 Sütunlu Grid */}
              <section className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-display text-2xl font-black text-white">Oyunlar</h2>
                    <span className="text-xs font-bold text-[#89A4D6]">
                      {filteredGames.length} oyun
                    </span>
                  </div>
                  {renderFilterBar()}
                </div>

                {renderFinder()}
                {filteredGames.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#C2D4F4]">
                    Bu seçime uyan oyun yok. Filtreleri değiştirip tekrar dene.
                  </p>
                ) : null}

                <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {filteredGames.map((game, idx) => renderGameCard(game, idx < 4))}
                </div>
              </section>
            </div>
          ) : null}

          {activeTab === 'games' ? (
            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="font-display text-2xl font-black text-white">Oyunlar</h1>
                  <span className="text-xs font-bold text-[#89A4D6]">
                    {filteredGames.length} oyun
                  </span>
                </div>
                {renderFilterBar()}
              </div>

              {renderFinder()}
              {filteredGames.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#C2D4F4]">
                  Bu seçime uyan oyun yok. Filtreleri değiştirip tekrar dene.
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {filteredGames.map((game) => renderGameCard(game))}
              </div>
            </section>
          ) : null}

          {activeTab === 'join' ? (
            <section className="mx-auto grid w-full max-w-4xl grid-cols-2 items-start gap-6">
              <JoinRoomCard
                isDisabled={!isConnected}
                isSubmitting={isJoining}
                errorMessage={joinError}
                onSubmit={handleJoinRoom}
              />
              <div className="veylo-card flex flex-col gap-4 p-6">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-white">Oda Oluştur</h2>
                  <p className="text-xs text-[#C2D4F4]">
                    Kendi odanı kur, 4 haneli kodu arkadaşlarınla paylaş.
                  </p>
                </div>
                {renderCreateRoomForm(false)}
              </div>
            </section>
          ) : null}

          {activeTab === 'profile' ? renderProfileSection() : null}
        </>
      ) : (
        /* TELEFON (MOBİL) TASARIMI */
        <>
          {activeTab === 'home' ? (
            <div className="flex flex-col gap-6">
              <section className="veylo-card flex flex-col gap-4 p-5">
                <div>
                  <h1 className="font-display text-2xl font-black leading-tight tracking-tight text-white">
                    Oda kur, kod paylaş, oyna
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#C2D4F4]">
                    Arkadaşlarınla 4 haneli oda kodunu paylaş, herkes telefonundan anında katılsın.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openCreateSheet()}
                  className="veylo-btn-primary party-btn-3d inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold text-white"
                >
                  <PlusCircle className="h-5 w-5 shrink-0" />
                  Oda Oluştur
                </button>

                <form onSubmit={handleQuickJoin} className="flex gap-2">
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4 haneli kod"
                    aria-label="Oda kodu"
                    className="h-[50px] min-w-0 flex-1 rounded-2xl border border-white/18 bg-[#05143B] px-4 text-center text-lg font-black text-white placeholder:text-sm placeholder:font-bold placeholder:text-[#89A4D6] focus:border-[#FF9500] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={quickCode.length !== 4}
                    className="party-btn-3d inline-flex min-h-[50px] items-center gap-2 rounded-2xl border border-white/18 bg-[#05143B] px-4 text-sm font-extrabold text-white disabled:opacity-50"
                  >
                    <DoorOpen className="h-5 w-5 shrink-0 text-[#FF9500]" />
                    Odaya Katıl
                  </button>
                </form>
              </section>

              <section className="flex flex-col gap-2.5">
                <h2 className="font-display text-base font-extrabold text-white">
                  Tek Başına Oyna
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  {SOLO_SHORTCUTS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="veylo-card party-card-interactive flex min-h-[68px] items-center justify-between gap-2 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-display text-sm font-extrabold text-white">
                          {item.title}
                        </div>
                        <div className="text-[11px] font-semibold text-[#9FB7E4]">{item.meta}</div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#89A4D6]" />
                    </Link>
                  ))}
                </div>
              </section>

              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-extrabold text-white">Oyunlar</h2>
                  <button
                    type="button"
                    onClick={() => handleTabChange('games')}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-1 text-xs font-extrabold text-[#FF9500] hover:underline"
                  >
                    Tümü ({HOME_FEATURED_GAMES.length})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {HOME_FEATURED_GAMES.slice(0, 8).map((game, idx) =>
                    renderGameCard(game, idx < 2),
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleTabChange('games')}
                  className="veylo-card inline-flex min-h-[48px] w-full items-center justify-center gap-2 text-sm font-extrabold text-white transition hover:border-[#FF9500]/55"
                >
                  <Gamepad2 className="h-4 w-4 text-[#FF9500]" />
                  Tüm Oyunları Gör ({HOME_FEATURED_GAMES.length})
                </button>
              </section>
            </div>
          ) : null}

          {activeTab === 'games' ? (
            <section className="flex flex-col gap-3.5">
              <div className="flex items-baseline justify-between">
                <h1 className="font-display text-xl font-black text-white">Oyunlar</h1>
                <span className="text-xs font-bold text-[#89A4D6]">
                  {filteredGames.length} oyun
                </span>
              </div>

              {renderFilterBar()}

              {renderFinder()}
              {filteredGames.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#C2D4F4]">
                  Bu seçime uyan oyun yok. Filtreleri değiştirip tekrar dene.
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                {filteredGames.map((game) => renderGameCard(game))}
              </div>
            </section>
          ) : null}

          {activeTab === 'join' ? (
            <section className="flex flex-col gap-4">
              <JoinRoomCard
                isDisabled={!isConnected}
                isSubmitting={isJoining}
                errorMessage={joinError}
                onSubmit={handleJoinRoom}
              />

              <div className="veylo-card flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold text-white">
                    Henüz odan yok mu?
                  </div>
                  <p className="text-xs text-[#C2D4F4]">
                    Kendi odanı kur, 4 haneli kodu arkadaşlarınla paylaş.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openCreateSheet()}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#FF9500]/55 bg-[#FF9500]/15 px-3.5 text-xs font-extrabold text-white transition hover:bg-[#FF9500]/25"
                >
                  <PlusCircle className="h-4 w-4 text-[#FF9500]" />
                  Oda Kur
                </button>
              </div>
            </section>
          ) : null}

          {activeTab === 'profile' ? renderProfileSection() : null}

          <BottomNav activeTab={activeTab} onSelectTab={handleTabChange} />
        </>
      )}

      {/* ODA OLUŞTUR PANELİ (Mobilde alttan açılır, Masaüstünde ortalı pencere) */}
      <BottomSheet
        open={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        title="Oda Oluştur"
        subtitle="4 haneli kod al, arkadaşlarını davet et"
      >
        {renderCreateRoomForm(true)}
      </BottomSheet>

      {/* NASIL OYNANIR PANELİ */}
      <BottomSheet
        open={Boolean(guideModalGameId)}
        onClose={() => setGuideModalGameId(null)}
        title={guideModalGameId ? getGameVisualMeta(guideModalGameId).name : 'Nasıl Oynanır?'}
        subtitle="Oyun kuralları"
      >
        {guideModalGameId ? (
          <GameHowToPlayCard
            gameId={guideModalGameId}
            gameName={getGameVisualMeta(guideModalGameId).name}
            compact
          />
        ) : null}
      </BottomSheet>
    </div>
  );
}
