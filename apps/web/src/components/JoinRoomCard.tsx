'use client';

import { MAX_NICKNAME_LENGTH, MIN_NICKNAME_LENGTH } from '@parti/shared';
import { useState, type FormEvent } from 'react';

interface JoinRoomCardProps {
  initialRoomCode?: string;
  lockRoomCode?: boolean;
  isSubmitting?: boolean;
  isDisabled?: boolean;
  errorMessage?: string | null;
  onSubmit: (roomCode: string, nickname: string) => Promise<void> | void;
}

export function JoinRoomCard({
  initialRoomCode = '',
  lockRoomCode = false,
  isSubmitting = false,
  isDisabled = false,
  errorMessage = null,
  onSubmit,
}: JoinRoomCardProps) {
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [nickname, setNickname] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit(roomCode.trim(), nickname.trim());
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 shadow-xl"
    >
      <div>
        <h2 className="text-lg font-bold text-white">Odaya Katıl</h2>
        <p className="mt-0.5 text-sm text-zinc-400">
          Arkadaşından aldığın 4 haneli kodu ve takma adını gir.
        </p>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-300">Oda Kodu</span>
        <input
          type="text"
          inputMode="numeric"
          pattern="\d{4}"
          maxLength={4}
          required
          readOnly={lockRoomCode}
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="1234"
          className="h-14 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-center font-mono text-2xl font-bold tracking-[0.35em] text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none read-only:opacity-75"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-300">
          Takma Ad ({MIN_NICKNAME_LENGTH}-{MAX_NICKNAME_LENGTH} karakter)
        </span>
        <input
          type="text"
          minLength={MIN_NICKNAME_LENGTH}
          maxLength={MAX_NICKNAME_LENGTH}
          required
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="Örn. Kaptan"
          className="h-14 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
        />
      </label>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={
          isDisabled ||
          isSubmitting ||
          roomCode.length !== 4 ||
          nickname.trim().length < MIN_NICKNAME_LENGTH
        }
        className="h-14 w-full rounded-xl bg-emerald-500 px-5 text-base font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSubmitting ? 'Katılınıyor...' : 'Odaya Katıl'}
      </button>
    </form>
  );
}
