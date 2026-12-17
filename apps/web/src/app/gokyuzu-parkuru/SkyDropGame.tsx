'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  SKY_DROP_DASH_COOLDOWN,
  createLocalPhysicsBody,
  stepLocalPlayerPhysics,
  type LocalPhysicsBody,
} from './skyDropPhysics';
import {
  SKY_DROP_LAYER_SPACING,
  skyDropLayerY,
  type GameStreamPayload,
  type SkyDropPublicState,
  type SkyDropStreamBroadcast,
} from '@parti/shared';
import {
  detectBrowserBackroomsControlMode,
  type BackroomsControlMode,
} from '../backrooms/backroomsControls';
import { skyDropAudio } from './skyDropAudio';
import {
  advanceSoloToNextRound,
  createSoloSkyDropMatch,
  stepSoloSkyDropMatch,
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

export default function SkyDropGame({ multiplayer }: { multiplayer?: SkyDropMultiplayerProps }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [soloMatchSeed, setSoloMatchSeed] = useState(1);
  const [detectedControlMode, setDetectedControlMode] = useState<BackroomsControlMode>('pc');
  const [manualControlMode, setManualControlMode] = useState<BackroomsControlMode | null>(null);
  const controlMode: BackroomsControlMode = manualControlMode ?? detectedControlMode;
  const isMobileControls = controlMode === 'mobile';

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
  const [dashCooldownRatio, setDashCooldownRatio] = useState(0);
  const [hudTick, setHudTick] = useState(0);

  const multiplayerRef = useRef(multiplayer);
  multiplayerRef.current = multiplayer;
  const isMobileControlsRef = useRef(false);
  isMobileControlsRef.current = isMobileControls;

  // Solo match state stored in ref for smooth 60fps loop + mirrored snapshot for HUD
  const soloMatchRef = useRef<SoloSkyDropMatch | null>(
    multiplayer ? null : createSoloSkyDropMatch(3, 700, 3),
  );

  // Remote interpolated positions received via game:stream
  const remotePosesRef = useRef<Map<string, RemotePoseCache>>(new Map());
  // Local optimistic predicted cracks
  const localCrackedTilesRef = useRef<Map<number, number>>(new Map());

  // Touch & PC input refs
  const touchStickRef = useRef({ x: 0, y: 0 });
  const touchThumbRef = useRef<HTMLDivElement>(null);
  const touchStickPointerRef = useRef<number | null>(null);
  const touchLookPointerRef = useRef<number | null>(null);
  const touchLookPosRef = useRef({ x: 0, y: 0 });
  const touchLookDeltaRef = useRef({ x: 0, y: 0 });
  const touchJumpQueuedRef = useRef(false);
  const touchDashQueuedRef = useRef(false);
  const cameraYawRef = useRef(0);
  const cameraPitchRef = useRef(0.46);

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
      if (payload.playerId === multiplayer.currentPlayerId) return;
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
    });
    return unsub;
  }, [multiplayer?.onSubscribeStream, multiplayer?.currentPlayerId]);

  const layerCount = multiplayer?.state.layerCount ?? soloMatchRef.current?.layerCount ?? 3;

  // Ana Three.js sahnesi ve oyun döngüsü
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    if (!multiplayerRef.current && soloMatchRef.current === null) {
      soloMatchRef.current = createSoloSkyDropMatch(3, 700, 3);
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
    let lastCountdownBeat = -1;
    let lastStreamSentAt = 0;
    let lastHudSyncAt = 0;
    let prevAlive = true;
    let prevStarsCollected = 0;

    let rafId = 0;
    let prevFrameTime = performance.now();
    const startTime = prevFrameTime;
    const camLookTarget = new THREE.Vector3();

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

      if (mp) {
        renderState = mp.state;
        localId = mp.currentPlayerId;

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
          localCrackedTilesRef.current.clear();
          remotePosesRef.current.clear();
        }

        const me = renderState.players.find((p) => p.id === localId);
        if (me && me.starsCollected > prevStarsCollected) {
          prevStarsCollected = me.starsCollected;
          skyDropAudio.star();
          world.spawnBurst(me.x, me.y + 0.8, me.z, '#fde047', 12);
        }

        if (renderState.phase === 'COUNTDOWN' && renderState.phaseEndsAt !== null) {
          const secLeft = Math.ceil((renderState.phaseEndsAt - renderState.serverNow) / 1000);
          if (secLeft !== lastCountdownBeat && secLeft >= 1 && secLeft <= 3) {
            lastCountdownBeat = secLeft;
            skyDropAudio.countdownTick(false);
          }
        } else if (renderState.phase === 'PLAYING' && lastCountdownBeat !== 0) {
          lastCountdownBeat = 0;
          skyDropAudio.countdownTick(true);
        }

        if (me && me.alive && renderState.phase === 'PLAYING' && localBody) {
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
          );
          localBody = stepRes.body;

          if (stepRes.jumped) {
            skyDropAudio.jump();
            world.spawnBurst(localBody.x, localBody.y + 0.1, localBody.z, '#bae6fd', 5);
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

          if (nowMs - lastStreamSentAt >= 55) {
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
          skyDropAudio.fall();
        }
      } else {
        const solo = soloMatchRef.current!;
        if (solo.publicState.roundNumber !== activeRoundNum) {
          activeRoundNum = solo.publicState.roundNumber;
          cameraYawRef.current = solo.humanBody.yaw;
        }
        const prevPhase = solo.publicState.phase;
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

        if (prevPhase === 'COUNTDOWN' && renderState.phase === 'PLAYING') {
          skyDropAudio.countdownTick(true);
        }
        if (step.humanEvents.jumped) {
          skyDropAudio.jump();
          world.spawnBurst(localBody.x, localBody.y + 0.1, localBody.z, '#bae6fd', 5);
        }
        if (step.humanEvents.dashed) {
          skyDropAudio.dash();
          world.spawnBurst(localBody.x, localBody.y + 0.6, localBody.z, '#38bdf8', 10);
        }
        if (step.humanEvents.cracked) skyDropAudio.crack();
        if (step.humanEvents.collectedStar) {
          skyDropAudio.star();
          world.spawnBurst(localBody.x, localBody.y + 0.8, localBody.z, '#fde047', 12);
        }
        if (step.humanEvents.fell) skyDropAudio.fall();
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

      world.updateTiles(displayTiles, renderState.layerCount, elapsedSec);
      world.updateStars(renderState.stars, elapsedSec);

      const activePlayerIds = new Set(renderState.players.map((p) => p.id));
      world.removeStaleRunners(activePlayerIds);

      let camFocus: { x: number; y: number; z: number } | null = null;
      const aliveFallback = renderState.players.find((p) => p.alive && !p.isRemoved);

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
        camFocus = aliveFallback
          ? { x: aliveFallback.x, y: aliveFallback.y, z: aliveFallback.z }
          : { x: 0, y: skyDropLayerY(0, renderState.layerCount), z: 0 };
      }

      // Üçüncü şahıs takip kamerası
      const camDist = 6.2;
      const horizDist = Math.cos(cameraPitchRef.current) * camDist;
      const camHeight = Math.sin(cameraPitchRef.current) * camDist + 1.25;
      const desiredCamX = camFocus.x + Math.sin(cameraYawRef.current) * horizDist;
      const desiredCamZ = camFocus.z + Math.cos(cameraYawRef.current) * horizDist;
      const desiredCamY = camFocus.y + camHeight;

      camera.position.lerp(
        new THREE.Vector3(desiredCamX, desiredCamY, desiredCamZ),
        Math.min(1, dt * 12),
      );
      camLookTarget.set(camFocus.x, camFocus.y + 1.05, camFocus.z);
      camera.lookAt(camLookTarget);

      world.updateEffects(dt, elapsedSec);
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

  let currentLayerDisplay = 1;
  if (me && activeState) {
    let bestLayer = 0;
    let bestDiff = Infinity;
    for (let l = 0; l < activeState.layerCount; l += 1) {
      const diff = Math.abs(me.y - (activeState.layerCount - 1 - l) * SKY_DROP_LAYER_SPACING);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestLayer = l;
      }
    }
    currentLayerDisplay = bestLayer + 1;
  }

  const countdownSec =
    activeState?.phase === 'COUNTDOWN' && activeState.phaseEndsAt !== null
      ? Math.max(1, Math.ceil((activeState.phaseEndsAt - activeState.serverNow) / 1000))
      : null;

  const sortedStandings = [...(activeState?.players ?? [])].sort(
    (a, b) => b.totalScore - a.totalScore,
  );

  const handleSoloRestart = () => {
    soloMatchRef.current = createSoloSkyDropMatch(3, 700, 3);
    setSoloMatchSeed((s) => s + 1);
  };

  return (
    <div
      className={`relative w-full touch-none overflow-hidden bg-[#070b1e] ${
        multiplayer && !isFullscreen
          ? 'h-[78dvh] min-h-[460px] rounded-2xl border border-cyan-300/20 sm:h-[82dvh]'
          : 'h-[100dvh] min-h-[100dvh] sm:min-h-[540px]'
      }`}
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
          <div className="font-mono text-[10px] font-bold uppercase tracking-[.28em] text-cyan-200/75">
            GÖKYÜZÜ PARKURU · TUR {activeState?.roundNumber ?? 1}/{activeState?.totalRounds ?? 3}
          </div>
          <div className="max-w-[56vw] text-xs font-extrabold text-white drop-shadow sm:max-w-none sm:text-sm">
            {activeState?.statusMessage ?? 'Karolar bastığın anda düşer!'}
          </div>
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
          <HudPill label="PUAN" value={`${me?.totalScore ?? 0}`} accent="text-amber-300" />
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
        </div>
      </div>

      {/* Seyirci bildirimi */}
      {activeState?.phase === 'PLAYING' && me && !me.alive && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full border border-rose-400/40 bg-rose-950/80 px-4 py-1.5 text-xs font-black tracking-wider text-rose-100 backdrop-blur">
          ELENDİN · İZLEYİCİ MODU
        </div>
      )}

      {/* PC Kontrolleri ipucu & Mod seçici */}
      {!isMobileControls && (
        <>
          <div className="pointer-events-none absolute bottom-5 right-5 z-20 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 font-mono text-[10px] leading-5 text-white/75 backdrop-blur sm:bottom-6 sm:right-7">
            <span className="text-cyan-200">W A S D</span> hareket ·{' '}
            <span className="text-cyan-200">BOŞLUK</span> zıpla
            <br />
            <span className="text-amber-200">SHIFT</span> atıl ·{' '}
            <span className="text-white">FARE / Q-E</span> bak
          </div>
          {activeState?.phase === 'PLAYING' && !isPointerLocked && (
            <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-full border border-cyan-300/30 bg-slate-950/70 px-4 py-1.5 font-mono text-[10px] font-bold tracking-wider text-cyan-100 backdrop-blur">
              FARE BAKIŞI İÇİN ARENAYA TIKLA (veya Q/E)
            </div>
          )}
        </>
      )}

      {/* Atılma bekleme süresi barı (PC) */}
      {!isMobileControls && activeState?.phase === 'PLAYING' && me?.alive && (
        <div className="pointer-events-none absolute bottom-5 left-5 z-20 w-36 rounded-xl border border-white/15 bg-slate-950/65 p-2.5 backdrop-blur sm:bottom-6 sm:left-7">
          <div className="mb-1 flex items-center justify-between text-[10px] font-black tracking-wider text-cyan-200">
            <span>ATILMA</span>
            <span>
              {dashCooldownRatio <= 0.02 ? 'HAZIR' : `${Math.ceil(dashCooldownRatio * 3)}s`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className={`h-full transition-all ${dashCooldownRatio <= 0.02 ? 'bg-cyan-400' : 'bg-amber-400/70'}`}
              style={{ width: `${Math.round((1 - dashCooldownRatio) * 100)}%` }}
            />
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
            {dashCooldownRatio > 0.05 ? `${Math.ceil(dashCooldownRatio * 3)}s` : 'ATIL'}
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

            <div className="mt-4 space-y-2 text-left">
              {sortedStandings.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
                >
                  <span className="font-bold text-white">
                    {idx + 1}. {p.nickname}
                  </span>
                  <span className="font-mono font-bold text-amber-300">{p.totalScore} puan</span>
                </div>
              ))}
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
                className="mt-5 w-full rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300"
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

            <div className="mt-4 space-y-2 text-left">
              {sortedStandings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                    idx === 0
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-100'
                      : 'border-white/10 bg-white/5 text-white'
                  }`}
                >
                  <span className="font-bold">
                    {idx === 0 ? '🏆 ' : `${idx + 1}. `}
                    {p.nickname}
                  </span>
                  <span className="font-mono font-bold text-amber-300">
                    {p.totalScore} p · ★ {p.starsCollected}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-col gap-2">
              {multiplayer ? (
                multiplayer.isHost ? (
                  <button
                    type="button"
                    onClick={() => void multiplayer.onReturnToLobby()}
                    className="w-full rounded-xl bg-amber-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-amber-300"
                  >
                    Lobiye Dön
                  </button>
                ) : (
                  <p className="text-xs text-slate-300">
                    Oda kurucusunun lobiye dönmesi bekleniyor…
                  </p>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleSoloRestart}
                  className="w-full rounded-xl bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950 transition hover:bg-cyan-300"
                >
                  Tekrar Oyna
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Kontrol modu seçici (alt orta ince düğme) */}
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

function HudPill({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-center backdrop-blur sm:px-3">
      <div className="font-mono text-[9px] font-bold tracking-widest text-white/55">{label}</div>
      <div className={`text-xs font-black sm:text-sm ${accent}`}>{value}</div>
    </div>
  );
}
