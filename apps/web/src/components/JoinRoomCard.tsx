'use client';

import {
  DEFAULT_PLAYER_AVATAR,
  MAX_NICKNAME_LENGTH,
  MIN_NICKNAME_LENGTH,
  PLAYER_COLOR_IDS,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import { DoorOpen, KeyRound } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { loadSavedAppearance, saveAppearancePreference } from '../lib/appearanceStorage';
import { AppearancePicker } from './AppearancePicker';

interface JoinRoomCardProps {
  initialRoomCode?: string;
  lockRoomCode?: boolean;
  isSubmitting?: boolean;
  isDisabled?: boolean;
  errorMessage?: string | null;
  onSubmit: (
    roomCode: string,
    nickname: string,
    appearance?: { avatar: PlayerAvatarId; color: PlayerColorId },
  ) => Promise<void> | void;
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
  const [avatar, setAvatar] = useState<PlayerAvatarId>(DEFAULT_PLAYER_AVATAR);
  const [color, setColor] = useState<PlayerColorId>(PLAYER_COLOR_IDS[0]);
  const pinRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  useEffect(() => {
    const saved = loadSavedAppearance();
    setAvatar(saved.avatar);
    setColor(saved.color);
  }, []);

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
    saveAppearancePreference({ avatar, color });
    void onSubmit(roomCode, nickname.trim(), { avatar, color });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="veylo-card relative flex flex-col justify-between gap-5 overflow-hidden p-5"
    >
      <div className="relative flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FF9500] to-[#FF5E00] text-white shadow-lg shadow-[#FF5E00]/30">
            <KeyRound className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-xl font-extrabold text-white">Odaya Katıl</h2>
            <p className="text-xs text-[#C2D4F4]">
              Arkadaşından aldığın 4 haneli kodu gir ve masaya otur.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#C2D4F4]">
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
                className={`h-16 w-full rounded-2xl border-2 bg-[#05143B] text-center font-display text-3xl font-black text-white placeholder:text-[#4F6CA8] focus:border-[#FF9500] focus:outline-none focus:ring-2 focus:ring-[#FF9500]/35 ${
                  digit
                    ? 'border-[#FF9500]/80 shadow-inner shadow-[#FF9500]/20'
                    : 'border-white/15'
                } read-only:opacity-80`}
              />
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#C2D4F4]">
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
            className="h-14 rounded-2xl border border-white/15 bg-[#05143B] px-4 text-base font-bold text-white placeholder:text-[#5F7DB8] focus:border-[#FF9500] focus:outline-none focus:ring-2 focus:ring-[#FF9500]/30"
          />
        </label>

        <AppearancePicker
          avatar={avatar}
          color={color}
          nicknamePreview={nickname || 'Kaptan'}
          disabled={isSubmitting}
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

        {errorMessage ? (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-2xl border border-rose-400/45 bg-rose-500/20 px-4 py-3 text-sm font-semibold text-rose-100"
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
        className="veylo-btn-primary party-btn-3d inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <DoorOpen className="h-5 w-5" />
        <span>{isSubmitting ? 'Katılınıyor...' : 'Odaya Katıl'}</span>
      </button>
    </form>
  );
}
