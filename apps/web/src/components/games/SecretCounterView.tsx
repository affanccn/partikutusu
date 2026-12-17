'use client';

import type { SecretCounterPrivateState, SecretCounterPublicState } from '@parti/shared';
import { Eye, EyeOff, Minus, Plus, RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';

interface SecretCounterViewProps {
  publicState: SecretCounterPublicState;
  privateState: SecretCounterPrivateState | null;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

export function SecretCounterView({
  publicState,
  privateState,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: SecretCounterViewProps) {
  const [hideSecret, setHideSecret] = useState(false);

  const progress = Math.max(
    0,
    Math.min(100, Math.round((publicState.sharedCounter / publicState.targetCounter) * 100)),
  );

  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Ortak Public Alan */}
      <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
            Ortak Sayaç (Herkes Görür)
          </span>
          <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
            Hedef: {publicState.targetCounter}
          </span>
        </div>

        <div className="py-2 text-center font-mono text-6xl font-black text-white">
          {publicState.sharedCounter}
        </div>

        <div className="h-3 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-violet-500 transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {publicState.lastAction ? (
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl bg-zinc-950/80 px-3.5 py-2.5 text-sm text-zinc-300">
            <PlayerBadge
              playerId={publicState.lastAction.playerId}
              nickname={publicState.lastAction.nickname}
              size="xs"
            />
            <span>{publicState.lastAction.label}</span>
          </div>
        ) : (
          <p className="text-center text-sm text-zinc-500">Henüz hamle yapılmadı.</p>
        )}

        {publicState.finished ? (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-center text-sm font-semibold text-emerald-200">
            Oyun tamamlandı! Host lobiye döndürebilir.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'DECREMENT' })}
              className="inline-flex h-16 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 text-lg font-bold text-white transition hover:bg-zinc-700 active:scale-[0.98] disabled:opacity-50"
            >
              <Minus className="h-5 w-5" />1 Azalt
            </button>
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'INCREMENT' })}
              className="inline-flex h-16 items-center justify-center gap-2 rounded-xl bg-violet-600 text-lg font-bold text-white transition hover:bg-violet-500 active:scale-[0.98] disabled:opacity-50"
            >
              <Plus className="h-5 w-5" />1 Artır
            </button>
          </div>
        )}
      </section>

      {/* Gizli Private Alan */}
      <section className="flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <h3 className="text-sm font-bold">Gizli Bilgin (Yalnızca Sen Görüyorsun)</h3>
          </div>
          <button
            type="button"
            onClick={() => setHideSecret((prev) => !prev)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-zinc-950/60 px-3 text-xs font-medium text-amber-200"
          >
            {hideSecret ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                Göster
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Gizle
              </>
            )}
          </button>
        </div>

        {privateState ? (
          <>
            <div className="rounded-xl bg-zinc-950/80 py-5 text-center">
              <div className="text-xs uppercase tracking-widest text-zinc-400">Gizli Sayın</div>
              <div className="mt-1 font-mono text-5xl font-black text-amber-300">
                {hideSecret ? '••' : privateState.secretNumber}
              </div>
              <div className="mt-2 text-xs text-zinc-400">
                Yenileme sayısı: {privateState.rerollsUsed}
              </div>
            </div>

            {!publicState.finished ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onAction({ type: 'REROLL_SECRET' })}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/20 px-4 text-sm font-bold text-amber-100 transition hover:bg-amber-500/30 active:scale-[0.99] disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                Gizli Sayımı Yenile
              </button>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-amber-200/80">Gizli veri yükleniyor...</p>
        )}
      </section>

      {/* Host Kontrolleri */}
      {isHost ? (
        <section className="flex flex-col gap-3">
          {!publicState.finished ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'END_GAME' })}
              className="h-12 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              Oyunu Erken Bitir
            </button>
          ) : null}

          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onReturnToLobby()}
            className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-base font-bold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50"
          >
            <RotateCcw className="h-5 w-5" />
            Lobiye Dön
          </button>
        </section>
      ) : null}
    </div>
  );
}
