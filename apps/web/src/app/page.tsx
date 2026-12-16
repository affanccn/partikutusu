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
  Play,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Users,
  X,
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
      <section className="party-fade-up relative overflow-hidden rounded-[2rem] border border-indigo-300/25 bg-gradient-to-br from-[#1b134d] via-[#130d35] to-[#231144] p-6 shadow-2xl shadow-indigo-950/70 sm:p-10">
        <div
          aria-hidden="true"
          className="party-aurora pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-pink-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="party-aurora-delayed pointer-events-none absolute -bottom-16 left-10 h-56 w-56 rounded-full bg-amber-500/20 blur-3xl"
        />

        <div className="relative grid items-center gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-5 md:col-span-7">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1.5 text-xs font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
              {HOME_FEATURED_GAMES.length} Parti Oyunu • Kayıt Yok • Tek Linkle Oyna
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl xl:text-6xl">
              Arkadaşlarını topla,{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-pink-400 bg-clip-text text-transparent">
                eğlenceyi başlat!
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-indigo-100/80 sm:text-base">
              4 haneli oda kodunu paylaş, herkes kendi telefonundan bağlansın. Çizim, blöf, kelime,
              refleks ve gizli rol oyunları tek masada!
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToRoomsAndFocusCreate()}
                className="party-shimmer party-glow-orange inline-flex h-13 min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 px-6 text-base font-extrabold text-slate-950 transition hover:brightness-110 active:scale-[0.98]"
              >
                <PlusCircle className="h-5 w-5" />
                Oda Oluştur
              </button>

              <button
                type="button"
                onClick={scrollToGames}
                className="inline-flex h-13 min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-indigo-300/30 bg-indigo-500/20 px-6 text-base font-bold text-white backdrop-blur transition hover:border-amber-300/40 hover:bg-indigo-500/30 active:scale-[0.98]"
              >
                <Play className="h-5 w-5 fill-current text-amber-300" />
                Hemen Oyna
              </button>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="party-float relative mx-auto max-w-[380px] overflow-hidden rounded-3xl border border-white/15 bg-[#0c0824] shadow-2xl shadow-purple-950/80">
              <img
                src="/images/hero-party.jpg"
                alt="Parti Kutusu 3D oyun zarları, kartlar ve oyun kumandası"
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09071a]/55 via-transparent to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. ODA SİSTEMİ (İKİ AYRI BÜYÜK KART) */}
      <section ref={roomSectionRef} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Masaya Otur veya Kur
            </h2>
            <p className="text-xs text-indigo-200/70 sm:text-sm">
              Yeni bir parti başlat ya da arkadaşının 4 haneli koduyla hemen katıl.
            </p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Oda Oluştur Kartı */}
          <form
            onSubmit={handleCreateRoom}
            className="party-card relative flex flex-col justify-between gap-5 overflow-hidden p-6"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-10 -top-10 h-36 w-36 rounded-full bg-orange-500/20 blur-2xl"
            />

            <div className="relative flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-orange-500/30">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Oda Oluştur</h3>
                  <p className="text-xs text-indigo-200/75">
                    Benzersiz 4 haneli kod al, host olarak oyunları yönet.
                  </p>
                </div>
              </div>

              {selectedPreGame ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2.5 text-xs font-bold text-amber-200">
                  <span>Seçili başlangıç oyunu: {selectedPreGame.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedPreGameId(null)}
                    aria-label="Oyun seçimini temizle"
                    className="rounded-lg p-1 text-amber-200/80 hover:bg-amber-400/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-200/80">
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
                  className="h-14 rounded-2xl border border-indigo-400/25 bg-[#0b0820] px-4 text-base font-semibold text-white placeholder:text-indigo-300/35 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
                />
              </label>

              {createError ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-200"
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
              className="party-glow-orange inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-pink-500 px-5 text-base font-extrabold text-slate-950 transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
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

      {/* 3. OYUN KEŞFETME ALANI (4'LÜ SIRA + KATEGORİ FİLTRELERİ) */}
      <section ref={gamesSectionRef} className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Oyunları Keşfet
            </h2>
            <p className="text-xs text-indigo-200/70 sm:text-sm">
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
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all duration-200 ${
                    isSelected
                      ? 'border-amber-300/70 bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-md shadow-amber-500/25'
                      : 'border-indigo-400/20 bg-[#120e2e]/85 text-indigo-200/80 hover:border-indigo-300/40 hover:text-white'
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
              className={`party-card-interactive group flex flex-col overflow-hidden rounded-3xl border border-indigo-400/20 bg-[#130f32]/90 shadow-xl ${game.glowShadow}`}
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0a0720]">
                <img
                  src={game.coverImage}
                  alt={game.name}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#130f32] via-transparent to-transparent" />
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
                  className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/60 bg-[#0b0820]/85 text-amber-300 shadow-lg backdrop-blur-md transition hover:scale-110 hover:bg-amber-400 hover:text-slate-950"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3.5 p-4 pt-2">
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-display text-lg font-bold text-white">{game.name}</h3>
                  <p className="line-clamp-2 text-xs leading-relaxed text-indigo-100/75">
                    {game.tagline}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-2.5 text-[11px] font-semibold text-indigo-200/80">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-amber-300" />
                      {game.playersLabel}
                    </span>
                    <span className="text-indigo-400/50">•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-pink-300" />
                      {game.estimatedDuration}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToRoomsAndFocusCreate(game.id)}
                    className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r ${game.accentGradient} text-xs font-extrabold text-slate-950 transition hover:brightness-110 active:scale-[0.98]`}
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
