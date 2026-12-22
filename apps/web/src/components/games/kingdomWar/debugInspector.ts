import type PhaserType from 'phaser';
import type { DebugInspectedObject, DebugSceneSnapshot } from './debugTypes';

interface InspectableTextureObj {
  type?: string;
  visible?: boolean;
  x?: number;
  y?: number;
  depth?: number;
  scaleX?: number;
  scaleY?: number;
  displayWidth?: number;
  displayHeight?: number;
  texture?: PhaserType.Textures.Texture;
  frame?: PhaserType.Textures.Frame;
  anims?: PhaserType.Animations.AnimationState;
  getBounds?: () => PhaserType.Geom.Rectangle;
  getData?: (key: string) => unknown;
  list?: PhaserType.GameObjects.GameObject[];
}

function inspectSingleObject(
  obj: InspectableTextureObj,
  parentX = 0,
  parentY = 0,
  parentDepth = 0,
  parentTag = '',
): DebugInspectedObject | null {
  if (!obj.texture || !obj.frame) return null;
  const tagRaw = obj.getData?.('debugTag');
  const tag =
    typeof tagRaw === 'string' && tagRaw
      ? parentTag
        ? `${parentTag}/${tagRaw}`
        : tagRaw
      : parentTag || obj.type || 'object';

  const source = obj.texture.source?.[0];
  const atlasSize = source ? `${source.width}x${source.height}` : '?';
  const animKey = obj.anims?.currentAnim?.key ?? null;
  const animPlaying = Boolean(obj.anims?.isPlaying);
  const animFrameRaw = obj.anims?.currentFrame?.textureFrame;
  const animFrame =
    animFrameRaw !== undefined && animFrameRaw !== null ? String(animFrameRaw) : null;

  return {
    tag,
    type: obj.type ?? 'Unknown',
    atlasKey: obj.texture.key,
    frameName: String(obj.frame.name),
    frameCut: `${obj.frame.cutX},${obj.frame.cutY} ${obj.frame.cutWidth}x${obj.frame.cutHeight}`,
    animKey,
    animPlaying,
    animFrame,
    x: Math.round((obj.x ?? 0) + parentX),
    y: Math.round((obj.y ?? 0) + parentY),
    depth: Math.round(obj.depth || parentDepth),
    scale: `${(obj.scaleX ?? 1).toFixed(2)}x${(obj.scaleY ?? 1).toFixed(2)}`,
    displaySize: `${Math.round(obj.displayWidth ?? 0)}x${Math.round(obj.displayHeight ?? 0)}`,
    atlasSize,
    atlasFrameTotal: obj.texture.frameTotal ?? 0,
  };
}

export function buildDebugSceneSnapshot(options: {
  scene: PhaserType.Scene;
  factionKey: string;
  atlasUrl: string;
  worldUrl: string;
  tapWorld: { x: number; y: number } | null;
}): DebugSceneSnapshot {
  const { scene, factionKey, atlasUrl, worldUrl, tapWorld } = options;
  const cam = scene.cameras.main;
  const canvas = scene.game.canvas;
  const rendererType = scene.game.renderer?.type;
  const renderer =
    rendererType === 2 ? 'WebGL' : rendererType === 1 ? 'Canvas' : String(rendererType ?? '?');

  const hitObjects: DebugInspectedObject[] = [];

  if (tapWorld) {
    const candidates: Array<{ score: number; depth: number; info: DebugInspectedObject }> = [];
    const checkObj = (
      raw: InspectableTextureObj,
      parentX = 0,
      parentY = 0,
      parentDepth = 0,
      parentTag = '',
    ) => {
      if (raw.visible === false) return;

      if (raw.type === 'Container' && Array.isArray(raw.list)) {
        const cTag = String(raw.getData?.('debugTag') ?? 'container');
        const cx = (raw.x ?? 0) + parentX;
        const cy = (raw.y ?? 0) + parentY;
        const cd = raw.depth ?? parentDepth;
        for (const child of raw.list) {
          checkObj(child as unknown as InspectableTextureObj, cx, cy, cd, cTag);
        }
        return;
      }

      if (!raw.texture || !raw.frame) return;
      const tag = String(raw.getData?.('debugTag') ?? '');
      // Düz arka plan karolarını (tile_*) yalnızca başka nesne yoksa göster
      const isGroundTile = tag.startsWith('tile:') || tag === 'water_bg';

      let contains = false;
      let dist = Infinity;
      if (typeof raw.getBounds === 'function') {
        try {
          const b = raw.getBounds();
          if (b.width > 0 && b.height > 0) {
            contains =
              tapWorld.x >= b.left &&
              tapWorld.x <= b.right &&
              tapWorld.y >= b.top &&
              tapWorld.y <= b.bottom;
            dist = Math.hypot(tapWorld.x - b.centerX, tapWorld.y - b.centerY);
          }
        } catch {
          // getBounds desteklemeyen objeler için x/y mesafesi kullan
        }
      }
      if (!contains) {
        const ox = (raw.x ?? 0) + parentX;
        const oy = (raw.y ?? 0) + parentY;
        dist = Math.min(dist, Math.hypot(tapWorld.x - ox, tapWorld.y - oy));
      }

      if (contains || (!isGroundTile && dist <= 72)) {
        const info = inspectSingleObject(raw, parentX, parentY, parentDepth, parentTag);
        if (info) {
          const priorityPenalty = isGroundTile ? 100_000 : contains ? 0 : 1_000;
          candidates.push({
            score: priorityPenalty + dist,
            depth: info.depth,
            info,
          });
        }
      }
    };

    for (const child of scene.children.list) {
      checkObj(child as unknown as InspectableTextureObj);
    }

    candidates.sort((a, b) => {
      const aBucket = Math.floor(a.score / 1_000);
      const bBucket = Math.floor(b.score / 1_000);
      if (aBucket !== bBucket) return aBucket - bBucket;
      if (b.depth !== a.depth) return b.depth - a.depth;
      return a.score - b.score;
    });

    for (const entry of candidates.slice(0, 6)) {
      hitObjects.push(entry.info);
    }
  }

  return {
    sceneKey: scene.scene.key,
    renderer,
    dpr: typeof window !== 'undefined' ? Number((window.devicePixelRatio || 1).toFixed(2)) : 1,
    windowSize:
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '0x0',
    scaleSize: `${Math.round(scene.scale.width)}x${Math.round(scene.scale.height)}`,
    canvasSize: canvas ? `${canvas.width}x${canvas.height}` : '0x0',
    cameraViewport: `${Math.round(cam.x)},${Math.round(cam.y)} ${Math.round(cam.width)}x${Math.round(cam.height)}`,
    cameraScroll: `${Math.round(cam.scrollX)},${Math.round(cam.scrollY)}`,
    cameraZoom: Number(cam.zoom.toFixed(3)),
    factionKey,
    atlasUrl,
    worldUrl,
    tapWorld: tapWorld ? { x: Math.round(tapWorld.x), y: Math.round(tapWorld.y) } : null,
    hitObjects,
  };
}
