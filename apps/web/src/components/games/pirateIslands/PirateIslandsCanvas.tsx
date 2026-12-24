'use client';

import {
  PIRATE_BUILDING_IDS,
  PIRATE_ISLANDS_ARENA_HEIGHT,
  PIRATE_ISLANDS_ARENA_WIDTH,
  type PirateBattleShipPublic,
  type PirateBuildingId,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
} from '@parti/shared';
import { useEffect, useRef } from 'react';
import {
  getPirateIslandsAtlasUrls,
  type PirateIslandsAtlasFrameName,
} from './atlasSpec';

interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface LoadedAtlas {
  img: HTMLImageElement;
  frames: Record<string, { frame: AtlasFrameRect }>;
}

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
}

interface PirateIslandsCanvasProps {
  publicState: PirateIslandsPublicState;
  privateState: PirateIslandsPrivateState | null;
  currentPlayerId: string;
  mortarAimActive: boolean;
  onSeaTap?: (worldX: number, worldY: number) => void;
  focusShipId?: string | null;
}

const BUILDING_SPRITE_MAP: Record<PirateBuildingId, PirateIslandsAtlasFrameName> = {
  governor: 'bld_governor',
  lumber: 'bld_lumber',
  forge: 'bld_forge',
  market: 'bld_market',
  tavern: 'bld_tavern',
  shipyard: 'bld_shipyard',
};

const BUILDING_ISLAND_POSITIONS: Record<PirateBuildingId, { rx: number; ry: number; label: string }> = {
  governor: { rx: 0, ry: -0.14, label: 'Konak' },
  lumber: { rx: -0.24, ry: -0.02, label: 'Kereste' },
  forge: { rx: 0.24, ry: -0.02, label: 'Demirhane' },
  market: { rx: -0.18, ry: 0.14, label: 'İskele' },
  tavern: { rx: 0.18, ry: 0.14, label: 'Taverna' },
  shipyard: { rx: 0.34, ry: 0.22, label: 'Tersane' },
};

export function PirateIslandsCanvas({
  publicState,
  privateState,
  currentPlayerId,
  mortarAimActive,
  onSeaTap,
  focusShipId,
}: PirateIslandsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlasRef = useRef<LoadedAtlas | null>(null);
  const stateRef = useRef({ publicState, privateState, currentPlayerId, mortarAimActive, focusShipId });
  stateRef.current = { publicState, privateState, currentPlayerId, mortarAimActive, focusShipId };

  const cameraRef = useRef({ x: PIRATE_ISLANDS_ARENA_WIDTH / 2, y: PIRATE_ISLANDS_ARENA_HEIGHT / 2, zoom: 0.65 });
  const particlesRef = useRef<SmokeParticle[]>([]);

  useEffect(() => {
    let cancelled = false;
    const { png, json } = getPirateIslandsAtlasUrls();
    const img = new Image();
    img.src = png;

    Promise.all([
      new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
      }),
      fetch(json)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([, parsed]) => {
      if (cancelled || !parsed?.frames) return;
      atlasRef.current = {
        img,
        frames: parsed.frames as Record<string, { frame: AtlasFrameRect }>,
      };
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const drawSprite = (
      frameName: PirateIslandsAtlasFrameName,
      dx: number,
      dy: number,
      size: number,
      rotation = 0,
      scaleX = 1,
      scaleY = 1,
    ) => {
      const atlas = atlasRef.current;
      if (!atlas) return;
      const entry = atlas.frames[frameName];
      if (!entry) return;
      const { x, y, w, h } = entry.frame;
      ctx.save();
      ctx.translate(dx, dy);
      if (rotation !== 0) ctx.rotate(rotation);
      if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
      ctx.drawImage(atlas.img, x, y, w, h, -size / 2, -size / 2, size, size);
      ctx.restore();
    };

    const spawnSmoke = (x: number, y: number, color = 'rgba(226,232,240,0.45)') => {
      if (particlesRef.current.length > 90) return;
      particlesRef.current.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 14,
        vy: -18 - Math.random() * 18,
        radius: 4 + Math.random() * 4,
        alpha: 0.72,
        color,
      });
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(300, Math.round(rect.width * dpr));
      const targetH = Math.max(180, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = rect.width;
      const h = rect.height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const { publicState: pub, privateState: priv, currentPlayerId: myId } = stateRef.current;
      const t = now / 1000;

      // Deniz arkaplanı
      const seaGrad = ctx.createLinearGradient(0, 0, 0, h);
      seaGrad.addColorStop(0, '#093452');
      seaGrad.addColorStop(0.55, '#0B4A6B');
      seaGrad.addColorStop(1, '#06263D');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, w, h);

      // Hareketli dalga çizgileri
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 2;
      for (let row = 0; row < 9; row += 1) {
        const baseY = (row + 0.6) * (h / 9);
        ctx.beginPath();
        for (let x = 0; x <= w; x += 28) {
          const waveY = baseY + Math.sin(x * 0.02 + t * 1.9 + row) * 4.5;
          if (x === 0) ctx.moveTo(x, waveY);
          else ctx.lineTo(x, waveY);
        }
        ctx.stroke();
      }

      if (pub.phase === 'ISLAND') {
        const cx = w * 0.5;
        const cy = h * 0.52;
        const islandRx = Math.min(w * 0.36, 260);
        const islandRy = Math.min(h * 0.34, 155);

        // Kıyı köpük halkası (nefes alan dalga)
        const foamPulse = 1 + Math.sin(t * 2.2) * 0.025;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.24)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 6, islandRx * 1.12 * foamPulse, islandRy * 1.12 * foamPulse, 0, 0, Math.PI * 2);
        ctx.fill();

        // Kumsal & çim ada zemini
        ctx.fillStyle = '#EAB308';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 4, islandRx, islandRy, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#15803D';
        ctx.beginPath();
        ctx.ellipse(cx, cy, islandRx * 0.84, islandRy * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();

        // Dekoratif sallanan palmiyeler
        const sway = Math.sin(t * 1.7) * 0.07;
        drawSprite('decor_palm', cx - islandRx * 0.55, cy - islandRy * 0.38, 44, sway);
        drawSprite('decor_palm_lean', cx + islandRx * 0.52, cy - islandRy * 0.34, 42, -sway * 1.2);
        drawSprite('decor_oak', cx - islandRx * 0.52, cy + islandRy * 0.36, 40, sway * 0.6);

        // İskele ve dalgada sallanan gemi
        const dockX = cx + islandRx * 0.78;
        const dockY = cy + islandRy * 0.36;
        drawSprite('island_dock', dockX, dockY, 46, 0);
        const shipBobY = Math.sin(t * 2.4) * 3.5;
        const shipRock = Math.sin(t * 1.8) * 0.08;
        const hullSprite =
          priv?.hullId === 'heavy'
            ? 'hull_heavy'
            : priv?.hullId === 'balanced'
              ? 'hull_balanced'
              : 'hull_fast';
        drawSprite(hullSprite, dockX + 44, dockY + 8 + shipBobY, 58, shipRock);

        // Binalar
        for (const bId of PIRATE_BUILDING_IDS) {
          const pos = BUILDING_ISLAND_POSITIONS[bId];
          const bx = cx + pos.rx * islandRx * 2;
          const by = cy + pos.ry * islandRy * 2;
          const lv = priv?.buildings[bId] ?? 1;
          const isUpgrading = priv?.activeUpgrade?.buildingId === bId;
          const bounce = isUpgrading ? 1 + Math.sin(t * 8) * 0.07 : 1;
          const spriteKey =
            bId === 'governor' && lv >= 3 ? 'bld_governor_grand' : BUILDING_SPRITE_MAP[bId];

          if (bId === 'forge' || bId === 'tavern' || isUpgrading) {
            if (Math.random() < dt * 2.2) {
              spawnSmoke(bx, by - 22, isUpgrading ? 'rgba(253, 224, 71, 0.55)' : undefined);
            }
          }

          drawSprite(spriteKey, bx, by, 54, 0, bounce, bounce);

          // Seviye rozeti
          ctx.fillStyle = isUpgrading ? '#F59E0B' : 'rgba(15, 23, 42, 0.85)';
          ctx.beginPath();
          ctx.roundRect(bx - 22, by + 20, 44, 16, 6);
          ctx.fill();
          ctx.fillStyle = isUpgrading ? '#0F172A' : '#F8FAFC';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${pos.label} ${lv}`, bx, by + 31);
        }
      } else if (pub.phase === 'SHIPYARD') {
        const cx = w * 0.5;
        const cy = h * 0.52;
        const bobY = Math.sin(t * 2.3) * 5;
        const rock = Math.sin(t * 1.6) * 0.07;
        const hullSprite =
          priv?.hullId === 'heavy'
            ? 'hull_heavy'
            : priv?.hullId === 'balanced'
              ? 'hull_balanced'
              : 'hull_fast';

        // Gemi altı su yansıması
        ctx.fillStyle = 'rgba(14, 165, 233, 0.22)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 36, 95, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        drawSprite(hullSprite, cx, cy + bobY, 124, rock);

        // Takılı donanım ikonları gemi etrafında
        const mods = priv?.modules ?? [];
        mods.forEach((mod, idx) => {
          const angle = (idx / Math.max(1, mods.length)) * Math.PI * 2 - Math.PI / 2;
          const mx = cx + Math.cos(angle) * 96;
          const my = cy + Math.sin(angle) * 64 + bobY * 0.4;
          const spriteKey: PirateIslandsAtlasFrameName =
            mod === 'cannon'
              ? 'mod_cannon'
              : mod === 'mortar'
                ? 'mod_mortar'
                : mod === 'armor'
                  ? 'mod_armor'
                  : mod === 'sail'
                    ? 'mod_sail'
                    : 'mod_crew';
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.beginPath();
          ctx.arc(mx, my, 18, 0, Math.PI * 2);
          ctx.fill();
          drawSprite(spriteKey, mx, my, 28, 0);
        });
      } else {
        // BATTLE / FINISHED kamera takibi
        const targetId = stateRef.current.focusShipId ?? myId;
        const focusShip =
          pub.ships.find((s) => s.playerId === targetId && s.alive) ??
          pub.ships.find((s) => s.alive) ??
          pub.ships[0];
        if (focusShip) {
          cameraRef.current.x += (focusShip.x - cameraRef.current.x) * Math.min(1, dt * 6);
          cameraRef.current.y += (focusShip.y - cameraRef.current.y) * Math.min(1, dt * 6);
        }
        const zoom = Math.max(0.42, Math.min(0.85, Math.min(w / 1150, h / 700)));
        cameraRef.current.zoom = zoom;

        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-cameraRef.current.x, -cameraRef.current.y);

        // Arena sınırı
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
        ctx.lineWidth = 6;
        ctx.strokeRect(0, 0, PIRATE_ISLANDS_ARENA_WIDTH, PIRATE_ISLANDS_ARENA_HEIGHT);

        // Adalar & Kayalıklar
        for (const obs of pub.obstacles) {
          const pulse = 1 + Math.sin(t * 2 + obs.x) * 0.03;
          ctx.fillStyle = 'rgba(186, 230, 253, 0.2)';
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, obs.radius * 1.14 * pulse, 0, Math.PI * 2);
          ctx.fill();
          const spr: PirateIslandsAtlasFrameName =
            obs.kind === 'island'
              ? 'sea_island'
              : obs.kind === 'skull_rock'
                ? 'sea_skull_rock'
                : obs.kind === 'cliff'
                  ? 'sea_cliff'
                  : 'sea_rock';
          drawSprite(spr, obs.x, obs.y, obs.radius * 2.1, 0);
        }

        // Gemiler
        for (const ship of pub.ships) {
          drawBattleShip(ctx, ship, ship.playerId === myId, t, drawSprite);
        }

        ctx.restore();
      }

      // Parçacık (duman) güncelleme ve çizimi
      const nextParticles: SmokeParticle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.radius += dt * 7;
        p.alpha -= dt * 0.65;
        if (p.alpha > 0.02) {
          nextParticles.push(p);
          ctx.fillStyle = p.color.replace(/[\d.]+\)$/, `${p.alpha.toFixed(2)})`);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      particlesRef.current = nextParticles;

      rafId = requestAnimationFrame(renderFrame);
    };

    const drawBattleShip = (
      context: CanvasRenderingContext2D,
      ship: PirateBattleShipPublic,
      isMine: boolean,
      t: number,
      spriteFn: (
        name: PirateIslandsAtlasFrameName,
        dx: number,
        dy: number,
        size: number,
        rot?: number,
      ) => void,
    ) => {
      if (!ship.alive) {
        spriteFn('shipwreck', ship.x, ship.y, 58, 0.2);
        return;
      }
      const bob = Math.sin(t * 2.8 + ship.x * 0.01) * 2.5;
      const hullSpr: PirateIslandsAtlasFrameName =
        ship.hullId === 'heavy'
          ? 'hull_heavy'
          : ship.hullId === 'balanced'
            ? 'hull_balanced'
            : 'hull_fast';

      if (isMine && ship.waypointX !== null && ship.waypointY !== null) {
        context.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        context.setLineDash([8, 8]);
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(ship.x, ship.y);
        context.lineTo(ship.waypointX, ship.waypointY);
        context.stroke();
        context.setLineDash([]);
      }

      spriteFn(hullSpr, ship.x, ship.y + bob, 66, ship.headingRad + Math.PI / 2);

      // Can barı
      const hpPct = ship.maxHp > 0 ? Math.max(0, ship.hp / ship.maxHp) : 0;
      context.fillStyle = 'rgba(15, 23, 42, 0.85)';
      context.fillRect(ship.x - 28, ship.y - 46, 56, 8);
      context.fillStyle = hpPct > 0.5 ? '#22C55E' : hpPct > 0.25 ? '#F59E0B' : '#EF4444';
      context.fillRect(ship.x - 27, ship.y - 45, Math.round(54 * hpPct), 6);
      context.fillStyle = '#F8FAFC';
      context.font = 'bold 12px sans-serif';
      context.textAlign = 'center';
      context.fillText(ship.nickname, ship.x, ship.y - 52);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (publicState.phase !== 'BATTLE' || !onSeaTap) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;
    const worldX = Math.max(0, Math.min(PIRATE_ISLANDS_ARENA_WIDTH, cam.x + (sx - rect.width / 2) / cam.zoom));
    const worldY = Math.max(0, Math.min(PIRATE_ISLANDS_ARENA_HEIGHT, cam.y + (sy - rect.height / 2) / cam.zoom));
    onSeaTap(worldX, worldY);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => e.preventDefault()}
      className={`h-full w-full touch-none select-none rounded-2xl border border-sky-400/25 ${
        mortarAimActive ? 'cursor-crosshair' : 'cursor-pointer'
      }`}
    />
  );
}
