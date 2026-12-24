'use client';

import type {
  PirateIslandsPrivateState,
  PirateIslandsPublicState,
  PiratePlotBuildingId,
} from '@parti/shared';
import type PhaserType from 'phaser';
import { useEffect, useRef } from 'react';
import { createPirateIslandsSceneClass, type PirateSceneHandle } from './PirateIslandsPhaserScene';

interface PirateIslandsCanvasProps {
  publicState: PirateIslandsPublicState;
  privateState: PirateIslandsPrivateState | null;
  currentPlayerId: string;
  mortarAimActive: boolean;
  focusShipId?: string | null;
  onTapGovernor: () => void;
  onTapPlot: (plotIndex: number, buildingId: PiratePlotBuildingId | null) => void;
  onTapExpeditionBoat: () => void;
  onTapEventObject: () => void;
  onSeaTap: (worldX: number, worldY: number) => void;
}

export function PirateIslandsCanvas({
  publicState,
  privateState,
  currentPlayerId,
  mortarAimActive,
  focusShipId = null,
  onTapGovernor,
  onTapPlot,
  onTapExpeditionBoat,
  onTapEventObject,
  onSeaTap,
}: PirateIslandsCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<PirateSceneHandle | null>(null);
  const latestRef = useRef({
    publicState,
    privateState,
    focusShipId,
    mortarAimActive,
    onTapGovernor,
    onTapPlot,
    onTapExpeditionBoat,
    onTapEventObject,
    onSeaTap,
  });
  latestRef.current = {
    publicState,
    privateState,
    focusShipId,
    mortarAimActive,
    onTapGovernor,
    onTapPlot,
    onTapExpeditionBoat,
    onTapEventObject,
    onSeaTap,
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let destroyed = false;
    let game: PhaserType.Game | null = null;
    let observer: ResizeObserver | null = null;

    void import('phaser').then((mod) => {
      if (destroyed || !host) return;
      const Phaser = mod.default;
      const rect = host.getBoundingClientRect();
      const SceneClass = createPirateIslandsSceneClass(
        Phaser,
        {
          getInitialPublic: () => latestRef.current.publicState,
          getInitialPrivate: () => latestRef.current.privateState,
          currentPlayerId,
          onTapGovernor: () => latestRef.current.onTapGovernor(),
          onTapPlot: (idx, bId) => latestRef.current.onTapPlot(idx, bId),
          onTapExpeditionBoat: () => latestRef.current.onTapExpeditionBoat(),
          onTapEventObject: () => latestRef.current.onTapEventObject(),
          onSeaTap: (x, y) => latestRef.current.onSeaTap(x, y),
        },
        (handle) => {
          handleRef.current = handle;
          handle.syncState(
            latestRef.current.publicState,
            latestRef.current.privateState,
            latestRef.current.focusShipId,
            latestRef.current.mortarAimActive,
          );
        },
      );

      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        width: Math.max(320, Math.round(rect.width)),
        height: Math.max(200, Math.round(rect.height)),
        backgroundColor: '#0B4A6B',
        pixelArt: true,
        antialias: false,
        audio: { noAudio: true },
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        scene: [SceneClass],
      });

      observer = new ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        if (!box) return;
        handleRef.current?.resize(Math.round(box.width), Math.round(box.height));
      });
      observer.observe(host);
    });

    return () => {
      destroyed = true;
      observer?.disconnect();
      handleRef.current = null;
      game?.destroy(true);
    };
  }, [currentPlayerId]);

  useEffect(() => {
    handleRef.current?.syncState(publicState, privateState, focusShipId, mortarAimActive);
  }, [publicState, privateState, focusShipId, mortarAimActive]);

  return (
    <div
      ref={hostRef}
      onContextMenu={(e) => e.preventDefault()}
      className={`h-full w-full touch-none select-none overflow-hidden ${
        mortarAimActive ? 'cursor-crosshair' : 'cursor-pointer'
      }`}
    />
  );
}
