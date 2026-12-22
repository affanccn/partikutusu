export interface GesturePoint {
  x: number;
  y: number;
}

export type CameraGestureEvent =
  | { type: 'none' }
  | { type: 'pan'; dx: number; dy: number }
  | { type: 'zoom'; ratio: number; centerX: number; centerY: number }
  | { type: 'tap'; x: number; y: number };

const DRAG_THRESHOLD_PX = 10;

/**
 * Tek parmakla yalnızca kaydırma (pan) / temiz dokunma (tap),
 * yalnızca iki parmakla yakınlaştırma (pinch-zoom) üreten deterministik jest motoru.
 * Phaser'ın iOS Safari'de takılabilen pointer1/pointer2 alanlarına dayanmaz.
 */
export class CameraGestureController {
  private activePointers = new Map<number, GesturePoint>();
  private primaryPointerId: number | null = null;
  private dragDistancePx = 0;
  private isPinching = false;
  private hadPinchInGesture = false;
  private lastPinchDistance = 0;

  get activeCount(): number {
    return this.activePointers.size;
  }

  get pinching(): boolean {
    return this.isPinching;
  }

  resetAll(): void {
    this.activePointers.clear();
    this.primaryPointerId = null;
    this.dragDistancePx = 0;
    this.isPinching = false;
    this.hadPinchInGesture = false;
    this.lastPinchDistance = 0;
  }

  /**
   * iOS Safari'de kaybolan touchend/pointerup sonrası hayalet parmak kalmasını engellemek için
   * gerçek DOM TouchList uzunluğuyla senkronize eder.
   */
  syncTouchCount(realTouchCount: number, keepPointerId?: number): void {
    if (realTouchCount <= 0) {
      if (this.activePointers.size > 0) {
        this.resetAll();
      }
      return;
    }
    if (realTouchCount === 1 && this.activePointers.size > 1) {
      const targetId = keepPointerId ?? Array.from(this.activePointers.keys()).pop();
      const kept = targetId !== undefined ? this.activePointers.get(targetId) : undefined;
      this.activePointers.clear();
      if (kept && targetId !== undefined) {
        this.activePointers.set(targetId, kept);
        this.primaryPointerId = targetId;
      } else {
        this.primaryPointerId = null;
      }
      this.dragDistancePx = 0;
      this.isPinching = false;
      this.hadPinchInGesture = false;
      this.lastPinchDistance = 0;
    }
  }

  onPointerDown(pointerId: number, x: number, y: number): void {
    this.activePointers.set(pointerId, { x, y });

    if (this.activePointers.size === 1) {
      this.primaryPointerId = pointerId;
      this.dragDistancePx = 0;
      this.isPinching = false;
      this.hadPinchInGesture = false;
      this.lastPinchDistance = 0;
      return;
    }

    if (this.activePointers.size === 2) {
      this.isPinching = true;
      this.hadPinchInGesture = true;
      this.primaryPointerId = null;
      this.lastPinchDistance = this.computeTwoFingerDistance();
      return;
    }

    // 3+ parmak: kaydırma ve tap iptal
    this.hadPinchInGesture = true;
    this.primaryPointerId = null;
  }

  onPointerMove(pointerId: number, x: number, y: number): CameraGestureEvent {
    const prev = this.activePointers.get(pointerId);
    if (!prev) {
      return { type: 'none' };
    }

    const dx = x - prev.x;
    const dy = y - prev.y;
    this.activePointers.set(pointerId, { x, y });

    // Yalnızca tam 2 aktif parmak varken pinch-zoom çalışır
    if (this.activePointers.size === 2) {
      this.isPinching = true;
      this.hadPinchInGesture = true;
      const dist = this.computeTwoFingerDistance();
      const center = this.computeTwoFingerCenter();
      if (this.lastPinchDistance > 8 && dist > 8) {
        const ratio = dist / this.lastPinchDistance;
        this.lastPinchDistance = dist;
        if (Math.abs(ratio - 1) > 0.001) {
          return { type: 'zoom', ratio, centerX: center.x, centerY: center.y };
        }
      } else {
        this.lastPinchDistance = dist;
      }
      return { type: 'none' };
    }

    // Yalnızca tam 1 aktif parmak varken ve bu jestte pinch yapılmadıysa kaydır (ASLA zoom yapma)
    if (
      this.activePointers.size === 1 &&
      !this.isPinching &&
      !this.hadPinchInGesture &&
      this.primaryPointerId === pointerId
    ) {
      this.dragDistancePx += Math.hypot(dx, dy);
      if (this.dragDistancePx >= DRAG_THRESHOLD_PX) {
        return { type: 'pan', dx, dy };
      }
    }

    return { type: 'none' };
  }

  onPointerUp(pointerId: number, x: number, y: number): CameraGestureEvent {
    const existed = this.activePointers.delete(pointerId);
    if (!existed) {
      if (this.activePointers.size === 0) {
        this.resetAll();
      }
      return { type: 'none' };
    }

    if (this.activePointers.size < 2) {
      this.isPinching = false;
      this.lastPinchDistance = 0;
    }

    const wasCleanTap =
      this.activePointers.size === 0 &&
      this.primaryPointerId === pointerId &&
      !this.hadPinchInGesture &&
      this.dragDistancePx < DRAG_THRESHOLD_PX;

    if (this.activePointers.size === 0) {
      this.resetAll();
    } else if (this.primaryPointerId === pointerId) {
      this.primaryPointerId = null;
    }

    if (wasCleanTap) {
      return { type: 'tap', x, y };
    }
    return { type: 'none' };
  }

  onPointerCancel(pointerId?: number): void {
    if (pointerId !== undefined) {
      this.activePointers.delete(pointerId);
    }
    // iOS Safari'de herhangi bir pointercancel tüm aktif jesti güvenle sıfırlamalı
    this.resetAll();
  }

  private computeTwoFingerDistance(): number {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return 0;
    const a = pts[0]!;
    const b = pts[1]!;
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  private computeTwoFingerCenter(): GesturePoint {
    const pts = Array.from(this.activePointers.values());
    if (pts.length < 2) return { x: 0, y: 0 };
    const a = pts[0]!;
    const b = pts[1]!;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
}

export interface CanvasCameraLike {
  scrollX: number;
  scrollY: number;
  zoom: number;
  setZoom: (value: number) => unknown;
}

export interface AttachCanvasGesturesOptions {
  canvas: HTMLCanvasElement;
  getScaleSize: () => { width: number; height: number };
  camera: CanvasCameraLike;
  minZoom?: number;
  getMinZoom?: () => number;
  maxZoom: number;
  onTap: (canvasX: number, canvasY: number) => void;
  onDragOrZoomStart?: () => void;
  onMouseHover?: (canvasX: number, canvasY: number) => void;
}

function clampValue(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Doğrudan DOM Pointer/Touch olaylarını tuvale bağlar:
 * - Tek parmak yalnızca haritayı kaydırır (asla zoom yapmaz)
 * - Yalnızca iki parmak yakınlaştırır
 * - pointercancel / touchcancel / blur / visibilitychange tüm dokunuşları sıfırlar
 * - iOS Safari sayfa zoom'unu (gesturestart/change/end + 2 parmak touchmove) yalnızca tuvalde engeller
 */
export function attachCanvasCameraGestures(options: AttachCanvasGesturesOptions): () => void {
  const {
    canvas,
    getScaleSize,
    camera,
    minZoom = 0.35,
    getMinZoom,
    maxZoom,
    onTap,
    onDragOrZoomStart,
    onMouseHover,
  } = options;
  const resolveMinZoom = () => (getMinZoom ? getMinZoom() : minZoom);
  const controller = new CameraGestureController();

  canvas.style.touchAction = 'none';

  const toCanvasCoords = (clientX: number, clientY: number): GesturePoint => {
    const rect = canvas.getBoundingClientRect();
    const size = getScaleSize();
    const scaleX = rect.width > 0 ? size.width / rect.width : 1;
    const scaleY = rect.height > 0 ? size.height / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'touch') {
      e.preventDefault();
    }
    const pt = toCanvasCoords(e.clientX, e.clientY);
    controller.onPointerDown(e.pointerId, pt.x, pt.y);
  };

  const handlePointerMove = (e: PointerEvent) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (controller.activeCount === 0) {
      if (e.pointerType === 'mouse' && onMouseHover) {
        onMouseHover(pt.x, pt.y);
      }
      return;
    }
    if (e.pointerType === 'touch') {
      e.preventDefault();
    }
    const ev = controller.onPointerMove(e.pointerId, pt.x, pt.y);
    if (ev.type === 'pan') {
      onDragOrZoomStart?.();
      camera.scrollX -= ev.dx / camera.zoom;
      camera.scrollY -= ev.dy / camera.zoom;
    } else if (ev.type === 'zoom') {
      onDragOrZoomStart?.();
      const dynamicMin = resolveMinZoom();
      camera.setZoom(clampValue(camera.zoom * ev.ratio, dynamicMin, Math.max(dynamicMin, maxZoom)));
    }
  };

  const handlePointerUp = (e: PointerEvent) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const ev = controller.onPointerUp(e.pointerId, pt.x, pt.y);
    if (ev.type === 'tap') {
      onTap(ev.x, ev.y);
    }
  };

  const handlePointerCancel = (e: PointerEvent) => {
    controller.onPointerCancel(e.pointerId);
  };

  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 1 && controller.activeCount > 1) {
      controller.syncTouchCount(1);
    }
  };

  const handleTouchMove = (e: TouchEvent) => {
    // İki parmakla Safari sayfa zoom'unu ve tek parmakla sayfa kaydırmasını tuvalde engelle
    if (e.cancelable) {
      e.preventDefault();
    }
    if (e.touches.length === 1 && controller.activeCount > 1) {
      controller.syncTouchCount(1);
    }
  };

  const handleTouchEnd = (e: TouchEvent) => {
    if (e.touches.length === 0) {
      controller.resetAll();
    }
  };

  const handleTouchCancel = () => {
    controller.resetAll();
  };

  const handleGesturePrevent = (e: Event) => {
    e.preventDefault();
  };

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const step = e.deltaY > 0 ? -0.1 : 0.1;
    const dynamicMin = resolveMinZoom();
    camera.setZoom(clampValue(camera.zoom + step, dynamicMin, Math.max(dynamicMin, maxZoom)));
  };

  const handleWindowReset = () => {
    controller.resetAll();
  };

  canvas.addEventListener('pointerdown', handlePointerDown, { passive: false });
  window.addEventListener('pointermove', handlePointerMove, { passive: false });
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);
  canvas.addEventListener('lostpointercapture', handleWindowReset);
  canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
  canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
  canvas.addEventListener('touchend', handleTouchEnd, { passive: true });
  canvas.addEventListener('touchcancel', handleTouchCancel, { passive: true });
  canvas.addEventListener('gesturestart', handleGesturePrevent, { passive: false });
  canvas.addEventListener('gesturechange', handleGesturePrevent, { passive: false });
  canvas.addEventListener('gestureend', handleGesturePrevent, { passive: false });
  canvas.addEventListener('wheel', handleWheel, { passive: false });
  window.addEventListener('blur', handleWindowReset);
  document.addEventListener('visibilitychange', handleWindowReset);

  return () => {
    controller.resetAll();
    canvas.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
    canvas.removeEventListener('lostpointercapture', handleWindowReset);
    canvas.removeEventListener('touchstart', handleTouchStart);
    canvas.removeEventListener('touchmove', handleTouchMove);
    canvas.removeEventListener('touchend', handleTouchEnd);
    canvas.removeEventListener('touchcancel', handleTouchCancel);
    canvas.removeEventListener('gesturestart', handleGesturePrevent);
    canvas.removeEventListener('gesturechange', handleGesturePrevent);
    canvas.removeEventListener('gestureend', handleGesturePrevent);
    canvas.removeEventListener('wheel', handleWheel);
    window.removeEventListener('blur', handleWindowReset);
    document.removeEventListener('visibilitychange', handleWindowReset);
  };
}
