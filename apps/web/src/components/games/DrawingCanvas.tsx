'use client';

import {
  DRAW_BRUSH_SIZES,
  DRAW_MAX_POINTS_PER_BATCH,
  DRAW_MAX_POINTS_PER_TURN,
  DRAW_PALETTE,
  type DrawBrushSize,
  type DrawPoint,
  type DrawStroke,
  type DrawTool,
} from '@parti/shared';
import { Eraser, Trash2, Undo2 } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

export type CanvasStrokePayload =
  | {
      type: 'STROKE_START';
      strokeId: string;
      tool: DrawTool;
      color: (typeof DRAW_PALETTE)[number];
      size: DrawBrushSize;
      points: DrawPoint[];
    }
  | {
      type: 'STROKE_APPEND';
      strokeId: string;
      points: DrawPoint[];
    }
  | {
      type: 'STROKE_END';
      strokeId: string;
    }
  | {
      type: 'UNDO';
    }
  | {
      type: 'CLEAR';
    };

interface DrawingCanvasProps {
  readOnly?: boolean;
  resetKey: string | number;
  snapshotStrokes?: readonly DrawStroke[] | null;
  minPointDistance?: number;
  maxPoints?: number;
  maxWidthClass?: string;
  onEmitStrokeEvent?: (event: CanvasStrokePayload) => void;
  subscribeExternalEvents?: (listener: (event: CanvasStrokePayload) => void) => () => void;
}

const PALM_MAX_CONTACT_PX = 45;

export function countTotalStrokePoints(strokes: readonly DrawStroke[]): number {
  let total = 0;
  for (const stroke of strokes) {
    total += stroke.points.length;
  }
  return total;
}

export function shouldRejectTouchPointer(info: {
  pointerType: string;
  isPrimary: boolean;
  activeTouchCount: number;
  width?: number;
  height?: number;
}): boolean {
  if (info.pointerType !== 'touch') {
    return false;
  }
  if (!info.isPrimary || info.activeTouchCount >= 1) {
    return true;
  }
  const width = info.width ?? 0;
  const height = info.height ?? 0;
  return width > PALM_MAX_CONTACT_PX || height > PALM_MAX_CONTACT_PX;
}

const BRUSH_BASE_WIDTH: Record<DrawBrushSize, number> = {
  sm: 3.5,
  md: 8,
  lg: 16,
};

export function drawStrokesOnCanvas(
  canvas: HTMLCanvasElement,
  strokes: readonly DrawStroke[],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.width / dpr;
  const cssHeight = canvas.height / dpr;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  const scaleFactor = Math.max(0.5, cssWidth / 400);

  for (const stroke of strokes) {
    if (stroke.points.length === 0) {
      continue;
    }

    const color = stroke.tool === 'eraser' ? '#ffffff' : stroke.color;
    const width =
      BRUSH_BASE_WIDTH[stroke.size] * scaleFactor * (stroke.tool === 'eraser' ? 1.45 : 1);

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const toPx = (pt: DrawPoint) => ({
      x: (pt.x / 1000) * cssWidth,
      y: (pt.y / 1000) * cssHeight,
    });

    // Tek noktalı dokunma küçük bir daire olarak çizilir
    if (stroke.points.length === 1) {
      const p0 = toPx(stroke.points[0]!);
      ctx.beginPath();
      ctx.arc(p0.x, p0.y, width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    const first = toPx(stroke.points[0]!);
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);

    for (let i = 1; i < stroke.points.length - 1; i += 1) {
      const curr = toPx(stroke.points[i]!);
      const next = toPx(stroke.points[i + 1]!);
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
    }

    const last = toPx(stroke.points[stroke.points.length - 1]!);
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  ctx.restore();
}

function cloneStrokes(strokes: readonly DrawStroke[]): DrawStroke[] {
  return strokes.map((s) => ({
    ...s,
    points: s.points.map((pt) => ({ x: pt.x, y: pt.y })),
  }));
}

export function DrawingCanvas({
  readOnly = false,
  resetKey,
  snapshotStrokes = null,
  minPointDistance = 4,
  maxPoints = DRAW_MAX_POINTS_PER_TURN,
  maxWidthClass = 'max-w-[360px]',
  onEmitStrokeEvent,
  subscribeExternalEvents,
}: DrawingCanvasProps) {
  const [selectedTool, setSelectedTool] = useState<DrawTool>('pen');
  const [selectedColor, setSelectedColor] = useState<(typeof DRAW_PALETTE)[number]>('#111827');
  const [selectedSize, setSelectedSize] = useState<DrawBrushSize>('md');
  const [isPointLimitReached, setIsPointLimitReached] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<DrawStroke[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const activeTouchPointersRef = useRef<Set<number>>(new Set());
  const activeStrokeIdRef = useRef<string | null>(null);
  const hasSentStartRef = useRef<boolean>(false);
  const pendingPointsRef = useRef<DrawPoint[]>([]);
  const batchTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const strokeMetaRef = useRef<{
    tool: DrawTool;
    color: (typeof DRAW_PALETTE)[number];
    size: DrawBrushSize;
  }>({ tool: 'pen', color: '#111827', size: 'md' });
  const emitRef = useRef(onEmitStrokeEvent);
  emitRef.current = onEmitStrokeEvent;
  const snapshotStrokesRef = useRef(snapshotStrokes);
  snapshotStrokesRef.current = snapshotStrokes;

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    drawStrokesOnCanvas(canvas, strokesRef.current);
  }, []);

  const syncCanvasDimensions = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const nextWidth = Math.round(rect.width * dpr);
    const nextHeight = Math.round(rect.height * dpr);
    if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
      canvas.width = nextWidth;
      canvas.height = nextHeight;
    }
    redrawCanvas();
  }, [redrawCanvas]);

  useEffect(() => {
    const initial = snapshotStrokesRef.current;
    strokesRef.current = initial ? cloneStrokes(initial) : [];
    activePointerIdRef.current = null;
    activeTouchPointersRef.current.clear();
    activeStrokeIdRef.current = null;
    hasSentStartRef.current = false;
    pendingPointsRef.current = [];
    setIsPointLimitReached(false);
    if (batchTimerRef.current) {
      clearInterval(batchTimerRef.current);
      batchTimerRef.current = null;
    }
    redrawCanvas();
  }, [resetKey, redrawCanvas]);

  useEffect(() => {
    if (!snapshotStrokes) {
      return;
    }
    strokesRef.current = cloneStrokes(snapshotStrokes);
    redrawCanvas();
  }, [snapshotStrokes, redrawCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    syncCanvasDimensions();
    window.addEventListener('resize', syncCanvasDimensions);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', syncCanvasDimensions);
    }
    const observer = new ResizeObserver(() => {
      syncCanvasDimensions();
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncCanvasDimensions);
    };
  }, [syncCanvasDimensions]);

  useEffect(() => {
    if (!subscribeExternalEvents) {
      return;
    }
    return subscribeExternalEvents((ev) => {
      switch (ev.type) {
        case 'STROKE_START': {
          strokesRef.current.push({
            id: ev.strokeId,
            tool: ev.tool,
            color: ev.color,
            size: ev.size,
            points: ev.points.map((pt) => ({ x: pt.x, y: pt.y })),
          });
          redrawCanvas();
          break;
        }
        case 'STROKE_APPEND': {
          const lastStroke = strokesRef.current[strokesRef.current.length - 1];
          const target =
            lastStroke?.id === ev.strokeId
              ? lastStroke
              : strokesRef.current.find((s) => s.id === ev.strokeId);
          if (target) {
            for (const pt of ev.points) {
              target.points.push({ x: pt.x, y: pt.y });
            }
            redrawCanvas();
          }
          break;
        }
        case 'STROKE_END':
          break;
        case 'UNDO': {
          strokesRef.current.pop();
          redrawCanvas();
          break;
        }
        case 'CLEAR': {
          strokesRef.current = [];
          redrawCanvas();
          break;
        }
      }
    });
  }, [subscribeExternalEvents, redrawCanvas]);

  const flushPendingPoints = useCallback((isEnding: boolean) => {
    const strokeId = activeStrokeIdRef.current;
    if (!strokeId) {
      return;
    }

    while (pendingPointsRef.current.length > 0) {
      const batch = pendingPointsRef.current.splice(0, DRAW_MAX_POINTS_PER_BATCH);
      if (!hasSentStartRef.current) {
        hasSentStartRef.current = true;
        emitRef.current?.({
          type: 'STROKE_START',
          strokeId,
          tool: strokeMetaRef.current.tool,
          color: strokeMetaRef.current.color,
          size: strokeMetaRef.current.size,
          points: batch,
        });
      } else {
        emitRef.current?.({
          type: 'STROKE_APPEND',
          strokeId,
          points: batch,
        });
      }
    }

    if (isEnding && hasSentStartRef.current) {
      emitRef.current?.({
        type: 'STROKE_END',
        strokeId,
      });
    }
  }, []);

  useEffect(() => {
    return () => {
      if (batchTimerRef.current) {
        clearInterval(batchTimerRef.current);
      }
    };
  }, []);

  const getNormalizedPoint = (e: ReactPointerEvent<HTMLCanvasElement>): DrawPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const x = Math.max(
      0,
      Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000)),
    );
    const y = Math.max(
      0,
      Math.min(1000, Math.round(((e.clientY - rect.top) / rect.height) * 1000)),
    );
    return { x, y };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (readOnly || activePointerIdRef.current !== null) {
      return;
    }
    if (
      shouldRejectTouchPointer({
        pointerType: e.pointerType,
        isPrimary: e.isPrimary,
        activeTouchCount: activeTouchPointersRef.current.size,
        width: e.width,
        height: e.height,
      })
    ) {
      return;
    }
    if (countTotalStrokePoints(strokesRef.current) >= maxPoints) {
      setIsPointLimitReached(true);
      return;
    }
    const pt = getNormalizedPoint(e);
    if (!pt) {
      return;
    }

    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.add(e.pointerId);
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    const strokeId = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    activeStrokeIdRef.current = strokeId;
    hasSentStartRef.current = false;
    pendingPointsRef.current = [pt];
    strokeMetaRef.current = {
      tool: selectedTool,
      color: selectedColor,
      size: selectedSize,
    };

    strokesRef.current.push({
      id: strokeId,
      tool: selectedTool,
      color: selectedColor,
      size: selectedSize,
      points: [pt],
    });
    redrawCanvas();

    if (batchTimerRef.current) {
      clearInterval(batchTimerRef.current);
    }
    batchTimerRef.current = setInterval(() => {
      flushPendingPoints(false);
    }, 85);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (readOnly || activePointerIdRef.current !== e.pointerId) {
      return;
    }
    const pt = getNormalizedPoint(e);
    if (!pt) {
      return;
    }

    const activeStroke = strokesRef.current[strokesRef.current.length - 1];
    if (activeStroke && activeStroke.id === activeStrokeIdRef.current) {
      if (countTotalStrokePoints(strokesRef.current) >= maxPoints) {
        setIsPointLimitReached(true);
        return;
      }
      const last = activeStroke.points[activeStroke.points.length - 1];
      if (last) {
        if (last.x === pt.x && last.y === pt.y) {
          return;
        }
        if (minPointDistance > 0) {
          const dx = pt.x - last.x;
          const dy = pt.y - last.y;
          if (dx * dx + dy * dy < minPointDistance * minPointDistance) {
            return;
          }
        }
      }
      activeStroke.points.push(pt);
      pendingPointsRef.current.push(pt);
      redrawCanvas();
    }
  };

  const finishActiveStroke = (pointerId: number) => {
    activeTouchPointersRef.current.delete(pointerId);
    if (activePointerIdRef.current !== pointerId) {
      return;
    }
    if (batchTimerRef.current) {
      clearInterval(batchTimerRef.current);
      batchTimerRef.current = null;
    }
    flushPendingPoints(true);
    activePointerIdRef.current = null;
    activeStrokeIdRef.current = null;
    hasSentStartRef.current = false;
  };

  const handleUndo = () => {
    if (readOnly || strokesRef.current.length === 0) {
      return;
    }
    strokesRef.current.pop();
    setIsPointLimitReached(countTotalStrokePoints(strokesRef.current) >= maxPoints);
    redrawCanvas();
    emitRef.current?.({ type: 'UNDO' });
  };

  const handleClear = () => {
    if (readOnly || strokesRef.current.length === 0) {
      return;
    }
    strokesRef.current = [];
    setIsPointLimitReached(false);
    redrawCanvas();
    emitRef.current?.({ type: 'CLEAR' });
  };

  const brushSizeLabel = (sz: DrawBrushSize): string =>
    sz === 'sm' ? 'İnce fırça' : sz === 'md' ? 'Orta fırça' : 'Kalın fırça';

  return (
    <div className="flex flex-col gap-3">
      <div
        className={`mx-auto aspect-[4/3] w-full ${maxWidthClass} overflow-hidden rounded-2xl border-2 border-zinc-700 bg-white shadow-xl`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishActiveStroke(e.pointerId)}
          onPointerCancel={(e) => finishActiveStroke(e.pointerId)}
          onLostPointerCapture={(e) => finishActiveStroke(e.pointerId)}
          style={readOnly ? undefined : { touchAction: 'none' }}
          className={`h-full w-full select-none ${readOnly ? 'pointer-events-none' : 'touch-none'}`}
        />
      </div>

      {!readOnly ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-3.5">
          {isPointLimitReached ? (
            <p
              role="status"
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-center text-xs font-semibold text-amber-200"
            >
              Çizim nokta sınırına ulaşıldı; geri al veya temizle ile devam edebilirsin.
            </p>
          ) : null}

          {/* 8 Renk Paleti */}
          <div className="grid grid-cols-4 gap-2">
            {DRAW_PALETTE.map((color) => {
              const isActive = selectedTool === 'pen' && selectedColor === color;
              return (
                <button
                  key={color}
                  type="button"
                  aria-label={`Renk ${color}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    setSelectedTool('pen');
                    setSelectedColor(color);
                  }}
                  className={`h-11 min-h-[44px] min-w-[44px] w-full rounded-lg border-2 transition ${
                    isActive ? 'scale-105 border-violet-400' : 'border-zinc-700'
                  }`}
                  style={{ backgroundColor: color }}
                />
              );
            })}
          </div>

          {/* Boyut + Silgi + Geri Al + Temizle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {DRAW_BRUSH_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-label={brushSizeLabel(sz)}
                  aria-pressed={selectedSize === sz}
                  onClick={() => setSelectedSize(sz)}
                  className={`flex h-11 min-h-[44px] min-w-[44px] w-11 items-center justify-center rounded-xl border transition ${
                    selectedSize === sz
                      ? 'border-violet-500 bg-violet-600/30 text-white'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  <span
                    className="rounded-full bg-current"
                    style={{
                      width: sz === 'sm' ? 6 : sz === 'md' ? 11 : 17,
                      height: sz === 'sm' ? 6 : sz === 'md' ? 11 : 17,
                    }}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Silgi"
                aria-pressed={selectedTool === 'eraser'}
                onClick={() => setSelectedTool((prev) => (prev === 'eraser' ? 'pen' : 'eraser'))}
                title="Silgi"
                className={`flex h-11 min-h-[44px] min-w-[44px] items-center gap-1 rounded-xl border px-3 text-xs font-bold transition ${
                  selectedTool === 'eraser'
                    ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                    : 'border-zinc-700 bg-zinc-950 text-zinc-300'
                }`}
              >
                <Eraser className="h-4 w-4" />
                Silgi
              </button>
              <button
                type="button"
                aria-label="Geri Al"
                onClick={handleUndo}
                title="Geri Al"
                className="flex h-11 min-h-[44px] min-w-[44px] w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Temizle"
                onClick={handleClear}
                title="Temizle"
                className="flex h-11 min-h-[44px] min-w-[44px] w-11 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
