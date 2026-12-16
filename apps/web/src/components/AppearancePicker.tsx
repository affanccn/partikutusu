'use client';

import {
  PLAYER_AVATARS,
  PLAYER_COLORS,
  getPlayerColorDefinition,
  type PlayerAvatarId,
  type PlayerColorId,
} from '@parti/shared';
import { Check, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { PlayerBadge } from './PlayerBadge';

interface AppearancePickerProps {
  avatar: PlayerAvatarId;
  color: PlayerColorId;
  nicknamePreview?: string;
  takenColors?: ReadonlySet<PlayerColorId>;
  disabled?: boolean;
  collapsible?: boolean;
  defaultOpen?: boolean;
  onChangeAvatar: (avatar: PlayerAvatarId) => void;
  onChangeColor: (color: PlayerColorId) => void;
}

export function AppearancePicker({
  avatar,
  color,
  nicknamePreview = 'Oyuncu',
  takenColors,
  disabled = false,
  collapsible = false,
  defaultOpen = true,
  onChangeAvatar,
  onChangeColor,
}: AppearancePickerProps) {
  const [isOpen, setIsOpen] = useState(collapsible ? defaultOpen : true);
  const avatarButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const colorButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeColorDef = getPlayerColorDefinition(color);

  const handleAvatarKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (index + 1) % PLAYER_AVATARS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (index - 1 + PLAYER_AVATARS.length) % PLAYER_AVATARS.length;
    else if (e.key === 'ArrowDown') nextIdx = (index + 5) % PLAYER_AVATARS.length;
    else if (e.key === 'ArrowUp')
      nextIdx = (index - 5 + PLAYER_AVATARS.length) % PLAYER_AVATARS.length;

    if (nextIdx !== null) {
      e.preventDefault();
      const nextAvatar = PLAYER_AVATARS[nextIdx]!;
      onChangeAvatar(nextAvatar);
      avatarButtonRefs.current[nextIdx]?.focus();
    }
  };

  const handleColorKeyDown = (index: number, e: KeyboardEvent<HTMLButtonElement>) => {
    let step = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step = 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step = -1;
    if (step === 0) return;

    e.preventDefault();
    for (let offset = 1; offset <= PLAYER_COLORS.length; offset += 1) {
      const candidateIdx = (index + step * offset + PLAYER_COLORS.length) % PLAYER_COLORS.length;
      const candidate = PLAYER_COLORS[candidateIdx]!;
      if (!takenColors?.has(candidate.id) || candidate.id === color) {
        onChangeColor(candidate.id);
        colorButtonRefs.current[candidateIdx]?.focus();
        return;
      }
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-white/15 bg-[#0e0b20]/90 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <PlayerBadge
          nickname={nicknamePreview.trim() || 'Görünüm Önizleme'}
          avatar={avatar}
          color={color}
          size="sm"
          subtitle={`Renk: ${activeColorDef.name}`}
        />

        {collapsible ? (
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-expanded={isOpen}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{isOpen ? 'Gizle' : 'Değiştir'}</span>
            {isOpen ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : null}
      </div>

      {isOpen ? (
        <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
          {/* Renk Seçici */}
          <div className="flex flex-col gap-1.5">
            <span
              id="appearance-color-label"
              className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300"
            >
              Oyuncu Rengi
            </span>
            <div
              role="radiogroup"
              aria-labelledby="appearance-color-label"
              className="grid grid-cols-6 gap-1.5 sm:grid-cols-12"
            >
              {PLAYER_COLORS.map((item, idx) => {
                const isSelected = item.id === color;
                const isTaken = Boolean(takenColors?.has(item.id)) && !isSelected;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      colorButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={isTaken ? `${item.name} (Alındı)` : item.name}
                    title={isTaken ? `${item.name} (Başka oyuncuda)` : item.name}
                    disabled={disabled || isTaken}
                    tabIndex={isSelected ? 0 : -1}
                    onKeyDown={(e) => handleColorKeyDown(idx, e)}
                    onClick={() => onChangeColor(item.id)}
                    style={{ backgroundColor: item.bgHex, color: item.textHex }}
                    className={`relative flex min-h-11 w-full items-center justify-center rounded-xl transition focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                      isSelected
                        ? 'scale-105 ring-2 ring-white shadow-lg'
                        : isTaken
                          ? 'cursor-not-allowed opacity-25 grayscale'
                          : 'opacity-90 hover:scale-105 hover:opacity-100'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Avatar Seçici */}
          <div className="flex flex-col gap-1.5">
            <span
              id="appearance-avatar-label"
              className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300"
            >
              Avatar ({PLAYER_AVATARS.length} seçenek)
            </span>
            <div
              role="radiogroup"
              aria-labelledby="appearance-avatar-label"
              className="grid max-h-44 grid-cols-5 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-8"
            >
              {PLAYER_AVATARS.map((item, idx) => {
                const isSelected = item === avatar;
                return (
                  <button
                    key={item}
                    ref={(el) => {
                      avatarButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    aria-label={`Avatar ${item}`}
                    disabled={disabled}
                    tabIndex={isSelected ? 0 : -1}
                    onKeyDown={(e) => handleAvatarKeyDown(idx, e)}
                    onClick={() => onChangeAvatar(item)}
                    className={`flex min-h-11 w-full items-center justify-center rounded-xl border text-xl transition focus:outline-none focus:ring-2 focus:ring-amber-300 ${
                      isSelected
                        ? 'border-amber-300 bg-amber-400/25 shadow-inner'
                        : 'border-white/10 bg-white/5 hover:border-white/30 hover:bg-white/10'
                    } disabled:opacity-50`}
                  >
                    <span aria-hidden="true">{item}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
