'use client';

import {
  CLIENT_EVENTS,
  DEFAULT_PLAYER_AVATAR,
  HIGHER_LOWER_CATEGORIES_META,
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLOR_IDS,
  type CreateOrJoinRoomAckData,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import {
  AlertTriangle,
  ArrowUpDown,
  Clock,
  Flag,
  Gamepad2,
  HelpCircle,
  Palette,
  Play,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trophy,
  Type,
  Users,
  X,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AppearancePicker } from '../components/AppearancePicker';
import { FlagImage } from '../components/FlagImage';
import { GameCoverImage } from '../components/GameCoverImage';
import { GameHowToPlayCard } from '../components/GameHowToPlayCard';
import { JoinRoomCard } from '../components/JoinRoomCard';
import { useConnectionState } from '../hooks/useRoom';
import { loadSavedAppearance, saveAppearancePreference } from '../lib/appearanceStorage';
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
  const [createAvatar, setCreateAvatar] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR);
  const [createColor, setCreateColor] = useState<PlayerColorId>(PLAYER_COLOR_IDS[0]);
  const [selectedPreGameId, setSelectedPreGameId] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadSavedAppearance();
    setCreateAvatar(saved.avatar);
    setCreateColor(saved.color);
  }, []);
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
      saveAppearancePreference({ avatar: createAvatar, color: createColor });
      const res = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_CREATE, {
        nickname: createNickname.trim(),
        avatar: createAvatar,
        color: createColor,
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

  const handleJoinRoom = async (
    roomCode: string,
    nickname: string,
    appearance?: { avatar: PlayerAvatarId; color: PlayerColorId },
  ) => {
    if (!isConnected) {
      return;
    }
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
      {/* Uyarılar ve Soğuk Başlatma Durumu (İlk bağlanmada gereksiz uyarı flash'ı yok) */}
      {mixedContentWarning ||
      (!isConnected && (isWakingUp || hasTimedOut || status === 'disconnected')) ? (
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

          {!isConnected && (isWakingUp || hasTimedOut || status === 'disconnected') ? (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col gap-2.5 rounded-2xl border border-amber-400/35 bg-[#1b152a]/95 p-4 text-sm text-amber-100 sm:flex-row sm:items-center sm:justify-between"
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
                        ? 'Sunucu uyanıyor, birkaç saniye sürebilir…'
                        : 'Bağlantı kesildi, yeniden bağlanılıyor…'}
                  </span>
                </div>
                {!hasTimedOut ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-950">
                    <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-amber-400 to-pink-500" />
                  </div>
                ) : null}
              </div>

              <button
                type="button"
                onClick={retryNow}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Tekrar Dene
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 1. HERO ALANI */}
      <section className="party-fade-up relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-[#1b1538]/95 via-[#15122a]/95 to-[#22132e]/95 p-6 shadow-2xl shadow-black/50 sm:p-10">
        <div className="relative grid items-center gap-8 md:grid-cols-12">
          <div className="flex flex-col gap-5 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-3.5 py-1.5 text-xs font-extrabold text-amber-200 shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                {HOME_FEATURED_GAMES.length} Parti Oyunu
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1.5 text-xs font-bold text-violet-200">
                ⚡ 5 Saniyede Başla • Kayıt Yok
              </span>
            </div>

            <h1 className="font-display text-4xl font-bold leading-[1.06] tracking-tight text-white sm:text-5xl xl:text-6xl">
              Arkadaşlarını topla,{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-300 to-pink-400 bg-clip-text text-transparent">
                eğlenceyi başlat!
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              4 haneli oda kodunu paylaş, herkes kendi telefonundan bağlansın. Çizim, harita, göz
              kararı, blöf, kelime ve gizli rol oyunları tek canlı masada!
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollToRoomsAndFocusCreate()}
                className="party-btn-3d party-glow-orange inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 px-6 text-base font-extrabold text-slate-950 transition hover:brightness-110"
              >
                <PlusCircle className="h-5 w-5" />
                Oda Oluştur
              </button>

              <button
                type="button"
                onClick={scrollToGames}
                className="party-btn-3d inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 text-base font-extrabold text-white transition hover:bg-white/15"
              >
                <Play className="h-5 w-5 fill-current text-amber-300" />
                {HOME_FEATURED_GAMES.length} Oyunu Keşfet
              </button>

              <Link
                href="/yuksek-dusuk"
                className="party-btn-3d inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-emerald-400/45 bg-emerald-500/20 px-6 text-base font-extrabold text-emerald-100 transition hover:bg-emerald-500/30"
              >
                <ArrowUpDown className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                Tek Başına Oyna
              </Link>
            </div>
          </div>

          <div className="md:col-span-5">
            <div className="relative mx-auto aspect-[4/3] max-w-[400px] overflow-hidden rounded-3xl border border-white/15 bg-[#100d20] p-1.5 shadow-2xl shadow-black/50">
              <div className="relative h-full w-full overflow-hidden rounded-2xl">
                <GameCoverImage
                  src="/images/hero-party.jpg"
                  alt="Parti Kutusu 3D oyun zarları, kartlar ve oyun kumandası"
                  sizes="(max-width: 768px) 100vw, 400px"
                  priority
                />
              </div>
              <div className="pointer-events-none absolute inset-1.5 rounded-2xl bg-gradient-to-t from-[#0b0917]/55 via-transparent to-transparent" />
            </div>
          </div>
        </div>

        {/* Canlı Kayar Oyun Kapakları Şeridi */}
        <div className="relative mt-7 overflow-hidden rounded-2xl border border-white/10 bg-[#0e0c1e]/90 py-2.5">
          <div className="party-marquee-track gap-3 px-3">
            <div className="flex shrink-0 items-center gap-3">
              {HOME_FEATURED_GAMES.slice(0, 8).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => scrollToRoomsAndFocusCreate(g.id)}
                  className="group flex shrink-0 items-center gap-2.5 rounded-xl border border-white/10 bg-[#17132e] pr-3 transition hover:border-amber-300/60 hover:bg-[#201b3d]"
                >
                  <div className="relative aspect-[4/3] w-14 shrink-0 overflow-hidden rounded-l-xl border-r border-white/10 bg-[#0d0a24]">
                    <GameCoverImage
                      src={g.coverImage}
                      alt={`${g.name} oyun kapağı`}
                      sizes="56px"
                      loading="lazy"
                    />
                  </div>
                  <span className="text-xs font-extrabold text-slate-100 group-hover:text-amber-200">
                    {g.name}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center gap-3" aria-hidden="true">
              {HOME_FEATURED_GAMES.slice(0, 8).map((g) => (
                <div
                  key={`${g.id}-dup`}
                  className="flex shrink-0 items-center gap-2.5 rounded-xl border border-white/10 bg-[#17132e] pr-3"
                >
                  <div className="relative aspect-[4/3] w-14 shrink-0 overflow-hidden rounded-l-xl border-r border-white/10 bg-[#0d0a24]">
                    <GameCoverImage src={g.coverImage} alt="" sizes="56px" loading="lazy" />
                  </div>
                  <span className="text-xs font-extrabold text-slate-100">{g.name}</span>
                </div>
              ))}
            </div>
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
          {/* Oda Oluştur Kartı (Koyu Amber / Mürdüm Vurgulu) */}
          <form
            onSubmit={handleCreateRoom}
            className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#23192b]/95 via-[#151228]/95 to-[#1c132b]/95 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_40px_-14px_rgba(3,2,12,0.75)]"
          >
            <div className="relative flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 via-orange-400 to-pink-500 text-slate-950 shadow-lg shadow-orange-500/25 ring-1 ring-white/20">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-white">Oda Oluştur</h3>
                  <p className="text-xs text-slate-300">
                    Benzersiz 4 haneli kod al, host olarak oyunları yönet.
                  </p>
                </div>
              </div>

              {selectedPreGame ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2.5 text-xs font-extrabold text-amber-100">
                  <span>Seçili başlangıç oyunu: {selectedPreGame.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedPreGameId(null)}
                    aria-label="Oyun seçimini temizle"
                    className="rounded-lg p-1 text-amber-200 hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-200/85">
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
                  className="h-14 rounded-2xl border border-white/15 bg-[#0d0a1c] px-4 text-base font-semibold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/30"
                />
              </label>

              <AppearancePicker
                avatar={createAvatar}
                color={createColor}
                nicknamePreview={createNickname || 'Ece'}
                disabled={isCreating}
                collapsible
                defaultOpen={false}
                onChangeAvatar={(next) => {
                  setCreateAvatar(next);
                  saveAppearancePreference({ avatar: next });
                }}
                onChangeColor={(next) => {
                  setCreateColor(next);
                  saveAppearancePreference({ color: next });
                }}
              />

              {createError ? (
                <div
                  role="alert"
                  aria-live="polite"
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

      {/* TEK BAŞINA OYNA: YÜKSEK Mİ DÜŞÜK MÜ? */}
      <section
        aria-labelledby="solo-higher-lower-heading"
        className="relative overflow-hidden rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-[#13292b]/95 via-[#15122b]/95 to-[#281538]/95 p-5 shadow-xl shadow-black/45 sm:p-7"
      >
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/45 bg-emerald-500/20 px-3 py-1 text-xs font-extrabold text-emerald-200">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Tek Kişilik • Odasız Rekor Modu
              </span>
              <span className="rounded-full border border-amber-300/35 bg-amber-400/15 px-3 py-1 text-xs font-extrabold text-amber-200">
                {HIGHER_LOWER_CATEGORIES_META.length} Türkçe Kategori
              </span>
            </div>

            <h2
              id="solo-higher-lower-heading"
              className="font-display text-2xl font-black text-white sm:text-3xl"
            >
              Tek Başına Oyna: Yüksek mi Düşük mü?
            </h2>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-200">
              Arkadaşlarını beklerken ya da tek başına vakit geçirirken oda kurmadan hemen başla!
              Ülke nüfusu, Türkiye illeri, filmler, hayvanlar, uzay, spor ve tarih dahil{' '}
              {HIGHER_LOWER_CATEGORIES_META.length} kategoride kişisel rekorunu kır.
            </p>

            <div className="mt-1 flex flex-wrap gap-2">
              <Link
                href="/yuksek-dusuk/karisik"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-100 transition hover:border-emerald-300/50 hover:bg-emerald-500/15"
              >
                <span aria-hidden="true">🎲</span> Karışık
              </Link>
              <Link
                href="/yuksek-dusuk/turkiye-il-nufusu"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-100 transition hover:border-emerald-300/50 hover:bg-emerald-500/15"
              >
                <FlagImage isoCode="tr" countryName="Türkiye" width={20} height={15} />
                Türkiye İlleri
              </Link>
              <Link
                href="/yuksek-dusuk/ulke-nufusu"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-100 transition hover:border-emerald-300/50 hover:bg-emerald-500/15"
              >
                <span aria-hidden="true">🌍</span> Ülke Nüfusu
              </Link>
              <Link
                href="/yuksek-dusuk/film-yili"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-100 transition hover:border-emerald-300/50 hover:bg-emerald-500/15"
              >
                <span aria-hidden="true">🎬</span> Film Yılı
              </Link>
              <Link
                href="/yuksek-dusuk/hayvan-agirligi"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-100 transition hover:border-emerald-300/50 hover:bg-emerald-500/15"
              >
                <span aria-hidden="true">🐘</span> Hayvan Ağırlığı
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
            <Link
              href="/yuksek-dusuk"
              className="party-btn-3d inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-300 via-teal-300 to-amber-300 px-6 text-base font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <ArrowUpDown className="h-5 w-5" aria-hidden="true" />
              Hemen Tek Başına Oyna
            </Link>
            <button
              type="button"
              onClick={() => scrollToRoomsAndFocusCreate('higher-lower')}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
            >
              <Users className="h-4 w-4 text-amber-300" aria-hidden="true" />
              2-4 Kişilik Oda Kur
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-col justify-between gap-4 border-t border-white/10 pt-5 lg:flex-row lg:items-center">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/40 bg-sky-500/20 px-3 py-1 text-xs font-extrabold text-sky-200">
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                Yeni Tek Kişilik Oyun
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-slate-200">
                154 Ülke • Seri / 3 Can / 60 sn
              </span>
            </div>
            <h3 className="font-display text-xl font-black text-white sm:text-2xl">
              Bayrak ve Başkent
            </h3>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">
              Bayraktan ülkeyi veya başkenti bul; Kolay, Orta veya benzer bayraklı Zor modda kişisel
              rekorunu kır!
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Link
              href="/bayrak-baskent"
              className="party-btn-3d inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-300 via-cyan-300 to-emerald-300 px-5 text-sm font-black text-slate-950 shadow-lg transition hover:brightness-110"
            >
              <Flag className="h-4 w-4" aria-hidden="true" />
              Bayrak & Başkent Oyna
            </Link>
            <button
              type="button"
              onClick={() => scrollToRoomsAndFocusCreate('flag-capital')}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
            >
              <Users className="h-4 w-4 text-sky-300" aria-hidden="true" />
              Oda Kur
            </button>
          </div>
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
              gradient: 'border-rose-400/25 bg-[#16132b]/95 hover:border-rose-400/50',
              icon: <ShieldAlert className="h-5 w-5 text-rose-300" />,
            },
            {
              group: 'draw' as const,
              title: 'Çizim & Telefon',
              subtitle: 'Çiz & Tahmin, Çizim Telefonu',
              gradient: 'border-pink-400/25 bg-[#16132b]/95 hover:border-pink-400/50',
              icon: <Palette className="h-5 w-5 text-pink-300" />,
            },
            {
              group: 'word' as const,
              title: 'Kelime, Harita & Bilgi',
              subtitle: 'Nerede?, Emojice, Bomba, Sırala',
              gradient: 'border-emerald-400/25 bg-[#16132b]/95 hover:border-emerald-400/50',
              icon: <Type className="h-5 w-5 text-emerald-300" />,
            },
            {
              group: 'realtime' as const,
              title: 'Refleks & Göz Kararı',
              subtitle: 'Göz Kararı, Dakik, Tek Kart',
              gradient: 'border-amber-400/25 bg-[#16132b]/95 hover:border-amber-400/50',
              icon: <Zap className="h-5 w-5 text-amber-300" />,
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
            className={`group flex items-center gap-3 rounded-2xl border p-3.5 text-left shadow-lg shadow-black/30 transition duration-200 hover:-translate-y-0.5 ${tile.gradient}`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5">
              {tile.icon}
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold text-white">{tile.title}</div>
              <div className="truncate text-[11px] font-medium text-slate-400">{tile.subtitle}</div>
            </div>
          </button>
        ))}
      </section>

      {/* 3. OYUN KEŞFETME ALANI (4'LÜ SIRA + KATEGORİ FİLTRELERİ) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="relative overflow-hidden rounded-3xl border border-amber-200/20 bg-[#17170f] p-5 shadow-2xl shadow-black/30 sm:p-7">
          <div className="absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(ellipse_at_right,rgba(222,195,91,.18),transparent_70%)]" />
          <div className="relative flex h-full flex-col justify-between gap-5">
            <div>
              <div className="mb-2 font-mono text-[10px] font-bold tracking-[.3em] text-amber-200/65">
                3D KAÇIŞ DENEYİMİ
              </div>
              <h2 className="text-2xl font-black tracking-tight text-[#efe6b2]">
                Son Kat: Backrooms
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">
                Tohumla değişen koridorlarda sinyal parçalarını bul. Pilini koru ve seni takip eden
                varlıktan kaç.
              </p>
            </div>
            <Link
              href="/backrooms"
              className="inline-flex w-fit shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ddd083] px-6 py-3.5 text-sm font-black text-[#17170f] transition hover:bg-white"
            >
              Keşfe başla <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>

        <section className="relative overflow-hidden rounded-3xl border border-cyan-300/25 bg-[#09152c] p-5 shadow-2xl shadow-black/30 sm:p-7">
          <div className="absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(ellipse_at_right,rgba(56,189,248,.22),transparent_70%)]" />
          <div className="relative flex h-full flex-col justify-between gap-5">
            <div>
              <div className="mb-2 font-mono text-[10px] font-bold tracking-[.3em] text-cyan-300/80">
                YENİ · 3D ARENA PARKURU
              </div>
              <h2 className="text-2xl font-black tracking-tight text-cyan-100">Gökyüzü Parkuru</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
                Bastığın altıgen karolar anında çatlayıp düşer! Zıpla, atıl ve çok katlı 3D arenada
                son ayakta kalan ol.
              </p>
            </div>
            <Link
              href="/gokyuzu-parkuru"
              className="inline-flex w-fit shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-6 py-3.5 text-sm font-black text-slate-950 transition hover:bg-cyan-300"
            >
              Arenaya atla <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      </div>

      <section id="oyunlar" ref={gamesSectionRef} className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl">
              Oyunları Keşfet
            </h2>
            <p className="text-xs text-slate-300 sm:text-sm">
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
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition duration-150 ${
                    isSelected
                      ? 'border-amber-200 bg-gradient-to-r from-amber-300 to-orange-400 text-slate-950 shadow-md shadow-amber-400/25'
                      : 'border-white/15 bg-[#16132a]/95 text-slate-200 hover:border-white/30 hover:bg-[#1f1a38]'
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
              className={`party-card-interactive group flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#151228]/95 shadow-lg shadow-black/40 ${game.glowShadow}`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-2xl border-b border-white/10 bg-[#0d0a24] shadow-inner">
                <GameCoverImage
                  src={game.coverImage}
                  alt={`${game.name} oyun kapağı`}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  loading="lazy"
                  className="object-cover transition duration-300 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#151228] via-transparent to-transparent" />
                <div className="absolute left-3 top-3 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border bg-[#100d20]/90 px-2.5 py-1 text-[11px] font-bold ${game.badgeClass}`}
                  >
                    {game.category}
                  </span>
                  {game.soloHref ? (
                    <span className="rounded-full border border-emerald-300/50 bg-emerald-950/90 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200">
                      Tek Kişilik
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setGuideModalGameId(game.id)}
                  title={`${game.name} nasıl oynanır?`}
                  aria-label={`${game.name} nasıl oynanır?`}
                  className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-300/60 bg-[#100d20]/90 text-amber-200 shadow-lg transition hover:scale-110 hover:bg-amber-300 hover:text-slate-950"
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

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => scrollToRoomsAndFocusCreate(game.id)}
                      className={`party-btn-3d inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r ${game.accentGradient} px-3 text-xs font-extrabold text-slate-950 transition hover:brightness-110`}
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      {game.soloHref ? 'Oda Kur' : 'Bu Oyunla Oda Kur'}
                    </button>
                    {game.soloHref ? (
                      <Link
                        href={game.soloHref}
                        className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-emerald-300/50 bg-emerald-500/20 px-3 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/30"
                      >
                        Tek Kişilik
                      </Link>
                    ) : null}
                  </div>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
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
