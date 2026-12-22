'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  SKY_DROP_BUMP_PAIR_COOLDOWN_MS,
  SKY_DROP_HEX_GRID,
  SKY_DROP_ROUND_RESULT_MS,
  SKY_DROP_TILES_PER_LAYER,
  generateSkyDropTileKinds,
  skyDropLayerY,
  skyDropTileFlatIndex,
  type GameStreamPayload,
  type SkyDropKnockbackEvent,
  type SkyDropPublicState,
  type SkyDropStreamBroadcast,
  type SkyDropTileKind,
} from '@parti/shared';
import {
  detectBrowserBackroomsControlMode,
  type BackroomsControlMode,
} from '../backrooms/backroomsControls';
import { skyDropAudio } from './skyDropAudio';
import {
  SKY_DROP_DASH_COOLDOWN,
  advanceSoloToNextRound,
  applySkyDropKnockback,
  createLocalPhysicsBody,
  createSoloSkyDropMatch,
  detectSkyDropDashBumps,
  resolveSkyDropLayerAtOrBelow,
  stepLocalPlayerPhysics,
  stepSoloSkyDropMatch,
  type LocalPhysicsBody,
  type SoloSkyDropConfig,
  type SoloSkyDropMatch,
} from './skyDropPhysics';
import { createSkyDropWorld } from './skyDropWorld';

export interface SkyDropMultiplayerProps {
  state: SkyDropPublicState;
  currentPlayerId: string;
  isHost: boolean;
  onAction: (action: unknown) => Promise<void>;
  onSendStream: (payload: unknown) => void;
  onSubscribeStream: (listener: (payload: GameStreamPayload) => void) => () => void;
  onReturnToLobby: () => Promise<void>;
}

export interface SkyDropGameProps {
  multiplayer?: SkyDropMultiplayerProps;
  soloConfig?: Partial<SoloSkyDropConfig>;
  onExitSolo?: () => void;
}

interface RemotePoseCache {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vy: number;
  grounded: boolean;
  dashing: boolean;
  updatedAt: number;
}

interface PendingBurst {
  x: number;
  y: number;
  z: number;
  color: string;
  count: number;
}

interface CalloutBanner {
  id: number;
  text: string;
  tone: 'amber' | 'rose' | 'cyan';
}

const LAYER_BAR_CLASSES: readonly string[] = [
  'bg-cyan-400',
  'bg-amber-400',
  'bg-rose-400',
  'bg-violet-400',
];

const SKY_DROP_BEST_KEY = 'parti:skydrop-best';

function readSoloBestScore(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(SKY_DROP_BEST_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

function writeSoloBestScore(score: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SKY_DROP_BEST_KEY, String(Math.floor(score)));
  } catch {
    // Depolama kısıtlıysa sessizce geç
  }
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function SkyDropGame({ multiplayer, soloConfig, onExitSolo }: SkyDropGameProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [soloMatchSeed, setSoloMatchSeed] = useState(1);
  const [detectedControlMode, setDetectedControlMode] = useState<BackroomsControlMode>('pc');
  const [manualControlMode, setManualControlMode] = useState<BackroomsControlMode | null>(null);
  const controlMode: BackroomsControlMode = manualControlMode ?? detectedControlMode;
  const isMobileControls = controlMode === 'mobile';

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [dashCooldownRatio, setDashCooldownRatio] = useState(0);
  const [spectateTargetId, setSpectateTargetId] = useState<string | null>(null);
  const [callout, setCallout] = useState<CalloutBanner | null>(null);
  const [soloBestScore, setSoloBestScore] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [hudTick, setHudTick] = useState(0);

  const multiplayerRef = useRef(multiplayer);
  multiplayerRef.current = multiplayer;
  const soloConfigRef = useRef(soloConfig);
  soloConfigRef.current = soloConfig;
  const isMobileControlsRef = useRef(false);
  isMobileControlsRef.current = isMobileControls;

  // Solo match state stored in ref for smooth 60fps loop + mirrored snapshot for HUD
  const soloMatchRef = useRef<SoloSkyDropMatch | null>(
    multiplayer ? null : createSoloSkyDropMatch(soloConfig),
  );

  // Sunucu saat farkı (geri sayım ve kaos zamanlayıcısı akıcı çalışsın)
  const serverClockOffsetRef = useRef<number | null>(null);

  // Remote interpolated positions & pending multiplayer events
  const remotePosesRef = useRef<Map<string, RemotePoseCache>>(new Map());
  const localCrackedTilesRef = useRef<Map<number, number>>(new Map());
  const pendingKnockbacksRef = useRef<SkyDropKnockbackEvent[]>([]);
  const pendingBurstsRef = useRef<PendingBurst[]>([]);
  const localBumpCooldownsRef = useRef<Map<string, number>>(new Map());
  const cameraShakeRef = useRef(0);
  const spectateTargetIdRef = useRef<string | null>(null);
  const liveLocalYRef = useRef<number | null>(null);
  const calloutSeqRef = useRef(0);
  const calloutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerCallout = (text: string, tone: CalloutBanner['tone']) => {
    calloutSeqRef.current += 1;
    const id = calloutSeqRef.current;
    setCallout({ id, text, tone });
    if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
    calloutTimerRef.current = setTimeout(() => {
      setCallout((prev) => (prev?.id === id ? null : prev));
    }, 1_650);
  };
  const triggerCalloutRef = useRef(triggerCallout);
  triggerCalloutRef.current = triggerCallout;

  // Touch & PC input refs
  const touchStickRef = useRef({ x: 0, y: 0 });
  const touchThumbRef = useRef<HTMLDivElement>(null);
  const touchStickPointerRef = useRef<number | null>(null);
  const touchLookPointerRef = useRef<number | null>(null);
  const touchLookPosRef = useRef({ x: 0, y: 0 });
  const touchLookDeltaRef = useRef({ x: 0, y: 0 });
  const touchJumpQueuedRef = useRef(false);
  const touchDashQueuedRef = useRef(false);
  const pcDragPointerRef = useRef<number | null>(null);
  const pcDragPosRef = useRef({ x: 0, y: 0 });
  const pcDragMovedRef = useRef(false);
  const cameraYawRef = useRef(0);
  const cameraPitchRef = useRef(0.46);

  useEffect(() => {
    setIsMuted(skyDropAudio.isMuted());
    setSoloBestScore(readSoloBestScore());
    return () => {
      if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (multiplayer) {
      serverClockOffsetRef.current = multiplayer.state.serverNow - performance.now();
    } else {
      serverClockOffsetRef.current = null;
    }
  }, [multiplayer, multiplayer?.state]);

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)');
    const fine = window.matchMedia('(pointer: fine)');
    const hover = window.matchMedia('(hover: hover)');
    const sync = () => setDetectedControlMode(detectBrowserBackroomsControlMode());
    sync();
    coarse.addEventListener('change', sync);
    fine.addEventListener('change', sync);
    hover.addEventListener('change', sync);
    return () => {
      coarse.removeEventListener('change', sync);
      fine.removeEventListener('change', sync);
      hover.removeEventListener('change', sync);
    };
  }, []);

  useEffect(() => {
    if (isMobileControls) {
      document.exitPointerLock?.();
    } else {
      touchStickPointerRef.current = null;
      touchStickRef.current = { x: 0, y: 0 };
      touchLookPointerRef.current = null;
      touchLookDeltaRef.current = { x: 0, y: 0 };
    }
  }, [isMobileControls]);

  useEffect(() => {
    setCanFullscreen(
      typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled && hostRef.current?.requestFullscreen),
    );
    const updateFs = () => setIsFullscreen(document.fullscreenElement === hostRef.current);
    document.addEventListener('fullscreenchange', updateFs);
    return () => document.removeEventListener('fullscreenchange', updateFs);
  }, []);

  // Çok oyunculu akış dinleyicisi
  useEffect(() => {
    if (!multiplayer) return;
    const unsub = multiplayer.onSubscribeStream((packet) => {
      const payload = packet.payload as SkyDropStreamBroadcast | undefined;
      if (!payload || payload.kind !== 'PLAYER_MOVE') return;
      if (payload.playerId !== multiplayer.currentPlayerId) {
        remotePosesRef.current.set(payload.playerId, {
          x: payload.x,
          y: payload.y,
          z: payload.z,
          yaw: payload.yaw,
          vy: payload.vy,
          grounded: payload.grounded,
          dashing: payload.dashing,
          updatedAt: performance.now(),
        });
        if (payload.crackedTileKey !== undefined) {
          localCrackedTilesRef.current.set(payload.crackedTileKey, performance.now());
        }
      }
      if (payload.knockbacks && payload.knockbacks.length > 0) {
        for (const kb of payload.knockbacks) {
          if (kb.targetId === multiplayer.currentPlayerId) {
            pendingKnockbacksRef.current.push(kb);
          } else {
            const pose = remotePosesRef.current.get(kb.targetId);
            const fallback = multiplayerRef.current?.state.players.find(
              (pl) => pl.id === kb.targetId,
            );
            const bx = pose?.x ?? fallback?.x;
            const by = pose?.y ?? fallback?.y;
            const bz = pose?.z ?? fallback?.z;
            if (bx !== undefined && by !== undefined && bz !== undefined) {
              pendingBurstsRef.current.push({
                x: bx,
                y: by + 0.7,
                z: bz,
                color: '#fb923c',
                count: 10,
              });
            }
          }
        }
      }
    });
    return unsub;
  }, [multiplayer?.onSubscribeStream, multiplayer?.currentPlayerId]);

  const cycleSpectator = (dir: 1 | -1) => {
    const state = multiplayerRef.current?.state ?? soloMatchRef.current?.publicState;
    if (!state) return;
    const alive = state.players.filter((p) => p.alive && !p.isRemoved);
    if (alive.length === 0) return;
    const curIdx = alive.findIndex((p) => p.id === spectateTargetIdRef.current);
    const baseIdx = curIdx >= 0 ? curIdx : 0;
    const nextIdx = (baseIdx + dir + alive.length) % alive.length;
    const nextId = alive[nextIdx]!.id;
    spectateTargetIdRef.current = nextId;
    setSpectateTargetId(nextId);
  };
  const cycleSpectatorRef = useRef(cycleSpectator);
  cycleSpectatorRef.current = cycleSpectator;

  const layerCount = multiplayer?.state.layerCount ?? soloMatchRef.current?.layerCount ?? 3;

  // Ana Three.js sahnesi ve oyun döngüsü
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    if (!multiplayerRef.current && soloMatchRef.current === null) {
      soloMatchRef.current = createSoloSkyDropMatch(soloConfigRef.current);
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = 'block h-full w-full touch-none select-none';
    host.insertBefore(renderer.domElement, host.firstChild);

    const camera = new THREE.PerspectiveCamera(
      68,
      Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight),
      0.1,
      200,
    );
    const world = createSkyDropWorld(layerCount);

    const resizeObserver = new ResizeObserver(() => {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(host);

    // Klavye durumu
    const keys = new Set<string>();
    let pcJumpQueued = false;
    let pcDashQueued = false;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      keys.add(e.code);
      const curState = multiplayerRef.current?.state ?? soloMatchRef.current?.publicState;
      const curId =
        multiplayerRef.current?.currentPlayerId ?? soloMatchRef.current?.humanId ?? 'human';
      const curMe = curState?.players.find((p) => p.id === curId);
      if (curState?.phase === 'PLAYING' && curMe && !curMe.alive) {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          cycleSpectatorRef.current(-1);
          return;
        }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          cycleSpectatorRef.current(1);
          return;
        }
      }
      if (e.code === 'Space') {
        pcJumpQueued = true;
        e.preventDefault();
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        pcDashQueued = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      cameraYawRef.current -= e.movementX * 0.0028;
      cameraPitchRef.current = Math.max(
        0.16,
        Math.min(0.95, cameraPitchRef.current + e.movementY * 0.0022),
      );
    };
    const onPointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === renderer.domElement);
    };
    const onCanvasClick = () => {
      if (isMobileControlsRef.current) return;
      if (pcDragMovedRef.current) {
        pcDragMovedRef.current = false;
        return;
      }
      const currentState = multiplayerRef.current?.state ?? soloMatchRef.current?.publicState;
      if (
        currentState?.phase === 'PLAYING' &&
        document.pointerLockElement !== renderer.domElement
      ) {
        void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => {});
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('click', onCanvasClick);

    let localBody: LocalPhysicsBody | null = null;
    let activeRoundNum = -1;
    let cachedTileKindsKey = '';
    let cachedTileKinds: SkyDropTileKind[] = [];
    let prevBombDropCount = 0;
    let lastCountdownBeat = -1;
    let lastStreamSentAt = 0;
    let lastHudSyncAt = 0;
    let prevAlive = true;
    let prevStarsCollected = 0;
    let prevPhase: SkyDropPublicState['phase'] | null = null;
    let chaosSoundPlayedForRound = -1;
    let snapCameraNextFrame = true;

    let rafId = 0;
    let prevFrameTime = performance.now();
    const startTime = prevFrameTime;
    const camLookTarget = new THREE.Vector3();
    const camDesiredPos = new THREE.Vector3();

    const loop = (nowMs: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.min((nowMs - prevFrameTime) / 1000, 0.05);
      prevFrameTime = nowMs;
      const elapsedSec = (nowMs - startTime) / 1000;

      // Dokunmatik kamera bakışı + Q/E klavye dönüşü
      if (touchLookDeltaRef.current.x !== 0 || touchLookDeltaRef.current.y !== 0) {
        cameraYawRef.current -= touchLookDeltaRef.current.x * 0.0055;
        cameraPitchRef.current = Math.max(
          0.16,
          Math.min(0.95, cameraPitchRef.current + touchLookDeltaRef.current.y * 0.004),
        );
        touchLookDeltaRef.current.x = 0;
        touchLookDeltaRef.current.y = 0;
      }
      if (keys.has('KeyQ')) cameraYawRef.current += 2.2 * dt;
      if (keys.has('KeyE')) cameraYawRef.current -= 2.2 * dt;

      // Hareket girdisi
      let moveX = touchStickRef.current.x;
      let moveZ = -touchStickRef.current.y;
      if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;

      const wantJump = pcJumpQueued || touchJumpQueuedRef.current;
      const wantDash = pcDashQueued || touchDashQueuedRef.current;
      pcJumpQueued = false;
      pcDashQueued = false;
      touchJumpQueuedRef.current = false;
      touchDashQueuedRef.current = false;

      const mp = multiplayerRef.current;
      let renderState: SkyDropPublicState;
      let localId: string;
      let estServerNow = 0;

      if (mp) {
        renderState = mp.state;
        localId = mp.currentPlayerId;
        estServerNow =
          serverClockOffsetRef.current !== null
            ? nowMs + serverClockOffsetRef.current
            : renderState.serverNow;

        if (renderState.roundNumber !== activeRoundNum) {
          activeRoundNum = renderState.roundNumber;
          const me = renderState.players.find((p) => p.id === localId);
          if (me) {
            localBody = createLocalPhysicsBody({
              x: me.x,
              y: me.y,
              z: me.z,
              yaw: me.yaw,
            });
            cameraYawRef.current = me.yaw;
            prevAlive = me.alive;
            prevStarsCollected = me.starsCollected;
          }
          lastCountdownBeat = -1;
          chaosSoundPlayedForRound = -1;
          prevBombDropCount = 0;
          snapCameraNextFrame = true;
          spectateTargetIdRef.current = null;
          setSpectateTargetId(null);
          localCrackedTilesRef.current.clear();
          remotePosesRef.current.clear();
          pendingKnockbacksRef.current.length = 0;
          localBumpCooldownsRef.current.clear();
        }

        const kindsKey = `${renderState.seed}:${renderState.layerCount}`;
        if (cachedTileKindsKey !== kindsKey) {
          cachedTileKindsKey = kindsKey;
          cachedTileKinds = generateSkyDropTileKinds(renderState.seed, renderState.layerCount);
        }

        while (pendingBurstsRef.current.length > 0) {
          const b = pendingBurstsRef.current.shift()!;
          world.spawnBurst(b.x, b.y, b.z, b.color, b.count);
        }

        const me = renderState.players.find((p) => p.id === localId);
        if (me && me.starsCollected > prevStarsCollected) {
          prevStarsCollected = me.starsCollected;
          if (localBody) {
            localBody = { ...localBody, dashCooldown: 0 };
          }
          skyDropAudio.star();
          world.spawnBurst(
            localBody?.x ?? me.x,
            (localBody?.y ?? me.y) + 0.8,
            localBody?.z ?? me.z,
            '#fde047',
            12,
          );
          triggerCalloutRef.current('+15 ★ & ATILMA HAZIR!', 'amber');
        }

        // Şok karosu patlama tespiti
        let bombDropsNow = 0;
        for (let idx = 0; idx < cachedTileKinds.length; idx += 1) {
          if (cachedTileKinds[idx] === 'bomb' && renderState.tileStates[idx] === 2) {
            bombDropsNow += 1;
          }
        }
        if (bombDropsNow > prevBombDropCount) {
          prevBombDropCount = bombDropsNow;
          skyDropAudio.bomb();
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.25);
          triggerCalloutRef.current('💥 ŞOK PATLAMASI!', 'rose');
        }

        if (renderState.phase === 'COUNTDOWN' && renderState.phaseEndsAt !== null) {
          const secLeft = Math.min(
            3,
            Math.max(1, Math.ceil((renderState.phaseEndsAt - estServerNow) / 1000)),
          );
          if (secLeft !== lastCountdownBeat) {
            lastCountdownBeat = secLeft;
            skyDropAudio.countdownTick(false);
          }
        } else if (renderState.phase === 'PLAYING' && lastCountdownBeat !== 0) {
          lastCountdownBeat = 0;
          skyDropAudio.countdownTick(true);
        }

        if (
          renderState.phase === 'PLAYING' &&
          renderState.chaosStartsAt != null &&
          estServerNow >= renderState.chaosStartsAt &&
          chaosSoundPlayedForRound !== renderState.roundNumber
        ) {
          chaosSoundPlayedForRound = renderState.roundNumber;
          skyDropAudio.chaos();
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.28);
          triggerCalloutRef.current('🔥 KAOS BAŞLADI!', 'rose');
        }

        if (
          (renderState.phase === 'ROUND_RESULT' || renderState.phase === 'GAME_OVER') &&
          prevPhase === 'PLAYING' &&
          renderState.lastRoundWinnerIds.includes(localId)
        ) {
          skyDropAudio.roundWin();
        }
        prevPhase = renderState.phase;

        if (me && me.alive && renderState.phase === 'PLAYING' && localBody) {
          if (pendingKnockbacksRef.current.length > 0) {
            while (pendingKnockbacksRef.current.length > 0) {
              const kb = pendingKnockbacksRef.current.shift()!;
              localBody = applySkyDropKnockback(localBody, kb.dirX, kb.dirZ);
              world.spawnBurst(localBody.x, localBody.y + 0.7, localBody.z, '#fb7185', 12);
            }
            cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.35);
            skyDropAudio.bump();
            triggerCalloutRef.current('⚡ İTİLDİN!', 'rose');
          }

          const effectiveTiles = renderState.tileStates.map((st, idx) =>
            st === 0 && localCrackedTilesRef.current.has(idx) ? 1 : st,
          );
          const stepRes = stepLocalPlayerPhysics(
            localBody,
            {
              moveX,
              moveZ,
              cameraYaw: cameraYawRef.current,
              wantJump,
              wantDash,
            },
            effectiveTiles,
            renderState.layerCount,
            dt,
            cachedTileKinds,
          );
          localBody = stepRes.body;

          if (stepRes.bounced) {
            skyDropAudio.bounce();
            world.spawnBurst(localBody.x, localBody.y + 0.1, localBody.z, '#10b981', 12);
            triggerCalloutRef.current('🚀 ZIPLAMA KAROSU!', 'cyan');
          } else if (stepRes.jumped) {
            skyDropAudio.jump();
            world.spawnBurst(localBody.x, localBody.y + 0.1, localBody.z, '#bae6fd', 5);
          }
          if (stepRes.landed) {
            skyDropAudio.land();
          }
          if (stepRes.dashed) {
            skyDropAudio.dash();
            world.spawnBurst(localBody.x, localBody.y + 0.6, localBody.z, '#38bdf8', 10);
          }
          if (stepRes.stoodTileFlatIndex !== null) {
            const flatIdx = stepRes.stoodTileFlatIndex;
            if (
              renderState.tileStates[flatIdx] === 0 &&
              !localCrackedTilesRef.current.has(flatIdx)
            ) {
              localCrackedTilesRef.current.set(flatIdx, nowMs);
              skyDropAudio.crack();
            }
          }

          // Yerel itme (dash-bump) geri bildirimi
          let bumpedNow = false;
          if (localBody.dashing) {
            const candidates = renderState.players
              .filter((p) => p.id !== localId && p.alive && !p.isRemoved)
              .map((p) => {
                const pose = remotePosesRef.current.get(p.id);
                return {
                  id: p.id,
                  x: pose?.x ?? p.x,
                  y: pose?.y ?? p.y,
                  z: pose?.z ?? p.z,
                };
              });
            const hits = detectSkyDropDashBumps(
              {
                id: localId,
                x: localBody.x,
                y: localBody.y,
                z: localBody.z,
                yaw: localBody.yaw,
              },
              candidates,
            );
            for (const hit of hits) {
              if ((localBumpCooldownsRef.current.get(hit.targetId) ?? 0) > nowMs) continue;
              localBumpCooldownsRef.current.set(
                hit.targetId,
                nowMs + SKY_DROP_BUMP_PAIR_COOLDOWN_MS,
              );
              const target = candidates.find((c) => c.id === hit.targetId);
              if (target) {
                world.spawnBurst(
                  (localBody.x + target.x) * 0.5,
                  target.y + 0.7,
                  (localBody.z + target.z) * 0.5,
                  '#38bdf8',
                  12,
                );
              }
              bumpedNow = true;
            }
            if (bumpedNow) {
              skyDropAudio.bump();
              cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.25);
              triggerCalloutRef.current('💥 İTME!', 'amber');
            }
          }

          if (stepRes.dashed || bumpedNow || nowMs - lastStreamSentAt >= 50) {
            lastStreamSentAt = nowMs;
            mp.onSendStream({
              type: 'SYNC',
              x: localBody.x,
              y: localBody.y,
              z: localBody.z,
              yaw: localBody.yaw,
              vy: localBody.vy,
              grounded: localBody.grounded,
              dashing: localBody.dashing,
            });
          }
        } else if (me && !me.alive && prevAlive) {
          prevAlive = false;
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.4);
          skyDropAudio.fall();
        }
      } else {
        const solo = soloMatchRef.current!;
        if (solo.publicState.roundNumber !== activeRoundNum) {
          activeRoundNum = solo.publicState.roundNumber;
          cameraYawRef.current = solo.humanBody.yaw;
          lastCountdownBeat = -1;
          snapCameraNextFrame = true;
          spectateTargetIdRef.current = null;
          setSpectateTargetId(null);
        }
        const soloPrevPhase = solo.publicState.phase;
        const step = stepSoloSkyDropMatch(
          solo,
          {
            moveX,
            moveZ,
            cameraYaw: cameraYawRef.current,
            wantJump,
            wantDash,
          },
          dt,
        );
        soloMatchRef.current = step.match;
        localBody = step.match.humanBody;
        renderState = step.match.publicState;
        localId = step.match.humanId;
        estServerNow = renderState.serverNow;
        cachedTileKinds = step.match.tileKinds;

        if (renderState.phase === 'COUNTDOWN' && renderState.phaseEndsAt !== null) {
          const secLeft = Math.min(
            3,
            Math.max(1, Math.ceil((renderState.phaseEndsAt - estServerNow) / 1000)),
          );
          if (secLeft !== lastCountdownBeat) {
            lastCountdownBeat = secLeft;
            skyDropAudio.countdownTick(false);
          }
        } else if (soloPrevPhase === 'COUNTDOWN' && renderState.phase === 'PLAYING') {
          lastCountdownBeat = 0;
          skyDropAudio.countdownTick(true);
        }

        if (step.humanEvents.bounced) {
          skyDropAudio.bounce();
          world.spawnBurst(localBody.x, localBody.y + 0.1, localBody.z, '#10b981', 12);
          triggerCalloutRef.current('🚀 ZIPLAMA KAROSU!', 'cyan');
        } else if (step.humanEvents.jumped) {
          skyDropAudio.jump();
          world.spawnBurst(localBody.x, localBody.y + 0.1, localBody.z, '#bae6fd', 5);
        }
        if (step.humanEvents.landed) {
          skyDropAudio.land();
        }
        if (step.humanEvents.dashed) {
          skyDropAudio.dash();
          world.spawnBurst(localBody.x, localBody.y + 0.6, localBody.z, '#38bdf8', 10);
        }
        if (step.humanEvents.cracked) skyDropAudio.crack();
        if (step.humanEvents.bombExploded) {
          skyDropAudio.bomb();
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.25);
          triggerCalloutRef.current('💥 ŞOK PATLAMASI!', 'rose');
        }
        if (step.humanEvents.collectedStar) {
          skyDropAudio.star();
          world.spawnBurst(localBody.x, localBody.y + 0.8, localBody.z, '#fde047', 12);
          triggerCalloutRef.current('+15 ★ & ATILMA HAZIR!', 'amber');
        }
        for (const impact of step.humanEvents.bumpImpacts) {
          world.spawnBurst(impact.x, impact.y, impact.z, '#fb923c', 12);
        }
        if (step.humanEvents.bumpedOpponent) {
          skyDropAudio.bump();
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.25);
          triggerCalloutRef.current('💥 İTME!', 'amber');
        } else if (step.humanEvents.wasBumped) {
          skyDropAudio.bump();
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.35);
          triggerCalloutRef.current('⚡ İTİLDİN!', 'rose');
        }
        if (step.humanEvents.chaosStarted) {
          skyDropAudio.chaos();
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.3);
          triggerCalloutRef.current('🔥 KAOS BAŞLADI!', 'rose');
        }
        if (step.humanEvents.fell) {
          cameraShakeRef.current = Math.max(cameraShakeRef.current, 0.4);
          skyDropAudio.fall();
        }
        if (step.humanEvents.roundWon) {
          skyDropAudio.roundWin();
        }
      }

      // Yerel öngörülen çatlakları publicState ile harmanla (en fazla 900ms tut)
      const displayTiles = renderState.tileStates.map((st, idx) => {
        if (st !== 0) {
          localCrackedTilesRef.current.delete(idx);
          return st;
        }
        const localAt = localCrackedTilesRef.current.get(idx);
        if (localAt !== undefined && nowMs - localAt < 900) {
          return 1;
        }
        return st;
      });

      world.updateTiles(displayTiles, renderState.layerCount, elapsedSec, cachedTileKinds);
      world.updateStars(renderState.stars, elapsedSec);

      const activePlayerIds = new Set(renderState.players.map((p) => p.id));
      world.removeStaleRunners(activePlayerIds);

      const topScore = renderState.players.reduce((mx, p) => Math.max(mx, p.totalScore), 0);
      const meNow = renderState.players.find((p) => p.id === localId);
      liveLocalYRef.current =
        meNow && meNow.alive && localBody && renderState.phase === 'PLAYING'
          ? localBody.y
          : (meNow?.y ?? null);

      const aliveActive = renderState.players.filter((p) => p.alive && !p.isRemoved);
      let camFocus: { x: number; y: number; z: number } | null = null;
      let resolvedSpecId: string | null = null;

      renderState.players.forEach((p, idx) => {
        const isLocal = p.id === localId;
        const remote = !isLocal ? remotePosesRef.current.get(p.id) : undefined;
        const useLocalPose = isLocal && localBody && p.alive && renderState.phase === 'PLAYING';
        const px = useLocalPose ? localBody!.x : (remote?.x ?? p.x);
        const py = useLocalPose ? localBody!.y : (remote?.y ?? p.y);
        const pz = useLocalPose ? localBody!.z : (remote?.z ?? p.z);
        const pyaw = useLocalPose ? localBody!.yaw : (remote?.yaw ?? p.yaw);
        const pvy = useLocalPose ? localBody!.vy : (remote?.vy ?? p.vy);
        const pgrounded = useLocalPose ? localBody!.grounded : (remote?.grounded ?? p.grounded);
        const pdashing = useLocalPose ? localBody!.dashing : (remote?.dashing ?? p.dashing);

        world.syncRunner(
          p.id,
          p.nickname,
          p.color,
          idx,
          {
            x: px,
            y: py,
            z: pz,
            yaw: pyaw,
            vy: pvy,
            grounded: pgrounded,
            dashing: pdashing,
            alive: p.alive && !p.isRemoved,
            isLocal: Boolean(useLocalPose),
            isLeader: topScore > 0 && p.totalScore === topScore,
          },
          displayTiles,
          renderState.layerCount,
          dt,
        );

        if (isLocal && p.alive && !p.isRemoved) {
          camFocus = { x: px, y: py, z: pz };
        }
      });

      if (!camFocus) {
        const target =
          aliveActive.find((p) => p.id === spectateTargetIdRef.current) ?? aliveActive[0];
        if (target) {
          resolvedSpecId = target.id;
          const pose = remotePosesRef.current.get(target.id);
          camFocus = {
            x: pose?.x ?? target.x,
            y: pose?.y ?? target.y,
            z: pose?.z ?? target.z,
          };
        } else {
          camFocus = { x: 0, y: skyDropLayerY(0, renderState.layerCount), z: 0 };
        }
      }

      if (resolvedSpecId !== spectateTargetIdRef.current) {
        spectateTargetIdRef.current = resolvedSpecId;
        setSpectateTargetId(resolvedSpecId);
      }

      // Üçüncü şahıs takip kamerası + dash FOV + sarsıntı
      const isDashingNow = Boolean(
        localBody?.dashing && meNow?.alive && renderState.phase === 'PLAYING',
      );
      const targetFov = isDashingNow ? 74 : 68;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
        camera.updateProjectionMatrix();
      }

      cameraShakeRef.current = Math.max(0, cameraShakeRef.current - dt * 1.8);
      const shake = cameraShakeRef.current;
      const shakeX = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.45 : 0;
      const shakeY = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.35 : 0;

      const camDist = 6.2;
      const horizDist = Math.cos(cameraPitchRef.current) * camDist;
      const camHeight = Math.sin(cameraPitchRef.current) * camDist + 1.25;
      camDesiredPos.set(
        camFocus.x + Math.sin(cameraYawRef.current) * horizDist + shakeX,
        camFocus.y + camHeight + shakeY,
        camFocus.z + Math.cos(cameraYawRef.current) * horizDist,
      );

      if (snapCameraNextFrame) {
        camera.position.copy(camDesiredPos);
        snapCameraNextFrame = false;
      } else {
        camera.position.lerp(camDesiredPos, Math.min(1, dt * 12));
      }
      camLookTarget.set(camFocus.x, camFocus.y + 1.05, camFocus.z);
      camera.lookAt(camLookTarget);

      const isChaosNow =
        renderState.phase === 'PLAYING' &&
        renderState.chaosStartsAt != null &&
        estServerNow >= renderState.chaosStartsAt;
      world.updateEffects(dt, elapsedSec, isChaosNow);
      renderer.render(world.scene, camera);

      if (nowMs - lastHudSyncAt >= 90) {
        lastHudSyncAt = nowMs;
        const ratio = localBody
          ? Math.max(0, Math.min(1, localBody.dashCooldown / SKY_DROP_DASH_COOLDOWN))
          : 0;
        setDashCooldownRatio(ratio);
        setHudTick((t) => (t + 1) % 10000);
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('click', onCanvasClick);
      document.exitPointerLock?.();
      world.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [layerCount, soloMatchSeed]);

  // Joystick dokunmatik yardımcıları
  const updateTouchStick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchStickPointerRef.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const maxOffset = rect.width * 0.34;
    const rawX = event.clientX - (rect.left + rect.width / 2);
    const rawY = event.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(rawX, rawY);
    const ratio = len > maxOffset ? maxOffset / len : 1;
    const x = rawX * ratio;
    const y = rawY * ratio;
    touchStickRef.current = { x: x / maxOffset, y: y / maxOffset };
    if (touchThumbRef.current) {
      touchThumbRef.current.style.transform = `translate(${x}px, ${y}px)`;
    }
  };

  const endTouchStick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchStickPointerRef.current !== event.pointerId) return;
    touchStickPointerRef.current = null;
    touchStickRef.current = { x: 0, y: 0 };
    if (touchThumbRef.current) {
      touchThumbRef.current.style.transform = 'translate(0, 0)';
    }
  };

  const startTouchLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isMobileControlsRef.current) return;
    const host = hostRef.current;
    if (!host || event.clientX < host.getBoundingClientRect().left + host.clientWidth * 0.4) return;
    event.preventDefault();
    touchLookPointerRef.current = event.pointerId;
    touchLookPosRef.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveTouchLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchLookPointerRef.current !== event.pointerId) return;
    event.preventDefault();
    touchLookDeltaRef.current.x += event.clientX - touchLookPosRef.current.x;
    touchLookDeltaRef.current.y += event.clientY - touchLookPosRef.current.y;
    touchLookPosRef.current = { x: event.clientX, y: event.clientY };
  };

  const endTouchLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (touchLookPointerRef.current === event.pointerId) {
      touchLookPointerRef.current = null;
    }
  };

  const startPcDragLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isMobileControlsRef.current || document.pointerLockElement) return;
    if (event.button !== 0) return;
    pcDragPointerRef.current = event.pointerId;
    pcDragPosRef.current = { x: event.clientX, y: event.clientY };
    pcDragMovedRef.current = false;
  };

  const movePcDragLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pcDragPointerRef.current !== event.pointerId || document.pointerLockElement) return;
    const dx = event.clientX - pcDragPosRef.current.x;
    const dy = event.clientY - pcDragPosRef.current.y;
    if (Math.hypot(dx, dy) > 3) {
      pcDragMovedRef.current = true;
    }
    cameraYawRef.current -= dx * 0.005;
    cameraPitchRef.current = Math.max(0.16, Math.min(0.95, cameraPitchRef.current + dy * 0.0038));
    pcDragPosRef.current = { x: event.clientX, y: event.clientY };
  };

  const endPcDragLook = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pcDragPointerRef.current === event.pointerId) {
      pcDragPointerRef.current = null;
    }
  };

  const toggleFullscreen = async () => {
    const host = hostRef.current;
    if (!host) return;
    try {
      if (document.fullscreenElement === host) await document.exitFullscreen();
      else await host.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      setIsFullscreen(document.fullscreenElement === host);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    skyDropAudio.setMuted(next);
  };

  const selectControlMode = (mode: BackroomsControlMode) => {
    setManualControlMode(mode === detectedControlMode ? null : mode);
    if (mode === 'mobile') {
      document.exitPointerLock?.();
    }
  };

  void hudTick;
  const activeState = multiplayer?.state ?? soloMatchRef.current?.publicState;
  const localId = multiplayer?.currentPlayerId ?? soloMatchRef.current?.humanId ?? 'human';
  const me = activeState?.players.find((p) => p.id === localId);
  const alivePlayers = activeState?.players.filter((p) => p.alive && !p.isRemoved) ?? [];
  const totalActive = activeState?.players.filter((p) => !p.isRemoved).length ?? 0;

  const clientNow = typeof performance !== 'undefined' ? performance.now() : 0;
  const estServerNow = activeState
    ? multiplayer
      ? serverClockOffsetRef.current !== null
        ? clientNow + serverClockOffsetRef.current
        : activeState.serverNow
      : activeState.serverNow
    : 0;

  const displayY = liveLocalYRef.current ?? me?.y ?? null;
  const currentLayerDisplay =
    activeState && displayY !== null
      ? resolveSkyDropLayerAtOrBelow(displayY, activeState.layerCount) + 1
      : 1;

  const countdownSec =
    activeState?.phase === 'COUNTDOWN' && activeState.phaseEndsAt !== null
      ? Math.min(3, Math.max(1, Math.ceil((activeState.phaseEndsAt - estServerNow) / 1000)))
      : null;

  const roundElapsedSec =
    activeState?.phase === 'PLAYING' && activeState.roundStartedAt !== undefined
      ? Math.max(0, Math.floor((estServerNow - activeState.roundStartedAt) / 1000))
      : 0;

  const isChaosActive =
    activeState?.phase === 'PLAYING' &&
    activeState.chaosStartsAt != null &&
    estServerNow >= activeState.chaosStartsAt;

  const chaosInSec =
    activeState?.phase === 'PLAYING' &&
    activeState.chaosStartsAt != null &&
    estServerNow < activeState.chaosStartsAt
      ? Math.ceil((activeState.chaosStartsAt - estServerNow) / 1000)
      : null;

  // Katların kalan sağlam/çatlamış karo yüzdesi
  const layerHealthPercents: number[] = [];
  if (activeState) {
    for (let layer = 0; layer < activeState.layerCount; layer += 1) {
      let intact = 0;
      for (let i = 0; i < SKY_DROP_TILES_PER_LAYER; i += 1) {
        if ((activeState.tileStates[skyDropTileFlatIndex(layer, i)] ?? 2) !== 2) {
          intact += 1;
        }
      }
      layerHealthPercents.push(Math.round((intact / SKY_DROP_TILES_PER_LAYER) * 100));
    }
  }

  const spectatingPlayer =
    alivePlayers.find((p) => p.id === spectateTargetId) ?? alivePlayers[0] ?? null;

  const sortedStandings = [...(activeState?.players ?? [])].sort(
    (a, b) => b.totalScore - a.totalScore,
  );

  const radarTileKinds = useMemo(
    () => (activeState ? generateSkyDropTileKinds(activeState.seed, activeState.layerCount) : []),
    [activeState?.seed, activeState?.layerCount],
  );

  const roundResultProgressPct =
    activeState?.phase === 'ROUND_RESULT' && activeState.phaseEndsAt !== null
      ? Math.max(
          0,
          Math.min(
            100,
            ((activeState.phaseEndsAt - estServerNow) / SKY_DROP_ROUND_RESULT_MS) * 100,
          ),
        )
      : 0;

  // Solo modda kişisel rekor kaydı
  const gameOverSoloScore =
    !multiplayer && activeState?.phase === 'GAME_OVER' ? (me?.totalScore ?? 0) : null;
  useEffect(() => {
    if (gameOverSoloScore === null) {
      setIsNewRecord(false);
      return;
    }
    const prevBest = readSoloBestScore();
    if (gameOverSoloScore > prevBest) {
      writeSoloBestScore(gameOverSoloScore);
      setSoloBestScore(gameOverSoloScore);
      setIsNewRecord(true);
    } else {
      setIsNewRecord(false);
    }
  }, [gameOverSoloScore]);

  const handleSoloRestart = () => {
    setIsNewRecord(false);
    soloMatchRef.current = createSoloSkyDropMatch(soloConfigRef.current);
    setSoloMatchSeed((s) => s + 1);
  };

  return (
    <div
      className={`relative w-full touch-none overflow-hidden bg-[#070b1e] ${
        multiplayer && !isFullscreen
          ? 'h-[78dvh] min-h-[460px] rounded-2xl border border-cyan-300/20 sm:h-[82dvh]'
          : 'h-[100dvh] min-h-[100dvh] sm:min-h-[540px]'
      }`}
      onPointerDown={startPcDragLook}
      onPointerMove={movePcDragLook}
      onPointerUp={endPcDragLook}
      onPointerCancel={endPcDragLook}
      ref={hostRef}
    >
      {/* Sağ yarım ekran dokunmatik kamera bakışı */}
      {isMobileControls && (
        <div
          className="absolute inset-0 z-[15] touch-none"
          onPointerDown={startTouchLook}
          onPointerMove={moveTouchLook}
          onPointerUp={endTouchLook}
          onPointerCancel={endTouchLook}
          onLostPointerCapture={endTouchLook}
          aria-label="Kamerayı döndürmek için sürükle"
        />
      )}

      {/* Üst HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-7 sm:pt-6">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200/80">
            <span>
              GÖKYÜZÜ PARKURU · TUR {activeState?.roundNumber ?? 1}/{activeState?.totalRounds ?? 3}
            </span>
            {activeState?.phase === 'PLAYING' && (
              <span className="rounded-md bg-slate-950/65 px-1.5 py-0.5 text-white/90">
                {formatDuration(roundElapsedSec)}
              </span>
            )}
            {isChaosActive && (
              <span className="animate-pulse rounded-md border border-rose-400/60 bg-rose-500/25 px-1.5 py-0.5 text-rose-200">
                🔥 KAOS
              </span>
            )}
            {!isChaosActive && chaosInSec !== null && chaosInSec <= 15 && (
              <span className="rounded-md border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                ⚠ KAOS {chaosInSec}s
              </span>
            )}
          </div>
          <div className="max-w-[54vw] text-xs font-extrabold text-white drop-shadow sm:max-w-none sm:text-sm">
            {activeState?.statusMessage ?? 'Karolar bastığın anda düşer!'}
          </div>
          {activeState?.phase === 'PLAYING' && (
            <div className="flex items-center gap-1 pt-0.5 sm:hidden">
              {layerHealthPercents.map((pct, idx) => (
                <div
                  key={idx}
                  className="h-1.5 w-8 overflow-hidden rounded-full bg-white/15"
                  title={`${idx + 1}. Kat: %${pct}`}
                >
                  <div
                    className={`h-full transition-all ${LAYER_BAR_CLASSES[idx % LAYER_BAR_CLASSES.length]}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-start gap-1.5 sm:gap-2">
          <HudPill
            label="AYAKTA"
            value={`${alivePlayers.length}/${totalActive}`}
            accent="text-emerald-300"
          />
          <HudPill
            label="KAT"
            value={`${currentLayerDisplay}/${activeState?.layerCount ?? 3}`}
            accent="text-cyan-200"
          />
          <HudPill
            label="PUAN"
            value={`${me?.totalScore ?? 0}`}
            subValue={me && me.starsCollected > 0 ? `★${me.starsCollected}` : undefined}
            accent="text-amber-300"
          />
          <button
            type="button"
            onClick={toggleMute}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-2 text-sm font-black text-white backdrop-blur hover:bg-slate-900"
            aria-label={isMuted ? 'Sesi aç' : 'Sesi kapat'}
            title={isMuted ? 'Sesi aç' : 'Sesi kapat'}
          >
            <span aria-hidden="true">{isMuted ? '🔇' : '🔊'}</span>
          </button>
          {canFullscreen ? (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-2 text-[10px] font-black tracking-wider text-white backdrop-blur hover:bg-slate-900 sm:px-3"
              aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekrana geç'}
            >
              <span className="sm:hidden" aria-hidden="true">
                {isFullscreen ? '⤢' : '⛶'}
              </span>
              <span className="hidden sm:inline">{isFullscreen ? '⤢ ÇIK' : '⛶ TAM EKRAN'}</span>
            </button>
          ) : null}
          {!multiplayer && onExitSolo ? (
            <button
              type="button"
              onClick={onExitSolo}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 px-3 py-2 text-[10px] font-black tracking-wider text-slate-200 backdrop-blur hover:bg-slate-900"
              aria-label="Lobiye dön"
            >
              ← Lobi
            </button>
          ) : null}
        </div>
      </div>

      {/* Kısa süreli aksiyon çağrısı (callout) */}
      {callout && activeState?.phase === 'PLAYING' && (
        <div
          className={`pointer-events-none absolute left-1/2 top-24 z-20 -translate-x-1/2 rounded-full border px-4 py-1 text-xs font-black tracking-wider shadow-lg backdrop-blur sm:top-20 ${
            callout.tone === 'rose'
              ? 'border-rose-400/60 bg-rose-950/85 text-rose-100'
              : callout.tone === 'amber'
                ? 'border-amber-300/60 bg-amber-950/85 text-amber-100'
                : 'border-cyan-300/60 bg-cyan-950/85 text-cyan-100'
          }`}
        >
          {callout.text}
        </div>
      )}

      {/* Etkileşimli seyirci bildirimi */}
      {activeState?.phase === 'PLAYING' && me && !me.alive && (
        <div className="pointer-events-auto absolute left-1/2 top-24 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-rose-400/40 bg-rose-950/85 px-2.5 py-1 text-xs font-black tracking-wider text-rose-100 shadow-lg backdrop-blur sm:top-20">
          {alivePlayers.length > 1 && (
            <button
              type="button"
              onClick={() => cycleSpectator(-1)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-xs hover:bg-white/20"
              aria-label="Önceki oyuncuyu izle"
            >
              ◀
            </button>
          )}
          <span className="px-1">
            ELENDİN · İZLENEN: {spectatingPlayer ? spectatingPlayer.nickname : 'ARENA'}
          </span>
          {alivePlayers.length > 1 && (
            <button
              type="button"
              onClick={() => cycleSpectator(1)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/10 text-xs hover:bg-white/20"
              aria-label="Sonraki oyuncuyu izle"
            >
              ▶
            </button>
          )}
        </div>
      )}

      {/* PC Kontrolleri ipucu + 2D Mini Radar */}
      {!isMobileControls && (
        <>
          <div className="pointer-events-none absolute bottom-5 right-5 z-20 flex flex-col items-end gap-2 sm:bottom-6 sm:right-7">
            {activeState?.phase === 'PLAYING' && activeState && (
              <SkyDropMiniRadar
                state={activeState}
                tileKinds={radarTileKinds}
                currentLayer={currentLayerDisplay - 1}
                localId={localId}
              />
            )}
            <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 font-mono text-[10px] leading-5 text-white/75 backdrop-blur">
              <span className="text-cyan-200">W A S D</span> hareket ·{' '}
              <span className="text-cyan-200">BOŞLUK</span> zıpla
              <br />
              <span className="text-amber-200">SHIFT</span> atıl &amp; it ·{' '}
              <span className="text-white">SÜRÜKLE / FARE</span> bak
            </div>
          </div>
          {activeState?.phase === 'PLAYING' && !isPointerLocked && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-cyan-300/30 bg-slate-950/70 px-4 py-1.5 font-mono text-[10px] font-bold tracking-wider text-cyan-100 backdrop-blur">
              360° KİLİTLİ FARE İÇİN TIKLA veya SÜRÜKLE
            </div>
          )}
        </>
      )}

      {/* Sol alt panel (PC): Kat Karo Çubuğu + Atılma bekleme süresi barı */}
      {!isMobileControls && activeState?.phase === 'PLAYING' && me?.alive && (
        <div className="pointer-events-none absolute bottom-5 left-5 z-20 w-40 space-y-2 sm:bottom-6 sm:left-7">
          <div className="rounded-xl border border-white/15 bg-slate-950/65 p-2.5 backdrop-blur">
            <div className="mb-1.5 font-mono text-[9px] font-bold tracking-widest text-white/60">
              KAT KAROLARI
            </div>
            <div className="space-y-1">
              {layerHealthPercents.map((pct, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span className="w-4 font-mono text-[9px] font-bold text-white/70">
                    K{idx + 1}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full transition-all ${LAYER_BAR_CLASSES[idx % LAYER_BAR_CLASSES.length]}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-slate-950/65 p-2.5 backdrop-blur">
            <div className="mb-1 flex items-center justify-between text-[10px] font-black tracking-wider text-cyan-200">
              <span>ATILMA</span>
              <span>
                {dashCooldownRatio <= 0.02
                  ? 'HAZIR'
                  : `${(dashCooldownRatio * SKY_DROP_DASH_COOLDOWN).toFixed(1)}s`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full transition-all ${dashCooldownRatio <= 0.02 ? 'bg-cyan-400' : 'bg-amber-400/70'}`}
                style={{ width: `${Math.round((1 - dashCooldownRatio) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Mobil kontroller: sol joystick + sağ Zıpla & Atıl butonları */}
      {isMobileControls && activeState?.phase === 'PLAYING' && me?.alive && (
        <>
          <div
            className="absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-5 z-30 flex h-28 w-28 touch-none items-center justify-center rounded-full border border-cyan-200/30 bg-slate-950/50 shadow-lg shadow-black/40 backdrop-blur-sm"
            onPointerDown={(event) => {
              event.preventDefault();
              touchStickPointerRef.current = event.pointerId;
              event.currentTarget.setPointerCapture(event.pointerId);
              updateTouchStick(event);
            }}
            onPointerMove={updateTouchStick}
            onPointerUp={endTouchStick}
            onPointerCancel={endTouchStick}
            onLostPointerCapture={endTouchStick}
            onContextMenu={(event) => event.preventDefault()}
            aria-label="Hareket joysticki"
          >
            <div
              ref={touchThumbRef}
              className="pointer-events-none h-12 w-12 rounded-full border border-white/60 bg-cyan-300/60 shadow-md"
            />
          </div>

          <button
            type="button"
            onPointerDown={(event) => {
              event.preventDefault();
              touchDashQueuedRef.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerUp={() => {}}
            onPointerCancel={() => {}}
            onLostPointerCapture={() => {}}
            onContextMenu={(event) => event.preventDefault()}
            disabled={dashCooldownRatio > 0.05}
            className={`absolute bottom-[max(2rem,env(safe-area-inset-bottom))] right-24 z-30 flex h-14 w-14 touch-none select-none items-center justify-center rounded-full border text-[10px] font-black tracking-wider shadow-lg backdrop-blur ${
              dashCooldownRatio > 0.05
                ? 'border-white/10 bg-slate-900/65 text-slate-400'
                : 'border-amber-300/50 bg-amber-500/80 text-slate-950 active:scale-95'
            }`}
            aria-label="Atıl"
          >
            {dashCooldownRatio > 0.05
              ? `${Math.ceil(dashCooldownRatio * SKY_DROP_DASH_COOLDOWN)}s`
              : 'ATIL'}
          </button>

          <button
            type="button"
            onPointerDown={(event) => {
              event.preventDefault();
              touchJumpQueuedRef.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerUp={() => {}}
            onPointerCancel={() => {}}
            onLostPointerCapture={() => {}}
            onContextMenu={(event) => event.preventDefault()}
            className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-5 z-30 flex h-16 w-16 touch-none select-none items-center justify-center rounded-full border-2 border-cyan-200/70 bg-cyan-500/85 text-xs font-black tracking-wider text-slate-950 shadow-xl active:scale-95"
            aria-label="Zıpla"
          >
            ZIPLA
          </button>
        </>
      )}

      {/* Geri sayım */}
      {countdownSec !== null && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/35 backdrop-blur-[2px]">
          <div className="rounded-3xl border border-cyan-300/40 bg-slate-950/75 px-8 py-5 text-center shadow-2xl">
            <div className="text-xs font-extrabold uppercase tracking-[0.28em] text-cyan-300">
              {activeState?.roundNumber}. Tur Başlıyor
            </div>
            <div className="mt-1 text-6xl font-black text-white">{countdownSec}</div>
          </div>
        </div>
      )}

      {/* Tur Sonucu */}
      {activeState?.phase === 'ROUND_RESULT' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-cyan-300/30 bg-slate-900/95 p-6 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">
              {activeState.roundNumber}. Tur Bitti
            </div>
            <h2 className="mt-1 text-2xl font-black text-white">{activeState.statusMessage}</h2>

            {!multiplayer && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-xs font-extrabold text-cyan-200">
                {isNewRecord
                  ? `🎉 YENİ KİŞİSEL REKOR! ${soloBestScore} puan`
                  : `🏆 Kişisel Rekor: ${soloBestScore} puan`}
              </div>
            )}

            <div className="mt-4 space-y-2 text-left">
              {sortedStandings.map((p, idx) => {
                const isRoundWinner = activeState.lastRoundWinnerIds.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-sm ${
                      isRoundWinner
                        ? 'border-cyan-400/50 bg-cyan-400/15'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <span className="font-bold text-white">
                      {idx + 1}. {p.nickname}
                      {isRoundWinner ? ' 👑' : ''}
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-300">
                      +{p.roundScore} · ★{p.starsCollected} ·{' '}
                      <span className="text-white">{p.totalScore}p</span>
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${roundResultProgressPct}%` }}
              />
            </div>

            {(!multiplayer || multiplayer.isHost) && (
              <button
                type="button"
                onClick={() => {
                  if (multiplayer) {
                    void multiplayer.onAction({ type: 'NEXT_ROUND' });
                  } else if (soloMatchRef.current) {
                    soloMatchRef.current = advanceSoloToNextRound(soloMatchRef.current);
                  }
                }}
                className="mt-4 min-h-11 w-full rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300"
              >
                Sonraki Tura Geç
              </button>
            )}
          </div>
        </div>
      )}

      {/* Oyun Sonu */}
      {activeState?.phase === 'GAME_OVER' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-amber-300/35 bg-slate-900/95 p-6 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300">
              PARKUR TAMAMLANDI
            </div>
            <h2 className="mt-1 text-2xl font-black text-white">{activeState.statusMessage}</h2>

            {!multiplayer && (
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-xs font-extrabold text-cyan-200">
                {isNewRecord
                  ? `🎉 YENİ KİŞİSEL REKOR! ${soloBestScore} puan`
                  : `🏆 Kişisel Rekor: ${soloBestScore} puan`}
              </div>
            )}

            <div className="mt-4 space-y-2 text-left">
              {sortedStandings.map((p, idx) => {
                const medal =
                  idx === 0 ? '🥇 ' : idx === 1 ? '🥈 ' : idx === 2 ? '🥉 ' : `${idx + 1}. `;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                      idx === 0
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-100'
                        : 'border-white/10 bg-white/5 text-white'
                    }`}
                  >
                    <span className="font-bold">
                      {medal}
                      {p.nickname}
                    </span>
                    <span className="font-mono font-bold text-amber-300">
                      {p.totalScore} p · ★ {p.starsCollected}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex flex-col gap-2">
              {multiplayer ? (
                multiplayer.isHost ? (
                  <button
                    type="button"
                    onClick={() => void multiplayer.onReturnToLobby()}
                    className="min-h-11 w-full rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-amber-300"
                  >
                    Lobiye Dön
                  </button>
                ) : (
                  <p className="text-xs text-slate-300">
                    Oda kurucusunun lobiye dönmesi bekleniyor…
                  </p>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleSoloRestart}
                    className="min-h-11 w-full rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300"
                  >
                    Tekrar Oyna
                  </button>
                  {onExitSolo && (
                    <button
                      type="button"
                      onClick={onExitSolo}
                      className="min-h-11 w-full rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/10"
                    >
                      Lobiye Dön
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Kontrol modu seçici (üst orta ince düğme) */}
      {activeState?.phase === 'PLAYING' && (
        <div className="absolute left-1/2 top-3 z-20 hidden -translate-x-1/2 sm:block">
          <div className="inline-flex rounded-full border border-white/15 bg-slate-950/60 p-0.5 text-[10px] font-bold backdrop-blur">
            <button
              type="button"
              onClick={() => selectControlMode('pc')}
              className={`rounded-full px-2.5 py-1 transition ${
                controlMode === 'pc'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              PC
            </button>
            <button
              type="button"
              onClick={() => selectControlMode('mobile')}
              className={`rounded-full px-2.5 py-1 transition ${
                controlMode === 'mobile'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Mobil
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function HudPill({
  label,
  value,
  subValue,
  accent,
}: {
  label: string;
  value: string;
  subValue?: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-center backdrop-blur sm:px-3">
      <div className="font-mono text-[9px] font-bold tracking-widest text-white/55">{label}</div>
      <div className={`text-xs font-black sm:text-sm ${accent}`}>
        {value}
        {subValue ? (
          <span className="ml-1 text-[10px] font-bold text-amber-200">{subValue}</span>
        ) : null}
      </div>
    </div>
  );
}

function SkyDropMiniRadar({
  state,
  tileKinds,
  currentLayer,
  localId,
}: {
  state: SkyDropPublicState;
  tileKinds: readonly SkyDropTileKind[];
  currentLayer: number;
  localId: string;
}) {
  const safeLayer = Math.max(0, Math.min(state.layerCount - 1, currentLayer));
  return (
    <div
      className="hidden rounded-2xl border border-cyan-300/25 bg-slate-950/70 p-1.5 shadow-lg backdrop-blur sm:block"
      aria-hidden="true"
    >
      <svg viewBox="-12 -12 24 24" className="h-24 w-24">
        <circle
          cx="0"
          cy="0"
          r="11.2"
          fill="rgba(15,23,42,0.75)"
          stroke="rgba(56,189,248,0.28)"
          strokeWidth="0.35"
        />
        {SKY_DROP_HEX_GRID.map((cell) => {
          const flat = skyDropTileFlatIndex(safeLayer, cell.index);
          const status = state.tileStates[flat] ?? 2;
          if (status === 2) return null;
          const kind = tileKinds[flat] ?? 'normal';
          const fill =
            status === 1
              ? '#f97316'
              : kind === 'bounce'
                ? '#10b981'
                : kind === 'ice'
                  ? '#7dd3fc'
                  : kind === 'gold'
                    ? '#facc15'
                    : kind === 'bomb'
                      ? '#e11d48'
                      : '#22d3ee';
          return (
            <circle
              key={cell.index}
              cx={cell.x}
              cy={cell.z}
              r={0.82}
              fill={fill}
              fillOpacity={status === 1 ? 0.95 : 0.72}
            />
          );
        })}
        {state.stars
          .filter((s) => s.layer === safeLayer)
          .map((s) => (
            <circle
              key={s.id}
              cx={s.x}
              cy={s.z}
              r={0.55}
              fill="#fef08a"
              stroke="#0f172a"
              strokeWidth="0.2"
            />
          ))}
        {state.players
          .filter((p) => p.alive && !p.isRemoved)
          .map((p) => (
            <circle
              key={p.id}
              cx={p.x}
              cy={p.z}
              r={p.id === localId ? 0.8 : 0.6}
              fill={p.id === localId ? '#ffffff' : '#fb7185'}
              stroke="#0f172a"
              strokeWidth="0.25"
            />
          ))}
      </svg>
    </div>
  );
}
