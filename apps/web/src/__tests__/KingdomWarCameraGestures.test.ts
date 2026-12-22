import { describe, expect, it, vi } from 'vitest';
import {
  CameraGestureController,
  attachCanvasCameraGestures,
} from '../components/games/kingdomWar/cameraGestures';
import {
  clampZoomForViewport,
  computeCoverMinZoom,
} from '../components/games/kingdomWar/cameraViewport';

describe('Krallıkların Savaşı — Mobil Tek/İki Parmak Kamera Jestleri', () => {
  it('tek parmakla sürükleme yalnızca pan üretir, asla zoom üretmez', () => {
    const ctrl = new CameraGestureController();
    ctrl.onPointerDown(1, 100, 100);

    // Küçük titreme (<10px) henüz pan veya zoom üretmez
    expect(ctrl.onPointerMove(1, 104, 102)).toEqual({ type: 'none' });

    // Sürükleme eşiğini geçince yalnızca pan üretir
    const ev1 = ctrl.onPointerMove(1, 130, 120);
    expect(ev1).toEqual({ type: 'pan', dx: 26, dy: 18 });

    const ev2 = ctrl.onPointerMove(1, 150, 110);
    expect(ev2).toEqual({ type: 'pan', dx: 20, dy: -10 });

    // Parmak kalkınca sürükleme olduğu için tap üretmez
    expect(ctrl.onPointerUp(1, 150, 110)).toEqual({ type: 'none' });
    expect(ctrl.activeCount).toBe(0);
  });

  it('temiz tek parmak dokunuşu (hareket < 10px) tap üretir', () => {
    const ctrl = new CameraGestureController();
    ctrl.onPointerDown(1, 200, 160);
    ctrl.onPointerMove(1, 203, 162);
    expect(ctrl.onPointerUp(1, 203, 162)).toEqual({ type: 'tap', x: 203, y: 162 });
  });

  it('yalnızca iki parmakla yakınlaştırma (zoom) çalışır; parmak kalkınca yanlışlıkla tap veya kayma üretmez', () => {
    const ctrl = new CameraGestureController();
    ctrl.onPointerDown(1, 100, 200);
    ctrl.onPointerDown(2, 200, 200);
    expect(ctrl.pinching).toBe(true);

    // 2. parmak dışa açılıyor (100px -> 150px = 1.5x zoom)
    const zoomEv = ctrl.onPointerMove(2, 250, 200);
    expect(zoomEv.type).toBe('zoom');
    if (zoomEv.type === 'zoom') {
      expect(zoomEv.ratio).toBeCloseTo(1.5, 4);
      expect(zoomEv.centerX).toBe(175);
      expect(zoomEv.centerY).toBe(200);
    }

    // Bir parmak kalktığında kalan parmağın hareketi pan veya tap üretmez
    expect(ctrl.onPointerUp(2, 250, 200)).toEqual({ type: 'none' });
    expect(ctrl.onPointerMove(1, 140, 220)).toEqual({ type: 'none' });
    expect(ctrl.onPointerUp(1, 140, 220)).toEqual({ type: 'none' });

    // İki parmak da kalktıktan sonra yeni tek parmak dokunuşu tekrar normal pan yapar
    ctrl.onPointerDown(3, 300, 200);
    expect(ctrl.onPointerMove(3, 340, 200)).toEqual({ type: 'pan', dx: 40, dy: 0 });
  });

  it('pointercancel tüm aktif dokunuşları sıfırlar; sonraki tek parmak sürükleme asla zoom yapmaz', () => {
    const ctrl = new CameraGestureController();
    ctrl.onPointerDown(1, 100, 100);
    ctrl.onPointerDown(2, 200, 100);
    expect(ctrl.activeCount).toBe(2);

    // Sistem jesti veya bildirimle pointercancel geldi
    ctrl.onPointerCancel(1);
    expect(ctrl.activeCount).toBe(0);
    expect(ctrl.pinching).toBe(false);

    // Sonraki tek parmak dokunuşu yalnızca pan yapmalı
    ctrl.onPointerDown(5, 120, 120);
    expect(ctrl.onPointerMove(5, 160, 140)).toEqual({ type: 'pan', dx: 40, dy: 20 });
  });

  it('hayalet takılı parmak senaryosunda syncTouchCount(1) fazla parmağı temizleyip tek parmak pan sağlar', () => {
    const ctrl = new CameraGestureController();
    ctrl.onPointerDown(1, 50, 50); // hayalet kalan eski parmak
    ctrl.onPointerDown(2, 200, 200); // gerçek tek parmak

    // DOM gerçekte yalnızca 1 parmak (id=2) bildiriyor
    ctrl.syncTouchCount(1, 2);
    expect(ctrl.activeCount).toBe(1);
    expect(ctrl.pinching).toBe(false);

    // Artık tek parmak hareketi zoom değil pan üretmeli
    const ev = ctrl.onPointerMove(2, 240, 215);
    expect(ev).toEqual({ type: 'pan', dx: 40, dy: 15 });
  });

  it('attachCanvasCameraGestures: tuvalde touch-action: none ayarlar, tek parmak yalnızca scroll eder, pointercancel sıfırlar', () => {
    const canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 400,
        right: 800,
        bottom: 400,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(canvas);

    const camera = {
      scrollX: 500,
      scrollY: 300,
      zoom: 1,
      setZoom: vi.fn((z: number) => {
        camera.zoom = z;
      }),
    };
    const onTap = vi.fn();

    const cleanup = attachCanvasCameraGestures({
      canvas,
      getScaleSize: () => ({ width: 800, height: 400 }),
      camera,
      minZoom: 0.4,
      maxZoom: 1.8,
      onTap,
    });

    expect(canvas.style.touchAction).toBe('none');

    const firePointer = (
      target: EventTarget,
      type: string,
      pointerId: number,
      clientX: number,
      clientY: number,
    ) => {
      const ev = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent;
      Object.defineProperties(ev, {
        pointerId: { value: pointerId },
        pointerType: { value: 'touch' },
        button: { value: 0 },
        clientX: { value: clientX },
        clientY: { value: clientY },
      });
      target.dispatchEvent(ev);
    };

    // Tek parmak sürükleme -> scroll değişmeli, setZoom ASLA çağrılmamalı
    firePointer(canvas, 'pointerdown', 11, 200, 150);
    firePointer(window, 'pointermove', 11, 260, 180);
    firePointer(window, 'pointerup', 11, 260, 180);

    expect(camera.scrollX).toBe(440);
    expect(camera.scrollY).toBe(270);
    expect(camera.setZoom).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();

    // İki parmak -> pointercancel -> ardından tek parmak tekrar yalnızca scroll eder
    firePointer(canvas, 'pointerdown', 21, 100, 100);
    firePointer(canvas, 'pointerdown', 22, 200, 100);
    firePointer(window, 'pointercancel', 21, 100, 100);

    firePointer(canvas, 'pointerdown', 23, 300, 200);
    firePointer(window, 'pointermove', 23, 340, 200);
    firePointer(window, 'pointerup', 23, 340, 200);

    expect(camera.scrollX).toBe(400);
    expect(camera.setZoom).not.toHaveBeenCalled();

    // Temiz tek dokunuş -> tap
    firePointer(canvas, 'pointerdown', 31, 150, 120);
    firePointer(window, 'pointerup', 31, 152, 121);
    expect(onTap).toHaveBeenCalledTimes(1);

    cleanup();
    canvas.remove();
  });

  it('computeCoverMinZoom her ekran oranında haritanın viewport alanını boşluksuz kaplamasını garanti eder', () => {
    const viewports = [
      { name: 'iPhone yatay', w: 844, h: 390 },
      { name: 'iPhone Pro Max yatay', w: 932, h: 430 },
      { name: 'iPad 4:3', w: 1024, h: 768 },
      { name: 'Full HD 16:9', w: 1920, h: 1080 },
      { name: 'Ultrawide 21:9', w: 2560, h: 1080 },
      { name: '4K', w: 3840, h: 2160 },
    ];
    const mapW = 2304;
    const mapH = 1536;

    for (const vp of viewports) {
      const minZoom = computeCoverMinZoom(vp.w, vp.h, mapW, mapH, 0.38);
      // Görünen dünya alanı harita boyutunu asla aşamaz -> boşluk kalmaz
      expect(vp.w / minZoom, `${vp.name} genişlik`).toBeLessThanOrEqual(mapW + 0.001);
      expect(vp.h / minZoom, `${vp.name} yükseklik`).toBeLessThanOrEqual(mapH + 0.001);
      // minZoom altına inmeye çalışıldığında clamp engeller
      expect(clampZoomForViewport(0.1, vp.w, vp.h, mapW, mapH, 0.38, 1.65)).toBeCloseTo(minZoom, 6);
    }
  });
});
