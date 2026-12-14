'use client';

import {
  BLUFF_GAME_ID,
  DEFAULT_BLUFF_GAME_SETTINGS,
  DEFAULT_DRAW_GAME_SETTINGS,
  DEFAULT_MAFIA_GAME_SETTINGS,
  DEFAULT_SPY_GAME_SETTINGS,
  DEFAULT_TELEPHONE_GAME_SETTINGS,
  DEFAULT_WORD_CHAIN_SETTINGS,
  DRAW_GAME_ID,
  MAFIA_GAME_ID,
  SPY_GAME_ID,
  TELEPHONE_DRAW_DURATION_OPTIONS,
  TELEPHONE_GAME_ID,
  TELEPHONE_WRITE_DURATION_OPTIONS,
  WORD_CHAIN_GAME_ID,
  WORD_CHAIN_INITIAL_DURATION_OPTIONS,
  WORD_CHAIN_ROUND_COUNT_OPTIONS,
  type BluffGameSettings,
  type DrawGameSettings,
  type MafiaGameSettings,
  type PublicRoomState,
  type SpyGameSettings,
  type TelephoneChainLength,
  type TelephoneGameSettings,
  type WordChainSettings,
} from '@parti/shared';
import { Check, Copy, Crown, LogOut, Play, Settings2, UserX, WifiOff } from 'lucide-react';
import { useState } from 'react';

interface LobbyViewProps {
  room: PublicRoomState;
  currentPlayerId: string;
  isActionPending: boolean;
  onToggleReady: (nextReady: boolean) => Promise<void>;
  onSelectGame: (gameId: string) => Promise<void>;
  onUpdateGameSettings: (settings: unknown) => Promise<void>;
  onKickPlayer: (targetPlayerId: string) => Promise<void>;
  onStartGame: () => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

function parseSpySettings(raw: unknown): SpyGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_SPY_GAME_SETTINGS;
  }
  const obj = raw as Partial<SpyGameSettings>;
  return {
    roundCount:
      typeof obj.roundCount === 'number' && obj.roundCount >= 1 && obj.roundCount <= 5
        ? obj.roundCount
        : DEFAULT_SPY_GAME_SETTINGS.roundCount,
    questionDurationMinutes:
      obj.questionDurationMinutes === 3 ||
      obj.questionDurationMinutes === 5 ||
      obj.questionDurationMinutes === 8
        ? obj.questionDurationMinutes
        : DEFAULT_SPY_GAME_SETTINGS.questionDurationMinutes,
    spyCount: obj.spyCount === 2 ? 2 : 1,
  };
}

function parseBluffSettings(raw: unknown): BluffGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_BLUFF_GAME_SETTINGS;
  }
  const obj = raw as Partial<BluffGameSettings>;
  return {
    questionCount:
      obj.questionCount === 5 || obj.questionCount === 7 || obj.questionCount === 10
        ? obj.questionCount
        : DEFAULT_BLUFF_GAME_SETTINGS.questionCount,
    writingDurationSeconds:
      obj.writingDurationSeconds === 30 ||
      obj.writingDurationSeconds === 45 ||
      obj.writingDurationSeconds === 60
        ? obj.writingDurationSeconds
        : DEFAULT_BLUFF_GAME_SETTINGS.writingDurationSeconds,
  };
}

function parseDrawSettings(raw: unknown): DrawGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_DRAW_GAME_SETTINGS;
  }
  const obj = raw as Partial<DrawGameSettings>;
  return {
    roundCount:
      obj.roundCount === 1 || obj.roundCount === 2 || obj.roundCount === 3
        ? obj.roundCount
        : DEFAULT_DRAW_GAME_SETTINGS.roundCount,
    drawDurationSeconds:
      obj.drawDurationSeconds === 60 ||
      obj.drawDurationSeconds === 80 ||
      obj.drawDurationSeconds === 100
        ? obj.drawDurationSeconds
        : DEFAULT_DRAW_GAME_SETTINGS.drawDurationSeconds,
  };
}

function parseMafiaSettings(raw: unknown): MafiaGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_MAFIA_GAME_SETTINGS;
  }
  const obj = raw as Partial<MafiaGameSettings>;
  return {
    discussionDurationSeconds:
      obj.discussionDurationSeconds === 60 ||
      obj.discussionDurationSeconds === 120 ||
      obj.discussionDurationSeconds === 180
        ? obj.discussionDurationSeconds
        : DEFAULT_MAFIA_GAME_SETTINGS.discussionDurationSeconds,
    nightDurationSeconds:
      obj.nightDurationSeconds === 30 ||
      obj.nightDurationSeconds === 45 ||
      obj.nightDurationSeconds === 60
        ? obj.nightDurationSeconds
        : DEFAULT_MAFIA_GAME_SETTINGS.nightDurationSeconds,
    enableSpecialRoles:
      typeof obj.enableSpecialRoles === 'boolean'
        ? obj.enableSpecialRoles
        : DEFAULT_MAFIA_GAME_SETTINGS.enableSpecialRoles,
    revealRoleOnDeath:
      typeof obj.revealRoleOnDeath === 'boolean'
        ? obj.revealRoleOnDeath
        : DEFAULT_MAFIA_GAME_SETTINGS.revealRoleOnDeath,
  };
}

function parseWordChainSettings(raw: unknown): WordChainSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_WORD_CHAIN_SETTINGS;
  }
  const obj = raw as Partial<WordChainSettings>;
  return {
    initialDurationSeconds:
      obj.initialDurationSeconds === 10 ||
      obj.initialDurationSeconds === 15 ||
      obj.initialDurationSeconds === 20
        ? obj.initialDurationSeconds
        : DEFAULT_WORD_CHAIN_SETTINGS.initialDurationSeconds,
    speedUp: typeof obj.speedUp === 'boolean' ? obj.speedUp : DEFAULT_WORD_CHAIN_SETTINGS.speedUp,
    roundCount:
      obj.roundCount === 1 || obj.roundCount === 3 || obj.roundCount === 5
        ? obj.roundCount
        : DEFAULT_WORD_CHAIN_SETTINGS.roundCount,
  };
}

function parseTelephoneSettings(raw: unknown): TelephoneGameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_TELEPHONE_GAME_SETTINGS;
  }
  const obj = raw as Partial<TelephoneGameSettings>;
  return {
    chainLength:
      obj.chainLength === 'short' || obj.chainLength === 'medium' || obj.chainLength === 'long'
        ? obj.chainLength
        : DEFAULT_TELEPHONE_GAME_SETTINGS.chainLength,
    writeDurationSeconds:
      obj.writeDurationSeconds === 30 ||
      obj.writeDurationSeconds === 45 ||
      obj.writeDurationSeconds === 60
        ? obj.writeDurationSeconds
        : DEFAULT_TELEPHONE_GAME_SETTINGS.writeDurationSeconds,
    drawDurationSeconds:
      obj.drawDurationSeconds === 60 ||
      obj.drawDurationSeconds === 90 ||
      obj.drawDurationSeconds === 120
        ? obj.drawDurationSeconds
        : DEFAULT_TELEPHONE_GAME_SETTINGS.drawDurationSeconds,
  };
}

const CHAIN_LENGTH_LABELS: Record<TelephoneChainLength, string> = {
  short: 'Kısa (3)',
  medium: 'Orta (5)',
  long: 'Uzun (7)',
};

export function LobbyView({
  room,
  currentPlayerId,
  isActionPending,
  onToggleReady,
  onSelectGame,
  onUpdateGameSettings,
  onKickPlayer,
  onStartGame,
  onLeaveRoom,
}: LobbyViewProps) {
  const [copied, setCopied] = useState(false);

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId);
  const isHost = room.hostPlayerId === currentPlayerId;
  const selectedGame = room.availableGames.find((g) => g.id === room.selectedGameId);

  const connectedPlayers = room.players.filter((p) => p.isConnected);
  const minPlayers = selectedGame?.minPlayers ?? 2;
  const maxPlayers = selectedGame?.maxPlayers ?? room.maxPlayers;
  const unreadyNonHosts = connectedPlayers.filter((p) => !p.isHost && !p.isReady);

  const isSpyGame = room.selectedGameId === SPY_GAME_ID;
  const spySettings = parseSpySettings(room.gameSettings);
  const canSelectTwoSpies = connectedPlayers.length >= 9;
  const isBluffGame = room.selectedGameId === BLUFF_GAME_ID;
  const bluffSettings = parseBluffSettings(room.gameSettings);
  const isDrawGame = room.selectedGameId === DRAW_GAME_ID;
  const drawSettings = parseDrawSettings(room.gameSettings);
  const isMafiaGame = room.selectedGameId === MAFIA_GAME_ID;
  const mafiaSettings = parseMafiaSettings(room.gameSettings);
  const isWordChainGame = room.selectedGameId === WORD_CHAIN_GAME_ID;
  const wordChainSettings = parseWordChainSettings(room.gameSettings);
  const isTelephoneGame = room.selectedGameId === TELEPHONE_GAME_ID;
  const telephoneSettings = parseTelephoneSettings(room.gameSettings);

  let startDisabledReason: string | null = null;
  if (connectedPlayers.length < minPlayers) {
    startDisabledReason = `En az ${minPlayers} bağlı oyuncu gerekli (${connectedPlayers.length}/${minPlayers}).`;
  } else if (connectedPlayers.length > maxPlayers) {
    startDisabledReason = `Bu oyun en fazla ${maxPlayers} oyuncu destekliyor.`;
  } else if (unreadyNonHosts.length > 0) {
    startDisabledReason = `${unreadyNonHosts.length} oyuncu henüz hazır değil.`;
  } else if (isSpyGame && spySettings.spyCount === 2 && !canSelectTwoSpies) {
    startDisabledReason = '2 ajan seçeneği için en az 9 bağlı oyuncu gerekli.';
  }

  const handleCopyLink = async () => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/oda/${room.code}`
        : `/oda/${room.code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API kısıtlıysa sessiz geç
    }
  };

  const updateSpyField = (patch: Partial<SpyGameSettings>) => {
    void onUpdateGameSettings({
      ...spySettings,
      ...patch,
    });
  };

  const updateBluffField = (patch: Partial<BluffGameSettings>) => {
    void onUpdateGameSettings({
      ...bluffSettings,
      ...patch,
    });
  };

  const updateDrawField = (patch: Partial<DrawGameSettings>) => {
    void onUpdateGameSettings({
      ...drawSettings,
      ...patch,
    });
  };

  const updateMafiaField = (patch: Partial<MafiaGameSettings>) => {
    void onUpdateGameSettings({
      ...mafiaSettings,
      ...patch,
    });
  };

  const updateWordChainField = (patch: Partial<WordChainSettings>) => {
    void onUpdateGameSettings({
      ...wordChainSettings,
      ...patch,
    });
  };

  const updateTelephoneField = (patch: Partial<TelephoneGameSettings>) => {
    void onUpdateGameSettings({
      ...telephoneSettings,
      ...patch,
    });
  };

  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Oda Kodu Kartı */}
      <section className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5 text-center shadow-xl">
        <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
          Oda Kodu
        </span>
        <div className="font-mono text-5xl font-black tracking-[0.25em] text-white">
          {room.code}
        </div>
        <button
          type="button"
          onClick={() => void handleCopyLink()}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 active:scale-[0.99]"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" />
              Link Kopyalandı! (/oda/{room.code})
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-violet-400" />
              Davet Linkini Kopyala (/oda/{room.code})
            </>
          )}
        </button>
      </section>

      {/* Oyun Seçimi */}
      <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Seçili Oyun</h2>
          {selectedGame ? (
            <span className="rounded-lg bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-300">
              {selectedGame.minPlayers}-{selectedGame.maxPlayers} Oyuncu
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          {room.availableGames.map((game) => {
            const isSelected = game.id === room.selectedGameId;
            return (
              <button
                key={game.id}
                type="button"
                disabled={!isHost || isActionPending}
                onClick={() => void onSelectGame(game.id)}
                className={`flex flex-col gap-1 rounded-xl border p-4 text-left transition ${
                  isSelected
                    ? 'border-violet-500 bg-violet-500/15 text-white'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700'
                } disabled:cursor-default`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{game.name}</span>
                  {isSelected ? (
                    <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-xs font-semibold text-violet-300">
                      Seçili
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-zinc-400">{game.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ajan Kim? Oyun Ayarları */}
      {isSpyGame ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
            </div>
            {!isHost ? (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                Salt okunur
              </span>
            ) : null}
          </div>

          {isHost ? (
            <div className="flex flex-col gap-3.5">
              {/* Tur Sayısı */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Tur Sayısı</span>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateSpyField({ roundCount: count })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        spySettings.roundCount === count
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>

              {/* Soru Turu Süresi */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Soru Turu Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {([3, 5, 8] as const).map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateSpyField({ questionDurationMinutes: minutes })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        spySettings.questionDurationMinutes === minutes
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {minutes} dk
                    </button>
                  ))}
                </div>
              </div>

              {/* Ajan Sayısı */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Ajan Sayısı</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => updateSpyField({ spyCount: 1 })}
                    className={`h-11 rounded-xl border text-sm font-bold transition ${
                      spySettings.spyCount === 1
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    1 Ajan
                  </button>
                  <button
                    type="button"
                    disabled={isActionPending || (!canSelectTwoSpies && spySettings.spyCount !== 2)}
                    onClick={() => updateSpyField({ spyCount: 2 })}
                    className={`h-11 rounded-xl border text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      spySettings.spyCount === 2
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    2 Ajan (9+ kişi)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Tur</div>
                <div className="mt-0.5 text-sm font-bold text-white">{spySettings.roundCount}</div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Süre</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {spySettings.questionDurationMinutes} dk
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Ajan</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {spySettings.spyCount} Ajan
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Yalan Makinesi Oyun Ayarları */}
      {isBluffGame ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
            </div>
            {!isHost ? (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                Salt okunur
              </span>
            ) : null}
          </div>

          {isHost ? (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Soru Sayısı</span>
                <div className="grid grid-cols-3 gap-2">
                  {([5, 7, 10] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateBluffField({ questionCount: count })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        bluffSettings.questionCount === count
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {count} Soru
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Yazma Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {([30, 45, 60] as const).map((seconds) => (
                    <button
                      key={seconds}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateBluffField({ writingDurationSeconds: seconds })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        bluffSettings.writingDurationSeconds === seconds
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {seconds} sn
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Soru Sayısı</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {bluffSettings.questionCount} Soru
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Yazma Süresi</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {bluffSettings.writingDurationSeconds} sn
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Çiz & Tahmin Et Oyun Ayarları */}
      {isDrawGame ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
            </div>
            {!isHost ? (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                Salt okunur
              </span>
            ) : null}
          </div>

          {isHost ? (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">
                  Tur Sayısı (Herkes 1 Kez Çizer)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([1, 2, 3] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateDrawField({ roundCount: count })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        drawSettings.roundCount === count
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {count} Tur
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Çizim Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {([60, 80, 100] as const).map((seconds) => (
                    <button
                      key={seconds}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateDrawField({ drawDurationSeconds: seconds })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        drawSettings.drawDurationSeconds === seconds
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {seconds} sn
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Tur Sayısı</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {drawSettings.roundCount} Tur
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Çizim Süresi</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {drawSettings.drawDurationSeconds} sn
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Mafya / Kasaba Oyun Ayarları */}
      {isMafiaGame ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
            </div>
            {!isHost ? (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                Salt okunur
              </span>
            ) : null}
          </div>

          {isHost ? (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Tartışma Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {([60, 120, 180] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateMafiaField({ discussionDurationSeconds: sec })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        mafiaSettings.discussionDurationSeconds === sec
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {sec} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Gece Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {([30, 45, 60] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateMafiaField({ nightDurationSeconds: sec })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        mafiaSettings.nightDurationSeconds === sec
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {sec} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() =>
                    updateMafiaField({ enableSpecialRoles: !mafiaSettings.enableSpecialRoles })
                  }
                  className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    mafiaSettings.enableSpecialRoles
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  <span>Doktor & Dedektif</span>
                  <span className="mt-0.5 text-[11px] opacity-80">
                    {mafiaSettings.enableSpecialRoles ? 'Açık' : 'Kapalı'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() =>
                    updateMafiaField({ revealRoleOnDeath: !mafiaSettings.revealRoleOnDeath })
                  }
                  className={`flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    mafiaSettings.revealRoleOnDeath
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  <span>Ölünce Rolü Göster</span>
                  <span className="mt-0.5 text-[11px] opacity-80">
                    {mafiaSettings.revealRoleOnDeath ? 'Açık' : 'Kapalı'}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Tartışma</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {mafiaSettings.discussionDurationSeconds} sn
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Gece</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {mafiaSettings.nightDurationSeconds} sn
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Özel Roller</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {mafiaSettings.enableSpecialRoles ? 'Açık' : 'Kapalı'}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Ölünce Rol</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {mafiaSettings.revealRoleOnDeath ? 'Açık' : 'Kapalı'}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Kelime Zinciri Oyun Ayarları */}
      {isWordChainGame ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
            </div>
            {!isHost ? (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                Salt okunur
              </span>
            ) : null}
          </div>

          {isHost ? (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Başlangıç Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {WORD_CHAIN_INITIAL_DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateWordChainField({ initialDurationSeconds: sec })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        wordChainSettings.initialDurationSeconds === sec
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {sec} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Tur Sayısı</span>
                <div className="grid grid-cols-3 gap-2">
                  {WORD_CHAIN_ROUND_COUNT_OPTIONS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateWordChainField({ roundCount: count })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        wordChainSettings.roundCount === count
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {count} Tur
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={isActionPending}
                onClick={() => updateWordChainField({ speedUp: !wordChainSettings.speedUp })}
                className={`flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  wordChainSettings.speedUp
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                    : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                }`}
              >
                <span>Hızlanma (Her 10 kelimede -1 sn, min 7 sn)</span>
                <span className="rounded-md bg-black/25 px-2 py-0.5 text-[11px]">
                  {wordChainSettings.speedUp ? 'Açık' : 'Kapalı'}
                </span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Süre</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {wordChainSettings.initialDurationSeconds} sn
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Tur</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {wordChainSettings.roundCount}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Hızlanma</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {wordChainSettings.speedUp ? 'Açık' : 'Kapalı'}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Çizim Telefonu Oyun Ayarları */}
      {isTelephoneGame ? (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-bold text-white">Oyun Ayarları</h2>
            </div>
            {!isHost ? (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                Salt okunur
              </span>
            ) : null}
          </div>

          {isHost ? (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Zincir Uzunluğu</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['short', 'medium', 'long'] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateTelephoneField({ chainLength: len })}
                      className={`h-11 rounded-xl border text-xs font-bold transition ${
                        telephoneSettings.chainLength === len
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {CHAIN_LENGTH_LABELS[len]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Yazma Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {TELEPHONE_WRITE_DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateTelephoneField({ writeDurationSeconds: sec })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        telephoneSettings.writeDurationSeconds === sec
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {sec} sn
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-zinc-400">Çizim Süresi</span>
                <div className="grid grid-cols-3 gap-2">
                  {TELEPHONE_DRAW_DURATION_OPTIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={isActionPending}
                      onClick={() => updateTelephoneField({ drawDurationSeconds: sec })}
                      className={`h-11 rounded-xl border text-sm font-bold transition ${
                        telephoneSettings.drawDurationSeconds === sec
                          ? 'border-violet-500 bg-violet-600 text-white'
                          : 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      {sec} sn
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Zincir</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {CHAIN_LENGTH_LABELS[telephoneSettings.chainLength]}
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Yazma</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {telephoneSettings.writeDurationSeconds} sn
                </div>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5">
                <div className="text-[11px] text-zinc-400">Çizim</div>
                <div className="mt-0.5 text-sm font-bold text-white">
                  {telephoneSettings.drawDurationSeconds} sn
                </div>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Oyuncu Listesi */}
      <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Oyuncular</h2>
          <span className="text-xs font-medium text-zinc-400">
            {room.players.length}/{room.maxPlayers}
          </span>
        </div>

        <ul className="flex flex-col gap-2">
          {room.players.map((player) => {
            const isSelf = player.id === currentPlayerId;
            return (
              <li
                key={player.id}
                className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2.5"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold text-white">{player.nickname}</span>
                    {isSelf ? (
                      <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                        Sen
                      </span>
                    ) : null}
                    {player.isHost ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                        <Crown className="h-3 w-3" />
                        Host
                      </span>
                    ) : null}
                  </div>
                  {!player.isConnected ? (
                    <span className="inline-flex items-center gap-1 text-xs text-rose-400">
                      <WifiOff className="h-3 w-3" />
                      Çevrimdışı (bekleniyor...)
                    </span>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!player.isHost ? (
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        player.isReady
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {player.isReady ? 'Hazır' : 'Bekliyor'}
                    </span>
                  ) : null}

                  {isHost && !isSelf ? (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() => void onKickPlayer(player.id)}
                      title={`${player.nickname} oyuncusunu at`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <UserX className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Başparmak Erişimli Alt Kontroller */}
      <section className="flex flex-col gap-3">
        {!isHost && currentPlayer ? (
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onToggleReady(!currentPlayer.isReady)}
            className={`h-14 w-full rounded-xl px-5 text-base font-bold transition active:scale-[0.99] disabled:opacity-50 ${
              currentPlayer.isReady
                ? 'border border-zinc-700 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            {currentPlayer.isReady ? 'Hazır Değilim' : 'Hazırım!'}
          </button>
        ) : null}

        {isHost ? (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={isActionPending || startDisabledReason !== null}
              onClick={() => void onStartGame()}
              className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-base font-bold text-white transition hover:bg-violet-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-5 w-5" />
              Oyunu Başlat
            </button>
            {startDisabledReason ? (
              <p className="text-center text-xs text-zinc-400">{startDisabledReason}</p>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          disabled={isActionPending}
          onClick={() => void onLeaveRoom()}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          Odadan Ayrıl
        </button>
      </section>
    </div>
  );
}
