'use client';

import {
  CLIENT_EVENTS,
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  type CreateOrJoinRoomAckData,
} from '@parti/shared';
import {
  AlertTriangle,
  Clock,
  Gamepad2,
  HelpCircle,
  Palette,
  Play,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Type,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { GameHowToPlayCard } from '../components/GameHowToPlayCard';
import { JoinRoomCard } from '../components/JoinRoomCard';
import { useConnectionState } from '../hooks/useRoom';
import {
  GAME_FILTER_TABS,
  HOME_FEATURED_GAMES,
  getGameFilterGroup,
  getGameVisualMeta,
  type GameFilterGroup,
} from '../lib/gameCatalog';
import { saveRoomSession, withDevSlotQuery } from '../lib/sessionStorage';
import { emitWithAck } from '../lib/socket';

export default function HomePage() {
  const router = useRouter();
  const { status, isWakingUp, hasTimedOut, configError, mixedContentWarning, retryNow } =
    useConnectionState();

  const [createNickname, setCreateNickname] = useState('');
  const [selectedPreGameId, setSelectedPreGameId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<GameFilterGroup>('all');
  const [guideModalGameId, setGuideModalGameId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  const roomSectionRef = useRef<HTMLElement | null>(null);
  const gamesSectionRef = useRef<HTMLElement | null>(null);
  const createInputRef = useRef<HTMLInputElement | null>(null);

  const isConnected = status === 'connected' && !configError;
  const selectedPreGame = selectedPreGameId ? getGameVisualMeta(selectedPreGameId) : null;
  const filteredGames =
    activeFilter === 'all'
      ? HOME_FEATURED_GAMES
      : HOME_FEATURED_GAMES.filter((g) => getGameFilterGroup(g.id) === activeFilter);

  const scrollToRoomsAndFocusCreate = (gameId?: string) => {
    if (gameId) {
      setSelectedPreGameId(gameId);
    }
    roomSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      createInputRef.current?.focus();
    }, 280);
  };

  const scrollToGames = () => {
    gamesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCreateRoom = async (event: FormEvent) => {
    event.preventDefault();
    if (!isConnected) {
      return;
    }
    setCreateError(null);
    setIsCreating(true);
    try {
      const res = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_CREATE, {
        nickname: createNickname.trim(),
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
      router.push(withDevSlotQuery(`/oda/${res.data.roomCode}`));
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async (roomCode: string, nickname: string) => {
    if (!isConnected) {
      return;
    }
    setJoinError(null);
    setIsJoining(true);
    try {
      const res = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname,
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
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="mt-3 font-display text-xl font-bold text-rose-100">
          Uygulama Yapılandırma Hatası
        </h1>
        <p className="mt-2 text-sm text-rose-200">{configError}</p>
        <p className="mt-2 text-xs text-rose-300/80">
          Üretim ortamında <code>NEXT_PUBLIC_SERVER_URL</code> ortam değişkeninin oyun sunucusunun{' '}
          <code>https://...</code> adresine ayarlanması gerekir.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10 pb-12">
      {/* Uyarılar ve Soğuk Başlatma Durumu */}
      {mixedContentWarning || !isConnected ? (
        <div className="flex flex-col gap-3">
          {mixedContentWarning ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{mixedContentWarning}</span>
            </div>
          ) : null}

          {!isConnected ? (
            <div
              role="status"
              className="flex flex-col gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-sm text-amber-100 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-center gap-2">
                  <RefreshCw
                    className={`h-4 w-4 shrink-0 text-amber-300 ${hasTimedOut ? '' : 'animate-spin'}`}
                  />
                  <span className="font-bold">
                    {hasTimedOut
                      ? 'Sunucuya ulaşılamadı.'
                      : isWakingUp
                        ? 'Sunucu uyanıyor, 30-60 saniye sürebilir…'
                        : 'Oyun sunucusuna bağlanılıyor…'}
                  </span>
                </div>
                {!hasTimedOut ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-950">
                    <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-amber-400 to-pink-500" />
                  </div>
                ) : null}
              </div>

              {isWakingUp || hasTimedOut || status === 'disconnected' ? (
                <button
                  type="button"
                  onClick={retryNow}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Tekrar Dene
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 1. HERO ALANI */}
      <section className="party-fade-up relative overflow-hidden rounded-[2rem] border border-white/35 bg-gradient-to-br from-indigo-500/45 via-fuchsia-500/35 to-amber-400/30 p-6 shadow-2xl shadow-indigo-950/35 backdrop-blur-xl sm:p-10">
        <div
          aria-hidden="true"
          className="party-aurora pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-amber-300/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="party-aurora-delayed pointer-events-none absolute -bottom-16 left-10 h-64 w-64 rounded-full bg-cyan-300/30 blur-3xl"
        />

        <div className="relative grid items-center gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-5 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-300/60 bg-amber-300/20 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm">
                <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-200" />
                {HOME_FEATURED_GAMES.length} Parti Oyunu
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/45 bg-cyan-400/20 px-3 py-1.5 text-xs font-bold text-white">
                ⚡ 5 Saniyede Başla • Kayıt Yok
              </span>
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.06] tracking-tight text-white drop-shadow-sm sm:text-5xl xl:text-6xl">
              Arkadaşlarını topla,{' '}
              <span className="bg-gradient-to-r from-amber-200 via-yellow-300 to-pink-200 bg-clip-text text-transparent">
                eğlenceyi başlat!
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base">
              4 haneli oda kodunu paylaş, herkes kendi telefonundan bağlansın. Çizim, harita, göz
              kararı, blöf, kelime ve gizli rol oyunları tek canlı masada!
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToRoomsAndFocusCreate()}
                className="party-btn-3d party-shimmer party-glow-orange inline-flex h-13 min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-6 text-base font-extrabold text-slate-950 transition hover:brightness-110"
              >
                <PlusCircle className="h-5 w-5" />
                Oda Oluştur
              </button>

              <button
                type="button"
                onClick={scrollToGames}
                className="party-btn-3d inline-flex h-13 min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-white/40 bg-white/20 px-6 text-base font-extrabold text-white backdrop-blur transition hover:bg-white/30"
              >
                <Play className="h-5 w-5 fill-current text-amber-200" />
                {HOME_FEATURED_GAMES.length} Oyunu Keşfet
              </button>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="party-float relative mx-auto max-w-[400px] overflow-hidden rounded-3xl border-2 border-white/35 bg-white/10 p-1.5 shadow-2xl backdrop-blur-md">
              <img
                src="/images/hero-party.jpg"
                alt="Parti Kutusu 3D oyun zarları, kartlar ve oyun kumandası"
                className="aspect-[4/3] w-full rounded-2xl object-cover"
              />
              <div className="pointer-events-none absolute inset-1.5 rounded-2xl bg-gradient-to-t from-indigo-950/45 via-transparent to-transparent" />
            </div>
          </div>
        </div>

        {/* Canlı Kayar Oyun Kapakları Şeridi */}
        <div className="relative mt-7 overflow-hidden rounded-2xl border border-white/25 bg-black/15 py-2.5 backdrop-blur-md">
          <div className="party-marquee-track gap-3 px-3">
            {[...HOME_FEATURED_GAMES.slice(0, 12), ...HOME_FEATURED_GAMES.slice(0, 12)].map(
              (g, idx) => (
                <button
                  key={`${g.id}-${idx}`}
                  type="button"
                  onClick={() => scrollToRoomsAndFocusCreate(g.id)}
                  className="group flex shrink-0 items-center gap-2.5 rounded-xl border border-white/25 bg-white/10 pr-3 transition hover:border-amber-300/70 hover:bg-white/20"
                >
                  <img
                    src={g.coverImage}
                    alt={g.name}
                    className="h-10 w-16 rounded-l-xl object-cover"
                  />
                  <span className="text-xs font-extrabold text-white group-hover:text-amber-200">
                    {g.name}
                  </span>
                </button>
              ),
            )}
          </div>
        </div>
      </section>

      {/* 2. ODA SİSTEMİ (İKİ AYRI CANLI KART) */}
      <section ref={roomSectionRef} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white drop-shadow-sm sm:text-3xl">
              Masaya Otur veya Kur
            </h2>
            <p className="text-xs text-white/80 sm:text-sm">
              Yeni bir parti başlat ya da arkadaşının 4 haneli koduyla hemen katıl.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Oda Oluştur Kartı (Sıcak Turuncu / Amber Vurgulu) */}
          <form
            onSubmit={handleCreateRoom}
            className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border border-amber-300/45 bg-gradient-to-br from-amber-500/20 via-[#221c5e]/80 to-pink-500/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_22px_50px_-14px_rgba(12,8,48,0.45)] backdrop-blur-xl"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-amber-400/30 blur-2xl"
            />

            <div className="relative flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-orange-400 to-pink-500 text-slate-950 shadow-lg shadow-orange-500/35 ring-2 ring-white/30">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Oda Oluştur</h3>
                  <p className="text-xs text-amber-100/85">
                    Benzersiz 4 haneli kod al, host olarak oyunları yönet.
                  </p>
                </div>
              </div>

              {selectedPreGame ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/60 bg-amber-300/20 px-3.5 py-2.5 text-xs font-extrabold text-white">
                  <span>Seçili başlangıç oyunu: {selectedPreGame.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedPreGameId(null)}
                    aria-label="Oyun seçimini temizle"
                    className="rounded-lg p-1 text-white/85 hover:bg-white/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-100/85">
                  Takma Ad ({MIN_NICKNAME_LENGTH}-{MAX_NICKNAME_LENGTH} karakter)
                </span>
                <input
                  ref={createInputRef}
                  type="text"
                  minLength={MIN_NICKNAME_LENGTH}
                  maxLength={MAX_NICKNAME_LENGTH}
                  required
                  value={createNickname}
                  onChange={(e) => setCreateNickname(e.target.value)}
                  placeholder="Örn. Ece"
                  className="h-14 rounded-2xl border border-white/25 bg-white/15 px-4 text-base font-semibold text-white placeholder:text-white/50 focus:border-amber-300 focus:bg-white/20 focus:outline-none focus:ring-2 focus:ring-amber-300/35"
                />
              </label>

              {createError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-400/50 bg-rose-500/25 px-4 py-3 text-sm font-medium text-white"
                >
                  {createError}
                </div>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={
                !isConnected || isCreating || createNickname.trim().length < MIN_NICKNAME_LENGTH
              }
              className="party-btn-3d party-glow-orange inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-5 text-base font-extrabold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PlusCircle className="h-5 w-5" />
              <span>{isCreating ? 'Oda Kuruluyor...' : 'Oda Oluştur'}</span>
            </button>
          </form>

          {/* Odaya Katıl Kartı */}
          <JoinRoomCard
            isDisabled={!isConnected}
            isSubmitting={isJoining}
            errorMessage={joinError}
            onSubmit={handleJoinRoom}
          />
        </div>
      </section>

      {/* Kategori Hızlı Vitrin Şeridi */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            {
              group: 'bluff' as const,
              title: 'Blöf & Gizli Rol',
              subtitle: 'Ajan Kim?, Mafya, Kimim Ben?',
              gradient: 'from-rose-500/30 to-orange-500/30 border-rose-300/40',
              icon: <ShieldAlert className="h-5 w-5 text-rose-200" />,
            },
            {
              group: 'draw' as const,
              title: 'Çizim & Telefon',
              subtitle: 'Çiz & Tahmin, Çizim Telefonu',
              gradient: 'from-pink-500/30 to-fuchsia-500/30 border-pink-300/40',
              icon: <Palette className="h-5 w-5 text-pink-200" />,
            },
            {
              group: 'word' as const,
              title: 'Kelime, Harita & Bilgi',
              subtitle: 'Nerede?, Emojice, Bomba, Sırala',
              gradient: 'from-emerald-400/25 to-cyan-500/30 border-emerald-300/40',
              icon: <Type className="h-5 w-5 text-emerald-200" />,
            },
            {
              group: 'realtime' as const,
              title: 'Refleks & Göz Kararı',
              subtitle: 'Göz Kararı, Dakik, Tek Kart',
              gradient: 'from-sky-400/30 to-indigo-500/30 border-cyan-300/40',
              icon: <Zap className="h-5 w-5 text-cyan-200" />,
            },
          ] as const
        ).map((tile) => (
          <button
            key={tile.group}
            type="button"
            onClick={() => {
              setActiveFilter(tile.group);
              scrollToGames();
            }}
            className={`group flex items-center gap-3 rounded-2xl border bg-gradient-to-br p-3.5 text-left shadow-lg backdrop-blur-md transition duration-200 hover:-translate-y-1 hover:brightness-110 ${tile.gradient}`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              {tile.icon}
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold text-white">{tile.title}</div>
              <div className="truncate text-[11px] font-medium text-white/80">{tile.subtitle}</div>
            </div>
          </button>
        ))}
      </section>

      {/* 3. OYUN KEŞFETME ALANI (4'LÜ SIRA + KATEGORİ FİLTRELERİ) */}
      <section id="oyunlar" ref={gamesSectionRef} className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white drop-shadow-sm sm:text-3xl">
              Oyunları Keşfet
            </h2>
            <p className="text-xs text-white/80 sm:text-sm">
              Her birinin kendine özel kuralları ve eğlencesi olan {HOME_FEATURED_GAMES.length}{' '}
              parti oyunu.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {GAME_FILTER_TABS.map((tab) => {
              const isSelected = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all duration-200 ${
                    isSelected
                      ? 'border-amber-200 bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 shadow-md shadow-amber-400/30'
                      : 'border-white/25 bg-white/15 text-white/90 backdrop-blur-md hover:border-white/45 hover:bg-white/20'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredGames.map((game) => (
            <article
              key={game.id}
              className={`party-card-interactive group flex flex-col overflow-hidden rounded-3xl border border-white/25 bg-[#1e1a58]/80 shadow-xl backdrop-blur-xl ${game.glowShadow}`}
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-indigo-950/60">
                <img
                  src={game.coverImage}
                  alt={game.name}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1e1a58]/90 via-transparent to-transparent" />
                <span
                  className={`absolute left-3 top-3 rounded-full border px-2.5 py-1 text-[11px] font-bold backdrop-blur-md ${game.badgeClass}`}
                >
                  {game.category}
                </span>
                <button
                  type="button"
                  onClick={() => setGuideModalGameId(game.id)}
                  title={`${game.name} nasıl oynanır?`}
                  aria-label={`${game.name} nasıl oynanır?`}
                  className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/70 bg-indigo-950/75 text-amber-200 shadow-lg backdrop-blur-md transition hover:scale-110 hover:bg-amber-300 hover:text-slate-950"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3.5 p-4 pt-2">
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-display text-lg font-bold text-white">{game.name}</h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-indigo-100/85">
                    {game.tagline}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2.5 text-[11px] font-bold text-indigo-100/85">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-amber-300" />
                      {game.playersLabel}
                    </span>
                    <span className="text-white/40">•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-pink-300" />
                      {game.estimatedDuration}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToRoomsAndFocusCreate(game.id)}
                    className={`party-btn-3d inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r ${game.accentGradient} text-xs font-extrabold text-slate-950 transition hover:brightness-110`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Bu Oyunla Oda Kur
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {guideModalGameId ? (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setGuideModalGameId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setGuideModalGameId(null)}
              aria-label="Kapat"
              className="absolute -top-3 right-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#120e2e] text-white shadow-lg hover:bg-rose-500"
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
