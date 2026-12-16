'use client';

import { MAX_NICKNAME_LENGTH, MIN_NICKNAME_LENGTH } from '@parti/shared';
import { DoorOpen, KeyRound } from 'lucide-react';
import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';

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
  const [digits, setDigits] = useState<string[]>(() => {
    const clean = initialRoomCode.replace(/\D/g, '').slice(0, 4);
    return [clean[0] ?? '', clean[1] ?? '', clean[2] ?? '', clean[3] ?? ''];
  });
  const [nickname, setNickname] = useState('');
  const pinRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  const roomCode = digits.join('');

  const handleDigitChange = (index: number, raw: string) => {
    if (lockRoomCode) {
      return;
    }
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const nextDigits = [...digits];
      for (let offset = 0; offset < clean.length && index + offset < 4; offset += 1) {
        nextDigits[index + offset] = clean[offset]!;
      }
      setDigits(nextDigits);
      const focusIdx = Math.min(3, index + clean.length);
      pinRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean;
      return next;
    });
    if (index < 3) {
      pinRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (lockRoomCode) {
      return;
    }
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      pinRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      pinRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 3) {
      pinRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (lockRoomCode) {
      return;
    }
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (!pasted) {
      return;
    }
    e.preventDefault();
    setDigits([pasted[0] ?? '', pasted[1] ?? '', pasted[2] ?? '', pasted[3] ?? '']);
    pinRefs.current[Math.min(3, pasted.length - 1)]?.focus();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void onSubmit(roomCode, nickname.trim());
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="relative flex flex-col justify-between gap-5 overflow-hidden rounded-3xl border border-cyan-300/45 bg-gradient-to-br from-cyan-500/20 via-[#1f1c5e]/80 to-indigo-500/25 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_22px_50px_-14px_rgba(12,8,48,0.45)] backdrop-blur-xl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-cyan-400/30 blur-2xl"
      />

      <div className="relative flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-300 via-sky-400 to-indigo-500 text-slate-950 shadow-lg shadow-cyan-500/35 ring-2 ring-white/30">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-white">Odaya Katıl</h2>
            <p className="text-xs text-cyan-100/85">
              Arkadaşından aldığın 4 haneli kodu gir ve masaya otur.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-100/85">
            Oda Kodu
          </span>
          <div className="grid grid-cols-4 gap-2.5">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  pinRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                aria-label={`Oda kodu ${index + 1}. rakam`}
                maxLength={4}
                readOnly={lockRoomCode}
                value={digit}
                onPaste={handlePaste}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                placeholder="•"
                className={`h-16 w-full rounded-2xl border-2 bg-white/15 text-center font-display text-3xl font-bold text-amber-200 placeholder:text-white/40 focus:border-cyan-300 focus:bg-white/20 focus:outline-none focus:ring-2 focus:ring-cyan-300/40 ${
                  digit ? 'border-cyan-300/80 shadow-inner shadow-cyan-500/20' : 'border-white/25'
                } read-only:opacity-80`}
              />
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-100/85">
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
            className="h-14 rounded-2xl border border-white/25 bg-white/15 px-4 text-base font-semibold text-white placeholder:text-white/50 focus:border-cyan-300 focus:bg-white/20 focus:outline-none focus:ring-2 focus:ring-cyan-300/35"
          />
        </label>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-400/50 bg-rose-500/25 px-4 py-3 text-sm font-medium text-white"
          >
            {errorMessage}
          </div>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={
          isDisabled ||
          isSubmitting ||
          roomCode.length !== 4 ||
          nickname.trim().length < MIN_NICKNAME_LENGTH
        }
        className="party-btn-3d party-glow-purple inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 px-5 text-base font-extrabold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <DoorOpen className="h-5 w-5" />
        <span>{isSubmitting ? 'Katılınıyor...' : 'Odaya Katıl'}</span>
      </button>
    </form>
  );
}
