import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { JoinRoomCard } from '../components/JoinRoomCard';
import { DrawingCanvas } from '../components/games/DrawingCanvas';
import { PartyGameOverCard } from '../components/games/partyGameUi';
import { WhoSaidGameView } from '../components/games/WhoSaidGameView';
import { buildContentSecurityPolicy } from '../lib/csp';

vi.mock('../hooks/useRoom', () => ({
  useConnectionState: () => ({
    status: 'connected',
    isWakingUp: false,
    hasTimedOut: false,
    configError: null,
    mixedContentWarning: null,
    retryNow: vi.fn(),
  }),
}));

async function runAxeA11y(container: HTMLElement) {
  const results = await axe.run(container, {
    rules: {
      // jsdom computed layout/canvas desteklemediği için kontrast oranı aşağıda matematiksel olarak doğrulanır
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
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('CSP ve Erişilebilirlik (axe-core + WCAG AA)', () => {
  afterEach(() => {
    cleanup();
  });

  it('CSP connect-src değeri NEXT_PUBLIC_SERVER_URL için hem https:// hem wss:// içerir', () => {
    const prodCsp = buildContentSecurityPolicy('https://parti-kutusu-server.onrender.com', true);
    expect(prodCsp).toContain('connect-src');
    expect(prodCsp).toContain('blob:');
    expect(prodCsp).toContain('https://parti-kutusu-server.onrender.com');
    expect(prodCsp).toContain('wss://parti-kutusu-server.onrender.com');
    expect(prodCsp).toContain("script-src 'self' 'unsafe-inline'");
    expect(prodCsp).not.toContain("'unsafe-eval'");
    expect(prodCsp).toContain("style-src 'self' 'unsafe-inline'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).not.toContain('http://localhost:*');

    const devCsp = buildContentSecurityPolicy('http://localhost:4000', false);
    expect(devCsp).toContain("'unsafe-eval'");
    expect(devCsp).toContain('http://localhost:4000');
    expect(devCsp).toContain('ws://localhost:4000');
    expect(devCsp).toContain('http://127.0.0.1:*');

    const fallbackCsp = buildContentSecurityPolicy(undefined, true);
    expect(fallbackCsp).toContain('https:');
    expect(fallbackCsp).toContain('wss:');
  });

  it('JoinRoomCard davet bağlantısı (/oda/1234) ve hata mesajları axe-core 0 ihlal ile geçer', async () => {
    const onSubmit = vi.fn();
    const { container } = render(
      <main>
        <JoinRoomCard
          initialRoomCode="1234"
          lockRoomCode
          errorMessage="Bu koda sahip bir oda bulunamadı."
          onSubmit={onSubmit}
        />
      </main>,
    );

    const digit1 = screen.getByLabelText('Oda kodu 1. rakam') as HTMLInputElement;
    expect(digit1.value).toBe('1');
    expect(digit1.readOnly).toBe(true);

    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('aria-live')).toBe('polite');
    expect(alert.textContent).toContain('oda bulunamadı');

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('ConnectionBadge ve DrawingCanvas axe-core 0 ihlal ile geçer', async () => {
    const ctxSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    try {
      const { container } = render(
        <main>
          <ConnectionBadge />
          <DrawingCanvas resetKey="a11y-1" />
        </main>,
      );

      const violations = await runAxeA11y(container);
      expect(violations).toEqual([]);
    } finally {
      ctxSpy.mockRestore();
    }
  });

  it('WhoSaidGameView dokun-seç-yerleştir akışı çalışır ve axe-core 0 ihlal verir', async () => {
    const onAction = vi.fn().mockResolvedValue(undefined);
    const onReturnToLobby = vi.fn().mockResolvedValue(undefined);

    const { container } = render(
      <main>
        <WhoSaidGameView
          publicState={{
            phase: 'MATCHING',
            roundIndex: 0,
            totalRounds: 6,
            prompt: 'En tuhaf alışkanlığın nedir?',
            serverNow: 1000,
            phaseEndsAt: 61_000,
            players: [
              {
                id: 'p1',
                nickname: 'Ali',
                score: 0,
                isConnected: true,
                isRemoved: false,
              },
              {
                id: 'p2',
                nickname: 'Bora',
                score: 0,
                isConnected: true,
                isRemoved: false,
              },
              {
                id: 'p3',
                nickname: 'Cem',
                score: 0,
                isConnected: true,
                isRemoved: false,
              },
            ],
            submittedCount: 3,
            matchedCount: 0,
            totalActiveCount: 3,
            answers: [
              { id: 'a0', text: 'Kahveye tuz koymak' },
              { id: 'a1', text: 'Gece buzdolabı açmak' },
              { id: 'a2', text: 'Çorapla uyumak' },
            ],
            candidateAuthors: [
              { id: 'p1', nickname: 'Ali' },
              { id: 'p2', nickname: 'Bora' },
              { id: 'p3', nickname: 'Cem' },
            ],
            reveal: null,
            statusMessage: null,
          }}
          privateState={{
            hasSubmittedAnswer: true,
            myAnswer: 'Kahveye tuz koymak',
            ownAnswerId: 'a0',
            hasSubmittedMatches: false,
            myMatches: null,
          }}
          currentPlayerId="p1"
          isHost
          isActionPending={false}
          onAction={onAction}
          onReturnToLobby={onReturnToLobby}
        />
      </main>,
    );

    // Dokun-seç-yerleştir: önce yazar çipini seç, sonra cevaba ata
    const boraChips = screen.getAllByRole('button', { name: 'Bora' });
    fireEvent.click(boraChips[0]!);
    expect(boraChips[0]!.getAttribute('aria-pressed')).toBe('true');

    const assignButtons = screen.getAllByRole('button', { name: 'Bora olarak ata' });
    expect(assignButtons).toHaveLength(2);
    fireEvent.click(assignButtons[0]!);

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('PartyGameOverCard ekran okuyucu duyurusu içerir ve axe-core 0 ihlal verir', async () => {
    const { container } = render(
      <main>
        <PartyGameOverCard
          title="Oyun Bitti!"
          subtitle="Harika bir turdu."
          players={[
            { id: 'p1', nickname: 'Ali', score: 12 },
            { id: 'p2', nickname: 'Bora', score: 8 },
          ]}
          currentPlayerId="p1"
          isHost
          isActionPending={false}
          onReturnToLobby={vi.fn().mockResolvedValue(undefined)}
        />
      </main>,
    );

    const liveStatus = screen.getByRole('status');
    expect(liveStatus.getAttribute('aria-live')).toBe('polite');
    expect(liveStatus.textContent).toContain('Kazanan: Ali');

    const violations = await runAxeA11y(container);
    expect(violations).toEqual([]);
  });

  it('temel koyu tema renk çiftleri WCAG AA (>= 4.5:1) kontrastını sağlar', () => {
    const pairs: Array<[string, string, string]> = [
      ['Gövde metni (#f1f5f9) / Zemin (#0b0917)', '#f1f5f9', '#0b0917'],
      ['Kart başlığı (#ffffff) / Kart zemini (#151228)', '#ffffff', '#151228'],
      ['Oda kodu (#fde68a) / Input zemini (#0d0a1c)', '#fde68a', '#0d0a1c'],
      ['Birincil buton metni (#020617) / Amber (#fbbf24)', '#020617', '#fbbf24'],
      ['Bağlı rozet (#a7f3d0) / Rozet zemini (#141126)', '#a7f3d0', '#141126'],
      ['Hata rozet (#fecdd3) / Rozet zemini (#141126)', '#fecdd3', '#141126'],
    ];
    for (const [label, fg, bg] of pairs) {
      expect(contrastRatio(fg, bg), `${label} kontrast yetersiz`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
