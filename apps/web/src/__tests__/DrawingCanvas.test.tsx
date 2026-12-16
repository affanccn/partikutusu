import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DrawingCanvas,
  countTotalStrokePoints,
  drawStrokesOnCanvas,
  shouldRejectTouchPointer,
  type CanvasStrokePayload,
} from '../components/games/DrawingCanvas';

function createMockCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '#ffffff',
    strokeStyle: '#111827',
    lineWidth: 4,
    lineCap: 'round',
    lineJoin: 'round',
  };
}

function mockCanvasRect(canvas: HTMLCanvasElement, width = 400, height = 300) {
  Object.defineProperty(canvas, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }),
  });
}

describe('DrawingCanvas mobil dokunmatik ve olcekleme testleri', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      value: 2,
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      () => createMockCtx() as unknown as CanvasRenderingContext2D,
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('touch-action none, 44px dokunma hedefleri ve erisilebilir arac etiketlerini uygular', () => {
    const { container } = render(<DrawingCanvas resetKey="t1" />);
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.style.touchAction).toBe('none');
    expect(canvas?.className).toContain('touch-none');

    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(14); // 8 renk + 3 boyut + silgi + geri al + temizle
    for (const btn of buttons) {
      expect(btn.className).toContain('min-h-[44px]');
      expect(btn.className).toContain('min-w-[44px]');
      expect(btn.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('devicePixelRatio yuksek cozunurlugu korur ve farkli ekran boyutlarinda orani olcekler', () => {
    const mockCtxSmall = createMockCtx();
    const mockCtxLarge = createMockCtx();

    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = 800; // 400 CSS px * dpr 2
    smallCanvas.height = 600; // 300 CSS px * dpr 2
    vi.spyOn(smallCanvas, 'getContext').mockReturnValue(
      mockCtxSmall as unknown as CanvasRenderingContext2D,
    );

    const strokes = [
      {
        id: 's1',
        tool: 'pen' as const,
        color: '#111827' as const,
        size: 'md' as const,
        points: [
          { x: 0, y: 0 },
          { x: 500, y: 500 },
          { x: 1000, y: 1000 },
        ],
      },
    ];

    drawStrokesOnCanvas(smallCanvas, strokes);
    expect(mockCtxSmall.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(mockCtxSmall.lineTo).toHaveBeenCalledWith(400, 300);

    // Farklı cihaz: 800x600 CSS px @ dpr 1
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 1 });
    const largeCanvas = document.createElement('canvas');
    largeCanvas.width = 800;
    largeCanvas.height = 600;
    vi.spyOn(largeCanvas, 'getContext').mockReturnValue(
      mockCtxLarge as unknown as CanvasRenderingContext2D,
    );

    drawStrokesOnCanvas(largeCanvas, strokes);
    expect(mockCtxLarge.setTransform).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0);
    expect(mockCtxLarge.lineTo).toHaveBeenCalledWith(800, 600);
  });

  it('coklu dokunma ve avuc ici (palm) temasini reddeder', () => {
    expect(
      shouldRejectTouchPointer({
        pointerType: 'touch',
        isPrimary: false,
        activeTouchCount: 0,
        width: 10,
        height: 10,
      }),
    ).toBe(true);
    expect(
      shouldRejectTouchPointer({
        pointerType: 'touch',
        isPrimary: true,
        activeTouchCount: 1,
        width: 12,
        height: 12,
      }),
    ).toBe(true);
    expect(
      shouldRejectTouchPointer({
        pointerType: 'touch',
        isPrimary: true,
        activeTouchCount: 0,
        width: 64,
        height: 18,
      }),
    ).toBe(true);
    expect(
      shouldRejectTouchPointer({
        pointerType: 'touch',
        isPrimary: true,
        activeTouchCount: 0,
        width: 14,
        height: 14,
      }),
    ).toBe(false);

    const emitted: CanvasStrokePayload[] = [];
    const { container } = render(
      <DrawingCanvas resetKey="t2" onEmitStrokeEvent={(ev) => emitted.push(ev)} />,
    );
    const canvas = container.querySelector('canvas')!;
    mockCanvasRect(canvas, 400, 300);
    canvas.setPointerCapture = vi.fn();

    // Büyük avuç içi dokunuşu (width: 60) hiç çizim başlatmamalı
    fireEvent.pointerDown(canvas, {
      pointerId: 9,
      pointerType: 'touch',
      isPrimary: true,
      width: 60,
      height: 60,
      clientX: 100,
      clientY: 100,
    });
    vi.advanceTimersByTime(100);
    expect(emitted).toHaveLength(0);

    // Gerçek parmak çizimi başlatılır
    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      width: 12,
      height: 12,
      clientX: 40,
      clientY: 30,
    });
    vi.advanceTimersByTime(90);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]?.type).toBe('STROKE_START');

    // Çizim sırasında ikinci parmak dokunursa yok sayılır
    fireEvent.pointerDown(canvas, {
      pointerId: 2,
      pointerType: 'touch',
      isPrimary: false,
      width: 12,
      height: 12,
      clientX: 200,
      clientY: 150,
    });
    fireEvent.pointerMove(canvas, {
      pointerId: 2,
      pointerType: 'touch',
      clientX: 240,
      clientY: 180,
    });
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: 'touch' });

    const starts = emitted.filter((e) => e.type === 'STROKE_START');
    const ends = emitted.filter((e) => e.type === 'STROKE_END');
    expect(starts).toHaveLength(1);
    expect(ends).toHaveLength(1);
  });

  it('nokta ust sinirini (maxPoints) ve 85ms throttle batch gonderimini uygular', () => {
    const emitted: CanvasStrokePayload[] = [];
    const { container } = render(
      <DrawingCanvas
        resetKey="t3"
        minPointDistance={0}
        maxPoints={3}
        onEmitStrokeEvent={(ev) => emitted.push(ev)}
      />,
    );
    const canvas = container.querySelector('canvas')!;
    mockCanvasRect(canvas, 400, 300);
    canvas.setPointerCapture = vi.fn();

    fireEvent.pointerDown(canvas, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: 10,
      clientY: 10,
    });
    for (let i = 1; i <= 5; i += 1) {
      fireEvent.pointerMove(canvas, {
        pointerId: 1,
        pointerType: 'mouse',
        clientX: 10 + i * 20,
        clientY: 10 + i * 20,
      });
    }
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: 'mouse' });

    // Toplam 3 nokta kabul edilmiş olmalı (1 start + 2 move), limit mesajı görünmeli
    expect(screen.getByRole('status').textContent).toContain('nokta sınırına');
    const startEvent = emitted.find((e) => e.type === 'STROKE_START');
    expect(startEvent && startEvent.type === 'STROKE_START' ? startEvent.points.length : 0).toBe(
      3,
    );

    // Geri Al sonrası limit kalkmalı
    fireEvent.click(screen.getByRole('button', { name: 'Geri Al' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(emitted.some((e) => e.type === 'UNDO')).toBe(true);
    expect(countTotalStrokePoints([])).toBe(0);
  });
});
