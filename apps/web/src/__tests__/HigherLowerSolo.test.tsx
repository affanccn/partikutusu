import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HIGHER_LOWER_CATEGORIES_META,
  type HigherLowerCategoryMeta,
  type HigherLowerGamePublicState,
  type HigherLowerItem,
} from '@parti/shared';
import { HigherLowerGameView } from '../components/games/HigherLowerGameView';
import { HigherLowerCatalogClient } from '../components/higherLower/HigherLowerCatalogClient';
import { HigherLowerSoloGame } from '../components/higherLower/HigherLowerSoloGame';
import {
  getHigherLowerBest,
  readAllHigherLowerBests,
  saveHigherLowerBest,
} from '../lib/higherLowerStorage';

const MOCK_META: HigherLowerCategoryMeta = {
  id: 'mock-cat',
  title: 'Test Dağları',
  emoji: '⛰️',
  group: 'cografya',
  question: 'Hangi dağ daha yüksek?',
  higherLabel: 'Daha yüksek',
  lowerLabel: 'Daha alçak',
  unit: 'm',
  formatStyle: 'integer',
  sourceLabel: 'Test Kaynağı',
  asOf: 2024,
  isApproximate: false,
  minRatio: 1.25,
  minItems: 25,
  itemCount: 4,
};

const MOCK_ITEMS: HigherLowerItem[] = [
  { id: 'd1', name: 'Küçük Tepe', value: 1_000, emoji: '⛰️', note: 'İlk nokta' },
  { id: 'd2', name: 'Büyük Zirve', value: 5_000, emoji: '🏔️', note: 'Yüksek zirve' },
  { id: 'd3', name: 'Orta Dağ', value: 2_500, emoji: '⛰️', note: 'Orta nokta' },
  { id: 'd4', name: 'Dev Doruk', value: 8_849, emoji: '🏔️', note: 'En yüksek' },
];

vi.mock('@parti/shared/higher-lower/loader', () => ({
  loadHigherLowerCategory: vi.fn(async (id: string) => {
    if (id === 'broken') {
      return null;
    }
    return {
      meta: MOCK_META,
      items: MOCK_ITEMS,
    };
  }),
}));

async function runAxeA11y(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
    },
  });
  return results.violations;
}

describe('Yüksek mi Düşük mü? — Solo UI, Depolama, Çok Oyunculu UI ve Erişilebilirlik', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('localStorage kişisel rekorları saklar, bozuk JSON veya depolama hatasında çökmez', () => {
    expect(getHigherLowerBest('ulke-nufusu', 'classic')).toBe(0);
    const saved = saveHigherLowerBest('ulke-nufusu', 'classic', 7);
    expect(saved).toEqual({ best: 7, isNewRecord: true });
    expect(getHigherLowerBest('ulke-nufusu', 'classic')).toBe(7);

    // Daha düşük skor rekoru ezmemeli
    const lower = saveHigherLowerBest('ulke-nufusu', 'classic', 4);
    expect(lower).toEqual({ best: 7, isNewRecord: false });
    expect(getHigherLowerBest('ulke-nufusu', 'classic')).toBe(7);

    // Bozuk JSON güvenli okunmalı
    window.localStorage.setItem('parti-kutusu:higher-lower-best:v1', '{bozuk-json');
    expect(readAllHigherLowerBests()).toEqual({});

    // Storage erişim hatası fırlatsa bile crash etmemeli
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => saveHigherLowerBest('ulke-nufusu', 'three-lives', 5)).not.toThrow();
  });

  it('HigherLowerCatalogClient tüm kategorileri listeler, Türkçe arama yapar ve axe-core 0 ihlal verir', async () => {
    const { container } = render(
      <main>
        <h1>Yüksek mi Düşük mü?</h1>
        <HigherLowerCatalogClient />
      </main>,
    );

    expect(
      screen.getByText(`Karışık (Tüm ${HIGHER_LOWER_CATEGORIES_META.length} Kategori)`),
    ).toBeTruthy();

    const searchInput = screen.getByLabelText('Kategori ara');
    fireEvent.change(searchInput, { target: { value: 'türkiye illeri' } });
    expect(screen.getByText('Türkiye İllerinin Nüfusu')).toBeTruthy();

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('HigherLowerSoloGame doğru tahminde seri artırır, rekoru kaydeder ve axe-core 0 ihlal verir', async () => {
    // Deterministik: ilk çift olarak d1 (1000) ve d2 (5000) seçilsin
    vi.spyOn(Math, 'random').mockReturnValue(0);

    const { container } = render(
      <main>
        <h1>Test Dağları</h1>
        <HigherLowerSoloGame categoryId="mock-cat" initialMeta={MOCK_META} />
      </main>,
    );

    await waitFor(() => {
      expect(screen.getByText('Küçük Tepe')).toBeTruthy();
    });

    // Sol kartın değeri görünür, sağ kartın değeri henüz görünmez
    expect(screen.getByText('1.000 m')).toBeTruthy();
    expect(screen.queryByText('5.000 m')).toBeNull();

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);

    // Doğru tahmin ("Daha yüksek"): d2 (5000) > d1 (1000)
    fireEvent.click(screen.getByRole('button', { name: 'Daha yüksek' }));

    await waitFor(() => {
      expect(screen.getByText('Seri: 1')).toBeTruthy();
      expect(screen.getByText('Rekor: 1')).toBeTruthy();
    });
    expect(getHigherLowerBest('mock-cat', 'classic')).toBe(1);
  });

  it('HigherLowerSoloGame klasik modda yanlış tahminde oyun sonu ekranına geçer', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);

    render(
      <main>
        <h1>Test Dağları</h1>
        <HigherLowerSoloGame categoryId="mock-cat" initialMeta={MOCK_META} />
      </main>,
    );

    await waitFor(() => {
      expect(screen.getByText('Küçük Tepe')).toBeTruthy();
    });

    // Yanlış tahmin ("Daha alçak"): d2 (5000) aslında daha yüksek
    fireEvent.click(screen.getByRole('button', { name: 'Daha alçak' }));

    await waitFor(
      () => {
        expect(screen.getByText('Oyun Bitti!')).toBeTruthy();
      },
      { timeout: 2_500 },
    );
    expect(screen.getByRole('button', { name: 'Tekrar Oyna' })).toBeTruthy();
  });

  it('HigherLowerGameView çok oyunculu arayüzde tahmini gönderir ve axe-core 0 ihlal verir', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const onReturnToLobby = vi.fn().mockResolvedValue(undefined);

    const publicState: HigherLowerGamePublicState = {
      phase: 'GUESSING',
      roundIndex: 0,
      maxRounds: 20,
      selectedCategoryId: 'ulke-nufusu',
      categoryId: 'ulke-nufusu',
      categoryTitle: 'Ülke Nüfusu',
      categoryEmoji: '🌍',
      question: 'Hangisinin nüfusu daha fazla?',
      higherLabel: 'Daha fazla',
      lowerLabel: 'Daha az',
      sourceLabel: 'BM / Dünya Bankası',
      asOf: 2024,
      isApproximate: true,
      leftCard: {
        id: 'tur',
        name: 'Türkiye',
        flag: '🇹🇷',
        value: 85_700_000,
        formattedValue: '85,7 milyon kişi',
      },
      rightCard: {
        id: 'jpn',
        name: 'Japonya',
        flag: '🇯🇵',
      },
      submittedCount: 0,
      aliveCount: 2,
      players: [
        {
          id: 'p1',
          nickname: 'Ada',
          score: 0,
          lives: 3,
          maxLives: 3,
          currentStreak: 0,
          bestStreak: 0,
          isAlive: true,
          isConnected: true,
          isRemoved: false,
        },
        {
          id: 'p2',
          nickname: 'Mert',
          score: 0,
          lives: 3,
          maxLives: 3,
          currentStreak: 0,
          bestStreak: 0,
          isAlive: true,
          isConnected: true,
          isRemoved: false,
        },
      ],
      reveal: null,
      winnerIds: [],
      phaseEndsAt: Date.now() + 10_000,
      serverNow: Date.now(),
      statusMessage: null,
    };

    const { container } = render(
      <main>
        <h1>Yüksek mi Düşük mü?</h1>
        <HigherLowerGameView
          publicState={publicState}
          privateState={{
            myChoice: null,
            hasSubmitted: false,
            isAlive: true,
            lives: 3,
            currentStreak: 0,
            bestStreak: 0,
          }}
          currentPlayerId="p1"
          isHost
          isActionPending={false}
          onAction={onAction}
          onReturnToLobby={onReturnToLobby}
        />
      </main>,
    );

    expect(screen.getByText('85,7 milyon kişi')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Daha fazla' }));
    expect(onAction).toHaveBeenCalledWith({ type: 'SUBMIT_GUESS', choice: 'higher' });

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });
});
