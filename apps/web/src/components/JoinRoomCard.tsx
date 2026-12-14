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
      className="party-card relative flex flex-col justify-between gap-5 overflow-hidden p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-purple-500/20 blur-2xl"
      />

      <div className="relative flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-500 text-white shadow-lg shadow-purple-500/30">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-white">Odaya Katıl</h2>
            <p className="text-xs text-indigo-200/75">
              Arkadaşından aldığın 4 haneli kodu gir ve masaya otur.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-200/80">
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
                className={`h-16 w-full rounded-2xl border-2 bg-[#0b0820] text-center font-display text-3xl font-bold text-amber-300 placeholder:text-indigo-400/30 focus:border-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500/40 ${
                  digit
                    ? 'border-purple-400/70 shadow-inner shadow-purple-500/20'
                    : 'border-indigo-400/25'
                } read-only:opacity-80`}
              />
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-200/80">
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
            className="h-14 rounded-2xl border border-indigo-400/25 bg-[#0b0820] px-4 text-base font-semibold text-white placeholder:text-indigo-300/35 focus:border-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500/30"
          />
        </label>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-sm font-medium text-rose-200"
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
        className="party-glow-purple inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 px-5 text-base font-extrabold text-white transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <DoorOpen className="h-5 w-5" />
        <span>{isSubmitting ? 'Katılınıyor...' : 'Odaya Katıl'}</span>
      </button>
    </form>
  );
}
