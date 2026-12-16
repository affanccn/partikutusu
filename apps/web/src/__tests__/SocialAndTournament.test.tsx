import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT_EVENTS,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  ROOM_REACTION_EMOJIS,
  SERVER_EVENTS,
  type GameSummary,
  type LobbyRandomPickPayload,
  type PublicPlayer,
  type PublicTournamentState,
  type RoomReactionPayload,
} from '@parti/shared';
import { AppearancePicker } from '../components/AppearancePicker';
import { PlayerBadge, PlayerList } from '../components/PlayerBadge';
import { RandomGameWheelModal } from '../components/RandomGameWheelModal';
import { RoomPlayersProvider } from '../components/RoomPlayersContext';
import { RoomReactionsLayer } from '../components/RoomReactionsLayer';
import { TournamentSetupPanel } from '../components/TournamentSetupPanel';
import { TournamentStageView } from '../components/TournamentStageView';

const mockEmit = vi.fn();
const socketListeners = new Map<string, Set<(...args: unknown[]) => void>>();

vi.mock('../lib/socket', () => ({
  getSocket: () => ({
    connected: true,
    emit: mockEmit,
    on: (event: string, fn: (...args: unknown[]) => void) => {
      if (!socketListeners.has(event)) {
        socketListeners.set(event, new Set());
      }
      socketListeners.get(event)!.add(fn);
    },
    off: (event: string, fn: (...args: unknown[]) => void) => {
      socketListeners.get(event)?.delete(fn);
    },
  }),
}));

function triggerSocketEvent(event: string, payload: unknown) {
  for (const fn of socketListeners.get(event) ?? []) {
    fn(payload);
  }
}

async function runAxeA11y(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
    },
  });
  return results.violations;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const SAMPLE_PLAYERS: PublicPlayer[] = [
  {
    id: 'p1',
    nickname: 'Ece',
    avatar: '🦊',
    color: 'amber',
    isHost: true,
    isReady: true,
    isConnected: true,
  },
  {
    id: 'p2',
    nickname: 'Mert',
    avatar: '🚀',
    color: 'indigo',
    isHost: false,
    isReady: true,
    isConnected: false,
  },
  {
    id: 'p3',
    nickname: 'Bot-1',
    avatar: '🐼',
    color: 'emerald',
    isHost: false,
    isReady: true,
    isConnected: true,
    isBot: true,
  },
];

const SAMPLE_GAMES: GameSummary[] = [
  {
    id: 'secret-counter',
    name: 'Gizli Sayaç',
    description: 'Ortak sayaç ve gizli sayı',
    minPlayers: 2,
    maxPlayers: 12,
    tags: ['refleks'],
    estimatedMinutes: 3,
    matchFormat: 'all-players',
  },
  {
    id: 'herd',
    name: 'Sürü',
    description: 'Çoğunlukla aynı şıkkı seç',
    minPlayers: 3,
    maxPlayers: 4,
    tags: ['yazi'],
    estimatedMinutes: 5,
    matchFormat: 'all-players',
  },
  {
    id: 'draw-game',
    name: 'Çiz & Tahmin Et',
    description: 'Çizerek anlat',
    minPlayers: 2,
    maxPlayers: 12,
    tags: ['cizim'],
    estimatedMinutes: 8,
    matchFormat: 'all-players',
  },
  {
    id: 'word-chain',
    name: 'Kelime Zinciri',
    description: 'Son harften kelime türet',
    minPlayers: 2,
    maxPlayers: 12,
    tags: ['kelime'],
    estimatedMinutes: 6,
    matchFormat: 'all-players',
  },
  {
    id: 'mafia-game',
    name: 'Mafya / Kasaba',
    description: 'Gece mafya gündüz oylama',
    minPlayers: 5,
    maxPlayers: 12,
    tags: ['blof'],
    estimatedMinutes: 15,
    matchFormat: 'all-players',
  },
];

describe('Sosyal Özellikler & Turnuva — Bileşen ve Erişilebilirlik Testleri', () => {
  beforeEach(() => {
    mockEmit.mockReset();
    socketListeners.clear();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('PLAYER_COLORS içindeki 12 rengin tamamı WCAG AA (>= 4.5:1) kontrastını sağlar ve 40 benzersiz avatar vardır', () => {
    expect(PLAYER_COLORS.length).toBe(12);
    expect(PLAYER_AVATARS.length).toBe(40);
    expect(new Set(PLAYER_AVATARS).size).toBe(40);

    for (const color of PLAYER_COLORS) {
      const ratio = contrastRatio(color.textHex, color.bgHex);
      expect(
        ratio,
        `${color.id} (${color.bgHex} / ${color.textHex}) kontrastı >= 4.5`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('AppearancePicker: radiogroup semantiği, klavye ok tuşları, alınmış renk engeli ve axe-core 0 ihlal', async () => {
    const onChangeAvatar = vi.fn();
    const onChangeColor = vi.fn();

    const { container } = render(
      <main>
        <AppearancePicker
          avatar="🦊"
          color="amber"
          nicknamePreview="Ece"
          takenColors={new Set(['rose'])}
          onChangeAvatar={onChangeAvatar}
          onChangeColor={onChangeColor}
        />
      </main>,
    );

    const groups = screen.getAllByRole('radiogroup');
    expect(groups.length).toBe(2);

    // Alınmış renk (rose = Mercan) devre dışı olmalı
    const roseRadio = screen.getByRole('radio', { name: /Mercan/i });
    expect((roseRadio as HTMLButtonElement).disabled).toBe(true);

    // Klavye sağ ok ile alınmış rengi atlayıp sonraki müsait renge (violet) geçebilmeli
    const amberRadio = screen.getByRole('radio', { name: /^Altın$/i });
    fireEvent.keyDown(amberRadio, { key: 'ArrowRight' });
    expect(onChangeColor).toHaveBeenCalledTimes(1);
    expect(onChangeColor).toHaveBeenCalledWith('violet');

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('PlayerBadge ve PlayerList: avatar, durum rozetleri (host, çevrimdışı, elendi, izleyici, bot) ve axe-core 0 ihlal', async () => {
    const { container } = render(
      <RoomPlayersProvider players={SAMPLE_PLAYERS} hostPlayerId="p1">
        <main>
          <PlayerBadge
            playerId="p1"
            nickname="Ece"
            isSelf
            isEliminated
            isSpectator
            subtitle="12 puan"
          />
          <PlayerList
            items={SAMPLE_PLAYERS.map((p) => ({
              id: p.id,
              nickname: p.nickname,
              isConnected: p.isConnected,
              isHost: p.isHost,
              isBot: p.isBot,
            }))}
            currentPlayerId="p1"
          />
        </main>
      </RoomPlayersProvider>,
    );

    expect(screen.getAllByText('Ece').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Elendi')).toBeTruthy();
    expect(screen.getByText('İzleyici')).toBeTruthy();
    expect(screen.getByText('Çevrimdışı')).toBeTruthy();
    expect(screen.getByText('Bot')).toBeTruthy();

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('RoomReactionsLayer: tepki gönderir, en fazla 10 baloncuk gösterir, gizle ayarını saklar ve axe-core 0 ihlal', async () => {
    const { container } = render(
      <main>
        <RoomReactionsLayer players={SAMPLE_PLAYERS} />
      </main>,
    );

    // Tepki menüsünü aç ve emoji gönder
    fireEvent.click(screen.getByRole('button', { name: /Emoji tepkisi gönder/i }));
    fireEvent.click(
      screen.getByRole('button', { name: `Tepki gönder: ${ROOM_REACTION_EMOJIS[0]}` }),
    );
    expect(mockEmit).toHaveBeenCalledWith(CLIENT_EVENTS.ROOM_REACTION_SEND, {
      emoji: ROOM_REACTION_EMOJIS[0],
    });

    // 15 tepki gelsin -> aynı anda en fazla 10 baloncuk DOM'da olmalı
    for (let i = 0; i < 15; i += 1) {
      const payload: RoomReactionPayload = {
        playerId: 'p1',
        emoji: ROOM_REACTION_EMOJIS[i % ROOM_REACTION_EMOJIS.length]!,
        ts: 1000 + i,
      };
      triggerSocketEvent(SERVER_EVENTS.ROOM_REACTION, payload);
    }

    const bubbleHost = container.querySelector('[aria-hidden="true"].fixed');
    expect(bubbleHost?.children.length ?? 0).toBeLessThanOrEqual(10);

    // Tepkileri gizle ayarı localStorage'a yazılır
    fireEvent.click(screen.getByRole('button', { name: /Tepkileri gizle/i }));
    expect(localStorage.getItem('parti-kutusu:hide-reactions:v1')).toBe('1');

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('RandomGameWheelModal: seçilen oyunu ve host eylemlerini gösterir, axe-core 0 ihlal', async () => {
    const pick: LobbyRandomPickPayload = {
      pickedGameId: SAMPLE_GAMES[0]!.id,
      candidates: SAMPLE_GAMES.slice(0, 3).map((g) => g.id),
      filter: { duration: 'short', tag: 'any' },
      pickedAt: Date.now(),
    };
    const onStart = vi.fn().mockResolvedValue(undefined);
    const onSpinAgain = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    const { container } = render(
      <RandomGameWheelModal
        pick={pick}
        isHost
        isActionPending={false}
        onStartPickedGame={onStart}
        onSpinAgain={onSpinAgain}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('TournamentSetupPanel: uyumsuz oyunu sebeple devre dışı bırakır, rastgele doldurur ve axe-core 0 ihlal', async () => {
    const onStartTournament = vi.fn().mockResolvedValue(undefined);

    const { container } = render(
      <main>
        <TournamentSetupPanel
          availableGames={SAMPLE_GAMES}
          connectedPlayerCount={3}
          unreadyCount={0}
          isHost
          isActionPending={false}
          onStartTournament={onStartTournament}
        />
      </main>,
    );

    // Mafya 5 kişi ister -> 3 oyuncuda sebep metni görünmeli
    expect(screen.getByText(/Bu oyun 5 kişi ister/i)).toBeTruthy();

    // Rastgele Doldur -> 3 uyumlu oyunu seçer ve Turnuvayı Başlat aktifleşir
    fireEvent.click(screen.getByRole('button', { name: /Rastgele Doldur/i }));
    const startBtn = screen.getByRole('button', { name: /Turnuvayı Başlat/i });
    expect((startBtn as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(startBtn);
    expect(onStartTournament).toHaveBeenCalledTimes(1);

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('TournamentStageView: BETWEEN_GAMES ara ekranı ve sayfa içi erken bitirme onay penceresi + FINAL podyumu (axe-core 0 ihlal)', async () => {
    const onEndEarly = vi.fn().mockResolvedValue(undefined);
    const baseTournament: PublicTournamentState = {
      phase: 'BETWEEN_GAMES',
      currentGameIndex: 1,
      totalGames: 3,
      games: [
        {
          index: 0,
          gameId: 'secret-counter',
          gameName: 'Gizli Sayaç',
          matchFormat: 'all-players',
          status: 'completed',
          results: [
            { playerId: 'p1', rank: 1, pointsEarned: 3 },
            { playerId: 'p2', rank: 2, pointsEarned: 2 },
            { playerId: 'p3', rank: 3, pointsEarned: 1 },
          ],
        },
        {
          index: 1,
          gameId: 'herd',
          gameName: 'Sürü',
          matchFormat: 'all-players',
          status: 'pending',
        },
        {
          index: 2,
          gameId: 'draw-game',
          gameName: 'Çiz & Tahmin Et',
          matchFormat: 'all-players',
          status: 'pending',
        },
      ],
      participants: [
        {
          playerId: 'p1',
          nickname: 'Ece',
          totalPoints: 3,
          gameWins: 1,
          lastGameRank: 1,
          hasLeft: false,
        },
        {
          playerId: 'p2',
          nickname: 'Mert',
          totalPoints: 2,
          gameWins: 0,
          lastGameRank: 2,
          hasLeft: false,
        },
        {
          playerId: 'p3',
          nickname: 'Bot-1',
          totalPoints: 1,
          gameWins: 0,
          lastGameRank: 3,
          hasLeft: false,
        },
      ],
      activeSubMatch: null,
      subMatchSchedule: [],
      subMatchPoints: {},
      phaseEndsAt: Date.now() + 10_000,
      serverNow: Date.now(),
      winnerIds: [],
      statusMessage: 'Sıradaki oyun: Sürü',
    };

    const { container, rerender } = render(
      <RoomPlayersProvider players={SAMPLE_PLAYERS} hostPlayerId="p1">
        <main>
          <TournamentStageView
            tournament={baseTournament}
            players={SAMPLE_PLAYERS}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onContinue={vi.fn().mockResolvedValue(undefined)}
            onEndEarly={onEndEarly}
            onRematch={vi.fn().mockResolvedValue(undefined)}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
            onChangeAppearance={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    // Sayfa içi onay modalı (window.confirm yok)
    fireEvent.click(screen.getByRole('button', { name: /Turnuvayı Bitir/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Evet, Bitir/i }));
    expect(onEndEarly).toHaveBeenCalledTimes(1);

    const violationsBetween = await runAxeA11y(container);
    expect(violationsBetween).toEqual([]);

    // FINAL fazında podyum ve Rövanş butonu
    rerender(
      <RoomPlayersProvider players={SAMPLE_PLAYERS} hostPlayerId="p1">
        <main>
          <TournamentStageView
            tournament={{ ...baseTournament, phase: 'FINAL', winnerIds: ['p1'] }}
            players={SAMPLE_PLAYERS}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onContinue={vi.fn().mockResolvedValue(undefined)}
            onEndEarly={onEndEarly}
            onRematch={vi.fn().mockResolvedValue(undefined)}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
            onChangeAppearance={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    expect(screen.getByRole('button', { name: /Rövanş/i })).toBeTruthy();
    const violationsFinal = await runAxeA11y(container);
    expect(violationsFinal).toEqual([]);
  });
});
