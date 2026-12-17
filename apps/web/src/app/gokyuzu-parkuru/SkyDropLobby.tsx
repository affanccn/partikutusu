'use client';

import {
  CLIENT_EVENTS,
  DEFAULT_PLAYER_AVATAR,
  PLAYER_COLOR_IDS,
  SKY_DROP_GAME_ID,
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
import SkyDropGame from './SkyDropGame';

export default function SkyDropLobby() {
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
        color: PLAYER_COLOR_IDS[4],
      });
      if (!created.ok) {
        setError(created.error.message);
        return;
      }
      const selected = await emitWithAck(CLIENT_EVENTS.LOBBY_SELECT_GAME, {
        gameId: SKY_DROP_GAME_ID,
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

  if (solo) return <SkyDropGame />;

  return (
    <div className="min-h-[100dvh] bg-[radial-gradient(ellipse_at_50%_12%,rgba(56,189,248,.18),transparent_52%),#070b1e] px-4 pb-12 pt-20 text-white sm:px-7 sm:pt-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10"
          >
            <span aria-hidden="true">←</span> Ana Sayfa
          </Link>
          <span className="rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 font-mono text-[10px] font-bold tracking-widest text-cyan-200">
            3D HAYATTA KALMA ARENASI
          </span>
        </div>

        <section className="mb-8 overflow-hidden rounded-3xl border border-cyan-300/25 bg-slate-900/75 p-6 shadow-2xl sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <div className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-cyan-300">
                1–6 KİŞİ · GERÇEK ZAMANLI 3D
              </div>
              <h1 className="font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
                Gökyüzü Parkuru
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Kat kat dizili altıgen karolar bastığın anda çatlar ve düşer! Altın yıldızları kap,
                boşlukların üzerinden atıl ve en son ayakta kalan ol.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSolo(true)}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:brightness-110"
            >
              Botlara Karşı Hemen Oyna ↗
            </button>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm font-semibold text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/70 p-6 shadow-xl"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-white">Arkadaş Odası Kur</h2>
              <p className="mt-1 text-xs text-slate-300">
                4 haneli oda koduyla en fazla 6 kişi katılabilir.
              </p>
              <label className="mt-4 block text-xs font-bold uppercase tracking-wider text-slate-300">
                Takma Adın
                <input
                  type="text"
                  minLength={2}
                  maxLength={16}
                  required
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Örn. Kaan"
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={!isConnected || isCreating || nickname.trim().length < 2}
              className="min-h-12 w-full rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isCreating ? 'Oda Kuruluyor…' : 'Gökyüzü Odası Kur'}
            </button>
          </form>

          <JoinRoomCard
            isDisabled={!isConnected}
            isSubmitting={isJoining}
            errorMessage={error}
            onSubmit={handleJoin}
          />
        </div>
      </div>
    </div>
  );
}
