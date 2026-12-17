'use client';

import {
  CLIENT_EVENTS,
  DEFAULT_PLAYER_AVATAR,
  PLAYER_COLOR_IDS,
  type CreateOrJoinRoomAckData,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { JoinRoomCard } from '../../components/JoinRoomCard';
import { useConnectionState } from '../../hooks/useRoom';
import { saveRoomSession, withDevSlotQuery } from '../../lib/sessionStorage';
import { emitWithAck } from '../../lib/socket';
import BackroomsGame from './BackroomsGame';

export default function BackroomsLobby() {
  const router = useRouter();
  const { status, configError } = useConnectionState();
  const [nickname, setNickname] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [solo, setSolo] = useState(false);
  const isConnected = status === 'connected' && !configError;

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!isConnected || nickname.trim().length < 2) return;
    setIsCreating(true);
    setError(null);
    try {
      const created = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_CREATE, {
        nickname: nickname.trim(),
        avatar: DEFAULT_PLAYER_AVATAR,
        color: PLAYER_COLOR_IDS[0],
      });
      if (!created.ok) {
        setError(created.error.message);
        return;
      }
      const selected = await emitWithAck(CLIENT_EVENTS.LOBBY_SELECT_GAME, {
        gameId: 'backrooms',
      });
      if (!selected.ok) {
        await emitWithAck(CLIENT_EVENTS.ROOM_LEAVE, {});
        setError(selected.error.message);
        return;
      }
      saveRoomSession({
        roomCode: created.data.roomCode,
        playerId: created.data.playerId,
        sessionToken: created.data.sessionToken,
        nickname: nickname.trim(),
      });
      router.push(withDevSlotQuery(`/oda/${created.data.roomCode}`));
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoin = async (
    roomCode: string,
    playerNickname: string,
    appearance?: { avatar: PlayerAvatarId; color: PlayerColorId },
  ) => {
    if (!isConnected) return;
    setError(null);
    setIsJoining(true);
    try {
      const joined = await emitWithAck<CreateOrJoinRoomAckData>(CLIENT_EVENTS.ROOM_JOIN, {
        roomCode,
        nickname: playerNickname,
        ...(appearance ? { avatar: appearance.avatar, color: appearance.color } : {}),
      });
      if (!joined.ok) {
        setError(joined.error.message);
        return;
      }
      saveRoomSession({
        roomCode: joined.data.roomCode,
        playerId: joined.data.playerId,
        sessionToken: joined.data.sessionToken,
        nickname: playerNickname,
      });
      router.push(withDevSlotQuery(`/oda/${joined.data.roomCode}`));
    } finally {
      setIsJoining(false);
    }
  };

  if (solo) return <BackroomsGame />;

  return (
    <div className="min-h-[100svh] bg-[radial-gradient(ellipse_at_50%_15%,rgba(185,167,79,.14),transparent_48%),#090b09] px-4 pb-12 pt-20 text-white sm:px-7 sm:pt-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex items-center justify-between">
          <Link
            href="/"
            className="rounded-full border border-white/15 bg-black/40 px-4 py-2 text-sm font-bold text-white/75 hover:text-white"
          >
            ← Parti Kutusu
          </Link>
          <span className="font-mono text-[10px] tracking-[.3em] text-amber-100/40">
            SEVİYE 0 · KO-OP
          </span>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
          <section className="relative overflow-hidden border border-amber-100/10 bg-[#17180f] p-7 sm:p-10">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_18%,rgba(240,216,111,.2),transparent_36%),linear-gradient(115deg,transparent_55%,rgba(0,0,0,.45))]" />
            <div className="relative">
              <div className="mb-3 font-mono text-[10px] font-bold tracking-[.35em] text-amber-200/65">
                PARTİ KUTUSU SUNAR
              </div>
              <h1 className="text-5xl font-black tracking-[-.07em] text-[#efe6b2] sm:text-7xl">
                SON KAT
              </h1>
              <p className="mt-5 max-w-xl text-sm leading-7 text-white/65">
                Tohumla değişen geniş Backrooms katını keşfedin: ofisleri, arşivleri ve servis
                alanlarını dolaşın, sinyal parçalarını bulun ve peşinizdeki varlıktan kaçın.
              </p>
              <div className="mt-7 flex flex-wrap gap-2 text-xs font-bold text-white/60">
                <span className="border border-white/10 bg-black/20 px-3 py-2">1–4 oyuncu</span>
                <span className="border border-white/10 bg-black/20 px-3 py-2">
                  Ortak seed harita
                </span>
                <span className="border border-white/10 bg-black/20 px-3 py-2">İzleyici modu</span>
              </div>
              <button
                type="button"
                onClick={() => setSolo(true)}
                className="mt-8 border border-amber-100/20 px-4 py-3 text-xs font-bold text-amber-100/70 transition hover:bg-white/5 hover:text-white"
              >
                Tek başıma dene
              </button>
            </div>
          </section>

          <div className="grid gap-4">
            <form
              onSubmit={handleCreate}
              className="border border-white/10 bg-[#11120f] p-5 sm:p-6"
            >
              <h2 className="text-lg font-black text-white">Yeni ekip kur</h2>
              <p className="mt-1 text-xs leading-5 text-white/50">
                Oda kodunu arkadaşlarınla paylaş; bir kişiyle bile başlayabilirsin.
              </p>
              <label
                className="mt-4 block text-xs font-bold text-amber-100/70"
                htmlFor="backrooms-nickname"
              >
                Takma ad
              </label>
              <input
                id="backrooms-nickname"
                value={nickname}
                onChange={(event) => setNickname(event.target.value)}
                maxLength={20}
                minLength={2}
                required
                placeholder="Örn. Ece"
                className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-black/30 px-4 text-sm font-semibold text-white placeholder:text-white/30 focus:border-amber-200/60 focus:outline-none"
              />
              <button
                disabled={!isConnected || isCreating || nickname.trim().length < 2}
                className="mt-3 h-12 w-full bg-[#ddd083] text-xs font-black tracking-widest text-[#17170f] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isCreating ? 'ODA AÇILIYOR…' : 'ODA KUR'}
              </button>
            </form>
            <JoinRoomCard
              isDisabled={!isConnected}
              isSubmitting={isJoining}
              errorMessage={error}
              onSubmit={handleJoin}
            />
            {configError || error ? (
              <p
                role="alert"
                className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-100"
              >
                {error ?? configError}
              </p>
            ) : null}
            {!isConnected && !configError ? (
              <p role="status" className="text-center text-xs text-amber-100/50">
                Oyun sunucusuna bağlanılıyor…
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
