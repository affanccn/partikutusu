import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_FLAG_CAPITAL_SETTINGS,
  createInitialCheckersBoard,
  createInitialMangalaBoard,
  createOkey106TileSet,
  deriveOkeySpec,
  getLegalCheckersSteps,
  type FlagCapitalPrivateState,
  type FlagCapitalPublicState,
  type MangalaPrivateState,
  type MangalaPublicState,
  type Okey101PrivateState,
  type Okey101PublicState,
  type PistiPrivateState,
  type PistiPublicState,
  type PublicPlayer,
  type TurkishCheckersPrivateState,
  type TurkishCheckersPublicState,
} from '@parti/shared';
import { FlagImage, FlagOrEmoji } from '../components/FlagImage';
import { RoomPlayersProvider } from '../components/RoomPlayersContext';
import { FlagCapitalCatalogClient } from '../components/flagCapital/FlagCapitalCatalogClient';
import { FlagCapitalSoloGame } from '../components/flagCapital/FlagCapitalSoloGame';
import { FlagCapitalGameView } from '../components/games/FlagCapitalGameView';
import { MangalaGameView } from '../components/games/MangalaGameView';
import { Okey101GameView } from '../components/games/Okey101GameView';
import { PistiGameView } from '../components/games/PistiGameView';
import { TurkishCheckersGameView } from '../components/games/TurkishCheckersGameView';

async function runAxeA11y(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
    },
  });
  return results.violations;
}

const TEST_PLAYERS: PublicPlayer[] = [
  {
    id: 'p1',
    nickname: 'Ada',
    avatar: '🦊',
    color: 'amber',
    isHost: true,
    isReady: true,
    isConnected: true,
  },
  {
    id: 'p2',
    nickname: 'Bora',
    avatar: '🚀',
    color: 'indigo',
    isHost: false,
    isReady: true,
    isConnected: true,
  },
];

describe('Yeni Oyunlar (Bayrak/Başkent, Pişti, Mangala, Türk Daması, 101 Okey) — Bileşen & A11y Testleri', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('FlagImage & FlagOrEmoji: soru modunda alt metni ülke adını SIZDIRMAZ, CLS için boyutlar açık, bayrak emojisi SVG olur', async () => {
    const { container } = render(
      <main>
        <FlagImage isoCode="tr" hideCountryName countryName="Türkiye" width={200} height={150} />
        <FlagImage isoCode="jp" countryName="Japonya" width={40} height={30} />
        <FlagOrEmoji value="🇩🇪" countryName="Almanya" width={32} height={24} />
      </main>,
    );

    const imgs = container.querySelectorAll('img');
    expect(imgs.length).toBe(3);

    // Soru bayrağı ülke adını ASLA sızdırmaz
    expect(imgs[0]?.getAttribute('src')).toBe('/flags/tr.svg');
    expect(imgs[0]?.getAttribute('alt')).toBe('Bir ülkenin bayrağı');
    expect(imgs[0]?.getAttribute('alt')).not.toContain('Türkiye');
    expect(imgs[0]?.getAttribute('width')).toBe('200');
    expect(imgs[0]?.getAttribute('height')).toBe('150');

    // Bilgilendirici bayrak
    expect(imgs[1]?.getAttribute('src')).toBe('/flags/jp.svg');
    expect(imgs[1]?.getAttribute('alt')).toBe('Japonya bayrağı');

    // Emoji -> self-hosted SVG
    expect(imgs[2]?.getAttribute('src')).toBe('/flags/de.svg');
    expect(imgs[2]?.getAttribute('alt')).toBe('Almanya bayrağı');

    expect(await runAxeA11y(container)).toEqual([]);
  });

  it('Bayrak ve Başkent (Tek Kişilik): katalog ve 3 Can oyunu dinamik veriyle açılır, klavye 1 tuşuyla cevap verir, axe-core 0 ihlal', async () => {
    const { container: catContainer } = render(
      <main>
        <FlagCapitalCatalogClient />
      </main>,
    );
    expect(screen.getByRole('heading', { name: /Bayrak ve Başkent/i })).toBeTruthy();
    expect(await runAxeA11y(catContainer)).toEqual([]);
    cleanup();

    const { container } = render(
      <main>
        <FlagCapitalSoloGame mode="uc-can" initialQuestionType="flag-to-country" />
      </main>,
    );

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Bir ülkenin bayrağı' })).toBeTruthy();
      expect(screen.getAllByRole('button').length).toBeGreaterThanOrEqual(4);
    });

    // React useEffect (window keydown dinleyicisi) commit sonrası bağlansın
    await new Promise((resolve) => setTimeout(resolve, 30));

    // Klavye kısayolu (1) ile ilk şıkkı cevapla
    fireEvent.keyDown(window, { key: '1' });

    await waitFor(() => {
      const liveText = container.textContent ?? '';
      expect(liveText.includes('Doğru!') || liveText.includes('Yanlış!')).toBe(true);
    });

    expect(await runAxeA11y(container)).toEqual([]);
  });

  it('FlagCapitalGameView (Çok Oyunculu): şık seçince SUBMIT_ANSWER gönderir, soru bayrağı isim sızdırmaz, axe-core 0 ihlal', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const now = Date.now();
    const pub: FlagCapitalPublicState = {
      phase: 'QUESTION',
      roundIndex: 0,
      totalRounds: 10,
      questionType: 'flag-to-country',
      promptText: 'Bu bayrak hangi ülkeye ait?',
      flagIsoCode: 'fr',
      options: [
        { id: 'fr', label: 'Fransa' },
        { id: 'it', label: 'İtalya' },
        { id: 'nl', label: 'Hollanda' },
        { id: 'be', label: 'Belçika' },
      ],
      submittedCount: 0,
      totalActiveCount: 2,
      reveal: null,
      players: [
        {
          id: 'p1',
          nickname: 'Ada',
          score: 0,
          correctCount: 0,
          streak: 0,
          isConnected: true,
          isRemoved: false,
        },
        {
          id: 'p2',
          nickname: 'Bora',
          score: 0,
          correctCount: 0,
          streak: 0,
          isConnected: true,
          isRemoved: false,
        },
      ],
      phaseEndsAt: now + 15_000,
      serverNow: now,
      winnerIds: [],
      statusMessage: null,
      settings: DEFAULT_FLAG_CAPITAL_SETTINGS,
    };
    const priv: FlagCapitalPrivateState = {
      hasSubmitted: false,
      myOptionId: null,
    };

    const { container } = render(
      <RoomPlayersProvider players={TEST_PLAYERS} hostPlayerId="p1">
        <main>
          <FlagCapitalGameView
            publicState={pub}
            privateState={priv}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onAction={onAction}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    const flagImg = screen.getByRole('img', { name: 'Bir ülkenin bayrağı' });
    expect(flagImg.getAttribute('src')).toBe('/flags/fr.svg');

    fireEvent.click(screen.getByRole('button', { name: /Fransa/i }));
    expect(onAction).toHaveBeenCalledWith({ type: 'SUBMIT_ANSWER', optionId: 'fr' });
    expect(await runAxeA11y(container)).toEqual([]);
  });

  it('PistiGameView: eldeki kart tıklanınca PLAY_CARD gönderir, axe-core 0 ihlal', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const now = Date.now();
    const pub: PistiPublicState = {
      phase: 'PLAYING',
      handIndex: 0,
      totalHands: 3,
      deckRemaining: 40,
      tablePileCount: 4,
      hiddenBottomCount: 3,
      tableTopCard: { id: 'hearts-7', suit: 'hearts', rank: '7' },
      currentTurnPlayerId: 'p1',
      currentTurnNickname: 'Ada',
      lastEvent: null,
      players: [
        {
          id: 'p1',
          nickname: 'Ada',
          score: 0,
          handCount: 4,
          capturedCount: 0,
          pistiCount: 0,
          valePistiCount: 0,
          isConnected: true,
          isRemoved: false,
        },
        {
          id: 'p2',
          nickname: 'Bora',
          score: 0,
          handCount: 4,
          capturedCount: 0,
          pistiCount: 0,
          valePistiCount: 0,
          isConnected: true,
          isRemoved: false,
        },
      ],
      handResult: null,
      phaseEndsAt: now + 25_000,
      serverNow: now,
      winnerIds: [],
      statusMessage: null,
    };
    const priv: PistiPrivateState = {
      hand: [
        { id: 'spades-7', suit: 'spades', rank: '7' },
        { id: 'clubs-2', suit: 'clubs', rank: '2' },
        { id: 'diamonds-10', suit: 'diamonds', rank: '10' },
        { id: 'hearts-J', suit: 'hearts', rank: 'J' },
      ],
      isMyTurn: true,
    };

    const { container } = render(
      <RoomPlayersProvider players={TEST_PLAYERS} hostPlayerId="p1">
        <main>
          <PistiGameView
            publicState={pub}
            privateState={priv}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onAction={onAction}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Maça 7/i }));
    expect(onAction).toHaveBeenCalledWith({ type: 'PLAY_CARD', cardId: 'spades-7' });
    expect(await runAxeA11y(container)).toEqual([]);
  });

  it('MangalaGameView: kendi kuyusuna tıklayınca SOW gönderir, axe-core 0 ihlal', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const now = Date.now();
    const pub: MangalaPublicState = {
      phase: 'PLAYING',
      board: createInitialMangalaBoard(),
      currentSeat: 0,
      currentTurnPlayerId: 'p1',
      currentTurnNickname: 'Ada',
      legalLocalPits: [0, 1, 2, 3, 4, 5],
      lastMove: null,
      players: [
        { id: 'p1', nickname: 'Ada', seat: 0, score: 0, isConnected: true, isRemoved: false },
        { id: 'p2', nickname: 'Bora', seat: 1, score: 0, isConnected: true, isRemoved: false },
      ],
      phaseEndsAt: now + 30_000,
      serverNow: now,
      winnerIds: [],
      statusMessage: null,
    };
    const priv: MangalaPrivateState = { mySeat: 0, isMyTurn: true };

    const { container } = render(
      <RoomPlayersProvider players={TEST_PLAYERS} hostPlayerId="p1">
        <main>
          <MangalaGameView
            publicState={pub}
            privateState={priv}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onAction={onAction}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Kendi kuyu 1: 4 taş/i }));
    expect(onAction).toHaveBeenCalledWith({ type: 'SOW', pitIndex: 0 });
    expect(await runAxeA11y(container)).toEqual([]);
  });

  it('TurkishCheckersGameView: taş seçip hedef kareye tıklayınca MOVE_STEP gönderir, axe-core 0 ihlal', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const now = Date.now();
    const board = createInitialCheckersBoard();
    const { steps } = getLegalCheckersSteps(board, 0);
    const firstStep = steps[0]!;

    const pub: TurkishCheckersPublicState = {
      phase: 'PLAYING',
      board,
      currentSeat: 0,
      currentTurnPlayerId: 'p1',
      currentTurnNickname: 'Ada',
      legalSteps: steps,
      mustCapture: false,
      activeChain: null,
      lastMoveFrom: null,
      lastMoveTo: null,
      quietPlies: 0,
      players: [
        {
          id: 'p1',
          nickname: 'Ada',
          seat: 0,
          pieceCount: 16,
          kingCount: 0,
          score: 16,
          isConnected: true,
          isRemoved: false,
        },
        {
          id: 'p2',
          nickname: 'Bora',
          seat: 1,
          pieceCount: 16,
          kingCount: 0,
          score: 16,
          isConnected: true,
          isRemoved: false,
        },
      ],
      phaseEndsAt: now + 45_000,
      serverNow: now,
      winnerIds: [],
      isDraw: false,
      statusMessage: null,
    };
    const priv: TurkishCheckersPrivateState = { mySeat: 0, isMyTurn: true };

    const { container } = render(
      <RoomPlayersProvider players={TEST_PLAYERS} hostPlayerId="p1">
        <main>
          <TurkishCheckersGameView
            publicState={pub}
            privateState={priv}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onAction={onAction}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    const fromRow = Math.floor(firstStep.from / 8) + 1;
    const fromCol = (firstStep.from % 8) + 1;
    const toRow = Math.floor(firstStep.to / 8) + 1;
    const toCol = (firstStep.to % 8) + 1;

    fireEvent.click(
      screen.getByRole('button', { name: new RegExp(`Satır ${fromRow} Sütun ${fromCol}`, 'i') }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: new RegExp(`Satır ${toRow} Sütun ${toCol}`, 'i') }),
    );

    expect(onAction).toHaveBeenCalledWith({
      type: 'MOVE_STEP',
      from: firstStep.from,
      to: firstStep.to,
    });
    expect(await runAxeA11y(container)).toEqual([]);
  });

  it('Okey101GameView: 2 sıralı ıstaka ve desteden taş çekme çalışır, axe-core 0 ihlal', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const now = Date.now();
    const tiles = createOkey106TileSet();
    const indicatorTile = tiles[0]!;
    const okeySpec = deriveOkeySpec(indicatorTile);
    const hand = tiles.slice(1, 22);

    const pub: Okey101PublicState = {
      phase: 'PLAYING',
      handIndex: 0,
      totalHands: 3,
      currentTurnPlayerId: 'p1',
      currentTurnNickname: 'Ada',
      turnStage: 'DRAW',
      indicatorTile,
      okeySpec,
      deckRemaining: 62,
      topDiscard: tiles[25]!,
      topDiscardByNickname: 'Bora',
      openedMelds: [],
      players: [
        {
          id: 'p1',
          nickname: 'Ada',
          tileCount: 21,
          hasOpened: false,
          openedMode: null,
          totalPenalty: 0,
          score: 0,
          isConnected: true,
          isRemoved: false,
        },
        {
          id: 'p2',
          nickname: 'Bora',
          tileCount: 21,
          hasOpened: false,
          openedMode: null,
          totalPenalty: 0,
          score: 0,
          isConnected: true,
          isRemoved: false,
        },
      ],
      handResult: null,
      phaseEndsAt: now + 45_000,
      serverNow: now,
      winnerIds: [],
      statusMessage: null,
    };
    const priv: Okey101PrivateState = {
      hand,
      isMyTurn: true,
      turnStage: 'DRAW',
      hasOpened: false,
      openedMode: null,
      lastDrawnTileId: null,
    };

    const { container } = render(
      <RoomPlayersProvider players={TEST_PLAYERS} hostPlayerId="p1">
        <main>
          <Okey101GameView
            publicState={pub}
            privateState={priv}
            currentPlayerId="p1"
            isHost
            isActionPending={false}
            onAction={onAction}
            onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
          />
        </main>
      </RoomPlayersProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Desteden Çek/i }));
    expect(onAction).toHaveBeenCalledWith({ type: 'DRAW_DECK' });
    expect(await runAxeA11y(container)).toEqual([]);
  });
});
