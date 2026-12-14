'use client';

import {
  CLIENT_EVENTS,
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  type CreateOrJoinRoomAckData,
} from '@parti/shared';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { JoinRoomCard } from '../components/JoinRoomCard';
import { useConnectionState } from '../hooks/useRoom';
import { saveRoomSession, withDevSlotQuery } from '../lib/sessionStorage';
import { emitWithAck } from '../lib/socket';

export default function HomePage() {
  const router = useRouter();
  const { status, isWakingUp, hasTimedOut, configError, mixedContentWarning, retryNow } =
    useConnectionState();

  const [createNickname, setCreateNickname] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  const isConnected = status === 'connected' && !configError;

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
      <div className="flex flex-col gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="text-lg font-black text-rose-100">Uygulama Yapılandırma Hatası</h1>
        <p className="text-sm text-rose-200">{configError}</p>
        <p className="text-xs text-rose-300/80">
          Üretim ortamında <code>NEXT_PUBLIC_SERVER_URL</code> ortam değişkeninin oyun sunucusunun{' '}
          <code>https://...</code> adresine ayarlanması gerekir.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-8">
      {mixedContentWarning ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{mixedContentWarning}</span>
        </div>
      ) : null}

      {!isConnected ? (
        <div
          role="status"
          className="flex flex-col gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">
              {hasTimedOut
                ? 'Sunucuya ulaşılamadı.'
                : isWakingUp
                  ? 'Sunucu uyanıyor, 30-60 saniye sürebilir…'
                  : 'Sunucuya bağlanılıyor…'}
            </span>
            <RefreshCw className={`h-4 w-4 shrink-0 ${hasTimedOut ? '' : 'animate-spin'}`} />
          </div>
          {!hasTimedOut ? (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div className="h-full w-1/2 animate-pulse rounded-full bg-amber-400" />
            </div>
          ) : null}
          {isWakingUp || hasTimedOut || status === 'disconnected' ? (
            <button
              type="button"
              onClick={retryNow}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 text-xs font-bold text-amber-100 transition hover:bg-amber-500/30"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tekrar Dene
            </button>
          ) : null}
        </div>
      ) : null}

      <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-violet-950/60 via-zinc-900 to-zinc-900 p-5">
        <h1 className="text-2xl font-black tracking-tight text-white">
          İndirmeden, tek linkle parti oyunu
        </h1>
        <p className="mt-1.5 text-sm text-zinc-300">
          4 haneli oda kur, arkadaşlarına gönder ve herkesin telefonundan anında oyna.
        </p>
      </section>

      {/* Oda Kur */}
      <form
        onSubmit={handleCreateRoom}
        className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 shadow-xl"
      >
        <div>
          <h2 className="text-lg font-bold text-white">Oda Kur</h2>
          <p className="mt-0.5 text-sm text-zinc-400">
            Yeni bir 4 haneli oda oluştur ve host olarak oyunu yönet.
          </p>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-300">
            Takma Ad ({MIN_NICKNAME_LENGTH}-{MAX_NICKNAME_LENGTH} karakter)
          </span>
          <input
            type="text"
            minLength={MIN_NICKNAME_LENGTH}
            maxLength={MAX_NICKNAME_LENGTH}
            required
            value={createNickname}
            onChange={(e) => setCreateNickname(e.target.value)}
            placeholder="Örn. Ece"
            className="h-14 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
          />
        </label>

        {createError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {createError}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={
            !isConnected || isCreating || createNickname.trim().length < MIN_NICKNAME_LENGTH
          }
          className="h-14 w-full rounded-xl bg-violet-600 px-5 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isCreating ? 'Oda Kuruluyor...' : 'Oda Kur'}
        </button>
      </form>

      {/* Odaya Katıl */}
      <JoinRoomCard
        isDisabled={!isConnected}
        isSubmitting={isJoining}
        errorMessage={joinError}
        onSubmit={handleJoinRoom}
      />
    </div>
  );
}
