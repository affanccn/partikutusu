import {
  KINGDOM_WAR_ARENA_FORESTS,
  KINGDOM_WAR_ARENA_HEIGHT,
  KINGDOM_WAR_ARENA_HILLS,
  KINGDOM_WAR_ARENA_LAKES,
  KINGDOM_WAR_ARENA_WIDTH,
  KINGDOM_WAR_FACTION_COLORS,
  KINGDOM_WAR_TILE_SIZE,
  computeFormationGroupPositions,
  facingDirToRad,
  isPointInArenaZone,
  type KingdomWarArenaUnit,
  type KingdomWarArenaZone,
  type KingdomWarArenaZoneSlot,
  type KingdomWarBattleDeathEvent,
  type KingdomWarBattleHealEvent,
  type KingdomWarBattleProjectilePublic,
  type KingdomWarBattleUnitActivity,
  type KingdomWarBattleUnitPublic,
  type KingdomWarFactionColor,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type KingdomWarUnitType,
} from '@parti/shared';
import type PhaserType from 'phaser';
import { getFactionAtlasUrls, getWorldAtlasUrls } from './atlasSpec';
import { attachCanvasCameraGestures } from './cameraGestures';
import { computeCoverMinZoom } from './cameraViewport';
import { buildDebugSceneSnapshot } from './debugInspector';
import type { DebugSceneSnapshot } from './debugTypes';

export interface KingdomWarArenaSceneCallbacks {
  factionColor: KingdomWarFactionColor;
  currentPlayerId: string;
  debugMode?: boolean;
  getInitialPublicState: () => KingdomWarPublicState | null;
  getInitialPrivateState: () => KingdomWarPrivateState | null;
  onPlaceGroup: (unitType: KingdomWarUnitType, x: number, y: number, groupId?: string) => void;
  onOutOfZoneTap: () => void;
  onSelectBattleTarget?: (playerId: string) => void;
  onMoveBattleGroup?: (x: number, y: number) => void;
  onDebugInspect?: (snapshot: DebugSceneSnapshot) => void;
  onReady: () => void;
}

export interface KingdomWarArenaSceneHandle {
  syncState: (pub: KingdomWarPublicState, priv: KingdomWarPrivateState | null) => void;
  setSelectedUnitType: (unitType: KingdomWarUnitType | null) => void;
  setSelectedGroupId: (groupId: string | null) => void;
  setDebugInspectOnly: (enabled: boolean) => void;
  resizeViewport: (width: number, height: number) => void;
  centerOnMyZone: () => void;
  adjustZoom: (delta: number) => void;
}

interface ArenaUnitVisual {
  id: string;
  ownerId: string;
  factionColor: KingdomWarFactionColor;
  factionKey: string;
  unitType: KingdomWarUnitType;
  groupId: string;
  isElite: boolean;
  sprite: PhaserType.GameObjects.Sprite;
  shadow: PhaserType.GameObjects.Image;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  hp: number;
  maxHp: number;
  battleState: KingdomWarBattleUnitActivity;
  lastAttackSeq: number;
  attackAnimUntilMs: number;
  currentAnimKey: string;
}

interface FlyingArrowVisual {
  sprite: PhaserType.GameObjects.Image;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  arcHeight: number;
  elapsedMs: number;
  durationMs: number;
}

interface ZoneLabelEntry {
  playerId: string;
  container: PhaserType.GameObjects.Container;
  textObj: PhaserType.GameObjects.Text;
}

interface CullableEntry {
  x: number;
  y: number;
  objects: Array<
    PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite | PhaserType.GameObjects.TileSprite
  >;
}

const ARENA_COL_MIN = 2;
const ARENA_COL_MAX = 51;
const ARENA_ROW_MIN = 2;
const ARENA_ROW_MAX = 35;

// Merkez toprak savaş meydanı (3 kat büyütülmüş 54x38 arenada geniş orta meydan)
const DIRT_COL_MIN = 18;
const DIRT_COL_MAX = 35;
const DIRT_ROW_MIN = 10;
const DIRT_ROW_MAX = 27;

// Kamplardan orta toprak meydana bağlanan düz toprak savaş yolları (göllerin ortasındaki köprü geçidi dahil)
const WAR_ROAD_HORIZ_COLS: readonly [number, number] = [6, 47];
const WAR_ROAD_HORIZ_ROWS: readonly [number, number] = [17, 19];
const WAR_ROAD_VERT_COLS: readonly [number, number] = [25, 27];
const WAR_ROAD_VERT_ROWS: readonly [number, number] = [5, 32];

const MIN_ZOOM = 0.24;
const MAX_ZOOM = 1.65;
const CULL_MARGIN_PX = 280;

const FACTION_HEX: Record<KingdomWarFactionColor, number> = {
  blue: 0x38bdf8,
  red: 0xfb7185,
  yellow: 0xfbbf24,
  purple: 0xc084fc,
};

export interface ArenaDecorItem {
  readonly x: number;
  readonly y: number;
  readonly kind: 'tree' | 'bush' | 'rock' | 'stump' | 'ruin';
  readonly variant: string;
  readonly withFire?: boolean;
}

/**
 * Tüm ağaçlar, kayalar, kütükler ve yıkık kalıntılar yalnızca dış kenar kuşağında yer alır;
 * hiçbir oyuncu yerleşim bölgesine veya oynanabilir savaş meydanına (x: 320..3136, y: 320..2112) girmez.
 */
export const ARENA_PERIMETER_DECOR: readonly ArenaDecorItem[] = [
  // Kuzey orman kuşağı, taş engebe sırtı ve kadim yıkık kale/kışla/okçuluk kalıntıları (y <= 255)
  { x: 210, y: 204, kind: 'tree', variant: 'tree1' },
  { x: 350, y: 196, kind: 'tree', variant: 'tree2' },
  { x: 510, y: 214, kind: 'bush', variant: 'bush3' },
  { x: 680, y: 218, kind: 'ruin', variant: 'ruin_barracks', withFire: true },
  { x: 860, y: 198, kind: 'tree', variant: 'tree4' },
  { x: 1040, y: 220, kind: 'rock', variant: 'rock_1' },
  { x: 1220, y: 196, kind: 'tree', variant: 'tree2' },
  { x: 1410, y: 222, kind: 'ruin', variant: 'ruin_tower' },
  { x: 1728, y: 214, kind: 'ruin', variant: 'ruin_castle', withFire: true },
  { x: 2046, y: 222, kind: 'ruin', variant: 'ruin_tower' },
  { x: 2240, y: 196, kind: 'tree', variant: 'tree1' },
  { x: 2420, y: 218, kind: 'bush', variant: 'bush4' },
  { x: 2600, y: 198, kind: 'tree', variant: 'tree3' },
  { x: 2776, y: 218, kind: 'ruin', variant: 'ruin_archery', withFire: true },
  { x: 2960, y: 196, kind: 'tree', variant: 'tree4' },
  { x: 3110, y: 204, kind: 'tree', variant: 'tree2' },
  { x: 3240, y: 230, kind: 'rock', variant: 'rock_2' },

  // Güney orman kuşağı, kütükler, çalılar ve yıkık manastır/ev kalıntıları (y >= 2195)
  { x: 216, y: 2220, kind: 'tree', variant: 'tree2' },
  { x: 390, y: 2212, kind: 'ruin', variant: 'ruin_house_1' },
  { x: 580, y: 2218, kind: 'ruin', variant: 'ruin_house_3' },
  { x: 780, y: 2210, kind: 'tree', variant: 'tree1' },
  { x: 980, y: 2222, kind: 'rock', variant: 'rock_4' },
  { x: 1180, y: 2212, kind: 'bush', variant: 'bush3' },
  { x: 1380, y: 2226, kind: 'rock', variant: 'rock_2' },
  { x: 2080, y: 2226, kind: 'stump', variant: 'stump_2' },
  { x: 2280, y: 2212, kind: 'bush', variant: 'bush4' },
  { x: 2480, y: 2218, kind: 'tree', variant: 'tree3' },
  { x: 2680, y: 2222, kind: 'rock', variant: 'rock_1' },
  { x: 2880, y: 2214, kind: 'ruin', variant: 'ruin_monastery', withFire: true },
  { x: 3080, y: 2212, kind: 'ruin', variant: 'ruin_house_2' },
  { x: 3236, y: 2220, kind: 'tree', variant: 'tree1' },

  // Batı dış kenar orman & kayalıkları (x <= 265, kamp konumlarıyla çakışmaz)
  { x: 196, y: 360, kind: 'tree', variant: 'tree3' },
  { x: 256, y: 490, kind: 'rock', variant: 'rock_2' },
  { x: 196, y: 960, kind: 'rock', variant: 'rock_3' },
  { x: 256, y: 1020, kind: 'stump', variant: 'stump_1' },
  { x: 196, y: 1450, kind: 'bush', variant: 'bush3' },
  { x: 256, y: 1520, kind: 'stump', variant: 'stump_4' },
  { x: 196, y: 1960, kind: 'tree', variant: 'tree4' },
  { x: 256, y: 2050, kind: 'rock', variant: 'rock_4' },

  // Doğu dış kenar orman & kayalıkları (x >= 3190, kamp konumlarıyla çakışmaz)
  { x: 3256, y: 360, kind: 'tree', variant: 'tree1' },
  { x: 3196, y: 490, kind: 'rock', variant: 'rock_3' },
  { x: 3256, y: 960, kind: 'rock', variant: 'rock_2' },
  { x: 3196, y: 1020, kind: 'stump', variant: 'stump_3' },
  { x: 3256, y: 1450, kind: 'bush', variant: 'bush4' },
  { x: 3196, y: 1520, kind: 'stump', variant: 'stump_2' },
  { x: 3256, y: 1960, kind: 'tree', variant: 'tree2' },
  { x: 3196, y: 2050, kind: 'rock', variant: 'rock_1' },
];

/** Her oyuncu bölgesinin arka dış kenarındaki takım kamp noktaları (bölgelerle çakışmaz) */
export const ARENA_CAMP_ANCHORS: Record<KingdomWarArenaZoneSlot, { x: number; y: number }> = {
  west: { x: 224, y: 1216 },
  east: { x: 3232, y: 1216 },
  nw: { x: 224, y: 736 },
  ne: { x: 3232, y: 736 },
  sw: { x: 224, y: 1696 },
  se: { x: 3232, y: 1696 },
  south: { x: 1728, y: 2208 },
};

const ARENA_WATER_ROCKS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 64, y: 360 },
  { x: 68, y: 960 },
  { x: 68, y: 1560 },
  { x: 72, y: 2080 },
  { x: 720, y: 64 },
  { x: 1728, y: 64 },
  { x: 2740, y: 64 },
  { x: 3388, y: 380 },
  { x: 3392, y: 980 },
  { x: 3392, y: 1580 },
  { x: 3388, y: 2080 },
  { x: 740, y: 2368 },
  { x: 1728, y: 2368 },
  { x: 2720, y: 2368 },
];

function buildAnimFrames(prefix: string, count: number): Array<{ key: string; frame: string }> {
  const frames: Array<{ key: string; frame: string }> = [];
  for (let i = 0; i < count; i += 1) {
    frames.push({ key: '', frame: `${prefix}_${i}` });
  }
  return frames;
}

function getUnitInitialFrame(unitType: KingdomWarUnitType): string {
  if (unitType === 'shieldbearer') return 'warrior_guard_0';
  if (unitType === 'monk') return 'monk_idle_0';
  if (unitType === 'infantry') return 'warrior_idle_0';
  if (unitType === 'archer') return 'archer_idle_0';
  return 'lancer_idle_0';
}

function getUnitOriginY(unitType: KingdomWarUnitType): number {
  return unitType === 'lancer' ? 0.62 : 0.71;
}

function getUnitAnimKey(unitType: KingdomWarUnitType, moving: boolean, factionKey: string): string {
  if (unitType === 'shieldbearer') {
    return `${factionKey}_${moving ? 'warrior_run' : 'warrior_guard'}`;
  }
  if (unitType === 'monk') {
    return `${factionKey}_monk_${moving ? 'run' : 'idle'}`;
  }
  const base = unitType === 'infantry' ? 'warrior' : unitType === 'archer' ? 'archer' : 'lancer';
  return `${factionKey}_${base}_${moving ? 'run' : 'idle'}`;
}

function getUnitAttackAnimKey(
  unitType: KingdomWarUnitType,
  factionKey: string,
  isElite = false,
): string {
  if (unitType === 'shieldbearer') return `${factionKey}_warrior_attack2`;
  if (unitType === 'monk') return `${factionKey}_monk_heal`;
  if (unitType === 'infantry') {
    return isElite ? `${factionKey}_warrior_attack2` : `${factionKey}_warrior_attack`;
  }
  if (unitType === 'archer') return `${factionKey}_archer_shoot`;
  return `${factionKey}_lancer_attack`;
}

export function createKingdomWarArenaSceneClass(
  Phaser: typeof PhaserType,
  callbacks: KingdomWarArenaSceneCallbacks,
  onHandleReady: (handle: KingdomWarArenaSceneHandle) => void,
) {
  const factionKey = `faction_${callbacks.factionColor}`;

  return class KingdomWarArenaPhaserScene extends Phaser.Scene {
    private waterBg: PhaserType.GameObjects.TileSprite | null = null;
    private waterPhase = 0;
    private cullables: CullableEntry[] = [];
    private swayingFlags: PhaserType.GameObjects.Image[] = [];
    private driftingClouds: Array<{ sprite: PhaserType.GameObjects.Image; speed: number }> = [];
    private unitVisuals = new Map<string, ArenaUnitVisual>();
    private hpBarGraphics: PhaserType.GameObjects.Graphics | null = null;
    private flyingArrows: FlyingArrowVisual[] = [];
    private seenProjectileIds = new Set<string>();
    private seenDeathIds = new Set<string>();
    private seenHealIds = new Set<string>();
    private zoneGraphics: PhaserType.GameObjects.Graphics | null = null;
    private facingGraphics: PhaserType.GameObjects.Graphics | null = null;
    private ownZonePulseGraphics: PhaserType.GameObjects.Graphics | null = null;
    private zoneLabels: ZoneLabelEntry[] = [];
    private terrainLabels: PhaserType.GameObjects.Container[] = [];
    private ghostPool: PhaserType.GameObjects.Image[] = [];
    private ghostFadeTween: PhaserType.Tweens.Tween | null = null;

    private zonesBuilt = false;
    private lastSyncedPhase: KingdomWarPublicState['phase'] | null = null;
    private latestPublic: KingdomWarPublicState | null = null;
    private latestPrivate: KingdomWarPrivateState | null = null;
    private selectedUnitType: KingdomWarUnitType | null = null;
    private selectedGroupId: string | null = null;
    private cleanupGestures: (() => void) | null = null;
    private hasUserMovedCamera = false;
    private debugInspectOnly = false;
    private loadedWorldUrl = '';
    private loadedFactionUrl = '';

    constructor() {
      super({ key: 'KingdomWarArenaScene' });
    }

    preload(): void {
      const worldUrls = getWorldAtlasUrls();
      const factionUrls = getFactionAtlasUrls(callbacks.factionColor);
      this.loadedWorldUrl = worldUrls.json;
      this.loadedFactionUrl = factionUrls.json;

      if (callbacks.debugMode) {
        this.load.on('loaderror', (file: { key?: string; src?: string }) => {
          console.error('[KingdomWarArena loaderror]', file?.key, file?.src);
        });
      }

      if (!this.textures.exists('world')) {
        this.load.atlas('world', worldUrls.png, worldUrls.json);
      }
      // Savaş aşamasında tüm takımların gerçek Tiny Swords sprite'larını çizmek için 4 rengi yükle
      for (const color of KINGDOM_WAR_FACTION_COLORS) {
        const key = `faction_${color}`;
        if (!this.textures.exists(key)) {
          const urls = getFactionAtlasUrls(color);
          this.load.atlas(key, urls.png, urls.json);
        }
      }
    }

    create(): void {
      this.createAnimations();
      this.buildArenaTerrain();
      this.zoneGraphics = this.add.graphics().setDepth(20);
      this.facingGraphics = this.add.graphics().setDepth(24);
      this.ownZonePulseGraphics = this.add.graphics().setDepth(22).setAlpha(0);
      this.hpBarGraphics = this.add.graphics().setDepth(3950);
      this.buildGhostPool();
      this.setupCameraAndInput();

      const pub = this.latestPublic ?? callbacks.getInitialPublicState();
      const priv = this.latestPrivate ?? callbacks.getInitialPrivateState();
      if (pub) {
        this.applyState(pub, priv);
      }

      this.centerCameraImmediate();

      if (callbacks.debugMode && callbacks.onDebugInspect) {
        callbacks.onDebugInspect(
          buildDebugSceneSnapshot({
            scene: this,
            factionKey,
            atlasUrl: this.loadedFactionUrl,
            worldUrl: this.loadedWorldUrl,
            tapWorld: null,
          }),
        );
      }

      onHandleReady({
        syncState: (nextPub, nextPriv) => {
          this.latestPublic = nextPub;
          this.latestPrivate = nextPriv;
          if (this.scene && this.scene.isActive()) {
            this.applyState(nextPub, nextPriv);
          }
        },
        setSelectedUnitType: (unitType) => {
          this.selectedUnitType = unitType;
          this.hideGhosts();
          this.refreshSelectedTint();
        },
        setSelectedGroupId: (groupId) => {
          this.selectedGroupId = groupId;
          this.hideGhosts();
          this.refreshSelectedTint();
          this.drawGroupFacings(this.latestPublic, this.latestPrivate);
        },
        setDebugInspectOnly: (enabled) => {
          this.debugInspectOnly = enabled;
        },
        resizeViewport: (width, height) => {
          if (this.scene && this.scene.isActive()) {
            this.handleViewportResize(width, height);
          }
        },
        centerOnMyZone: () => {
          this.hasUserMovedCamera = false;
          this.centerCameraSmooth();
        },
        adjustZoom: (delta) => {
          const cam = this.cameras?.main;
          if (!cam) return;
          this.hasUserMovedCamera = true;
          const minZoom = this.getMinZoom();
          const next = Phaser.Math.Clamp(cam.zoom + delta, minZoom, Math.max(minZoom, MAX_ZOOM));
          cam.zoomTo(next, 140, 'Sine.easeOut');
        },
      });

      callbacks.onReady();
    }

    private hasAtlasFrame(atlasKey: string, frameName: string): boolean {
      if (!this.textures.exists(atlasKey)) return false;
      return this.textures.get(atlasKey).has(frameName);
    }

    private ensureAnim(
      key: string,
      atlasKey: string,
      framePrefix: string,
      frameCount: number,
      frameRate: number,
      repeat = -1,
    ): boolean {
      if (this.anims.exists(key)) return true;
      if (!this.textures.exists(atlasKey)) return false;
      const texture = this.textures.get(atlasKey);
      const rawFrames = buildAnimFrames(framePrefix, frameCount);
      for (const f of rawFrames) {
        if (!texture.has(f.frame)) {
          console.error(`[KingdomWarArena] Eksik atlas karesi: ${atlasKey}/${f.frame} (${key})`);
          return false;
        }
      }
      const frames = rawFrames.map((f) => ({
        key: atlasKey,
        frame: f.frame,
      }));
      this.anims.create({ key, frames, frameRate, repeat });
      return true;
    }

    private safePlay(
      sprite: PhaserType.GameObjects.Sprite,
      animKey: string,
      ignoreIfPlaying = true,
    ): void {
      if (!this.anims.exists(animKey)) return;
      sprite.play(animKey, ignoreIfPlaying);
    }

    private createAnimations(): void {
      this.ensureAnim('kw_water_foam', 'world', 'water_foam', 16, 10);
      this.ensureAnim('kw_water_rock', 'world', 'water_rock', 16, 8);
      this.ensureAnim('kw_water_rock2', 'world', 'water_rock2', 16, 8);
      this.ensureAnim('kw_water_rock3', 'world', 'water_rock3', 16, 8);
      this.ensureAnim('kw_rubber_duck', 'world', 'rubber_duck', 3, 5);
      this.ensureAnim('kw_tree1', 'world', 'tree1', 8, 6);
      this.ensureAnim('kw_tree2', 'world', 'tree2', 8, 6);
      this.ensureAnim('kw_tree3', 'world', 'tree3', 8, 6);
      this.ensureAnim('kw_tree4', 'world', 'tree4', 8, 6);
      this.ensureAnim('kw_bush1', 'world', 'bush1', 8, 6);
      this.ensureAnim('kw_bush2', 'world', 'bush2', 8, 6);
      this.ensureAnim('kw_bush3', 'world', 'bush3', 8, 6);
      this.ensureAnim('kw_bush4', 'world', 'bush4', 8, 6);
      this.ensureAnim('kw_fire', 'world', 'fire', 8, 9);
      this.ensureAnim('kw_fire2', 'world', 'fire2', 10, 10);
      this.ensureAnim('kw_dust', 'world', 'dust', 8, 14, 0);

      for (const color of KINGDOM_WAR_FACTION_COLORS) {
        const key = `faction_${color}`;
        this.ensureAnim(`${key}_warrior_idle`, key, 'warrior_idle', 8, 8);
        this.ensureAnim(`${key}_warrior_run`, key, 'warrior_run', 6, 10);
        this.ensureAnim(`${key}_warrior_attack`, key, 'warrior_attack', 4, 10, 0);
        this.ensureAnim(`${key}_warrior_guard`, key, 'warrior_guard', 6, 7);
        this.ensureAnim(`${key}_warrior_attack2`, key, 'warrior_attack2', 4, 10, 0);
        this.ensureAnim(`${key}_archer_idle`, key, 'archer_idle', 6, 8);
        this.ensureAnim(`${key}_archer_run`, key, 'archer_run', 4, 10);
        this.ensureAnim(`${key}_archer_shoot`, key, 'archer_shoot', 8, 12, 0);
        this.ensureAnim(`${key}_lancer_idle`, key, 'lancer_idle', 12, 9);
        this.ensureAnim(`${key}_lancer_run`, key, 'lancer_run', 6, 10);
        this.ensureAnim(`${key}_lancer_attack`, key, 'lancer_attack', 3, 9, 0);
        this.ensureAnim(`${key}_monk_idle`, key, 'monk_idle', 6, 7);
        this.ensureAnim(`${key}_monk_run`, key, 'monk_run', 4, 9);
        this.ensureAnim(`${key}_monk_heal`, key, 'monk_heal', 11, 12, 0);
        this.ensureAnim(`${key}_monk_heal_fx`, key, 'monk_heal_fx', 11, 14, 0);
      }
    }

    private spawnCampfire(x: number, y: number, useAltFire = false): void {
      const animKey = useAltFire && this.anims.exists('kw_fire2') ? 'kw_fire2' : 'kw_fire';
      const firstFrame = animKey === 'kw_fire2' ? 'fire2_0' : 'fire_0';
      if (!this.hasAtlasFrame('world', firstFrame)) return;
      const glow = this.add
        .image(x, y + 6, 'world', 'shadow')
        .setScale(0.58, 0.3)
        .setTint(0xf59e0b)
        .setAlpha(0.35)
        .setDepth(Math.round(y) - 1);
      const fire = this.add
        .sprite(x, y, 'world', firstFrame)
        .setOrigin(0.5, 0.78)
        .setScale(0.88)
        .setDepth(Math.round(y));
      this.safePlay(fire, animKey, false);
      this.cullables.push({ x, y, objects: [glow, fire] });
    }

    private buildArenaTerrain(): void {
      this.waterBg = this.add
        .tileSprite(0, 0, KINGDOM_WAR_ARENA_WIDTH, KINGDOM_WAR_ARENA_HEIGHT, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      let foamIdx = 0;
      const addFoam = (col: number, row: number) => {
        const x = col * KINGDOM_WAR_TILE_SIZE + KINGDOM_WAR_TILE_SIZE / 2;
        const y = row * KINGDOM_WAR_TILE_SIZE + KINGDOM_WAR_TILE_SIZE / 2;
        const foam = this.add.sprite(x, y, 'world', 'water_foam_0').setDepth(3).setAlpha(0.9);
        if (this.anims.exists('kw_water_foam')) {
          foam.play({ key: 'kw_water_foam', startFrame: foamIdx % 16 });
        }
        foamIdx += 3;
        this.cullables.push({ x, y, objects: [foam] });
      };

      for (let c = ARENA_COL_MIN; c <= ARENA_COL_MAX; c += 1) {
        addFoam(c, ARENA_ROW_MIN);
        addFoam(c, ARENA_ROW_MAX);
      }
      for (let r = ARENA_ROW_MIN + 1; r <= ARENA_ROW_MAX - 1; r += 1) {
        addFoam(ARENA_COL_MIN, r);
        addFoam(ARENA_COL_MAX, r);
      }

      const waterRockVariants = ['water_rock', 'water_rock2', 'water_rock3'] as const;
      ARENA_WATER_ROCKS.forEach((spot, idx) => {
        const variant = waterRockVariants[idx % waterRockVariants.length]!;
        const frame = this.hasAtlasFrame('world', `${variant}_0`) ? `${variant}_0` : 'water_rock_0';
        const animKey = this.anims.exists(`kw_${variant}`) ? `kw_${variant}` : 'kw_water_rock';
        const rock = this.add.sprite(spot.x, spot.y, 'world', frame).setDepth(4).setScale(1.12);
        if (this.anims.exists(animKey)) {
          rock.play({ key: animKey, startFrame: (idx * 4) % 16 });
        }
        this.cullables.push({ x: spot.x, y: spot.y, objects: [rock] });
      });

      // Denizde süzülen Tiny Swords lastik ördek (sürpriz detay)
      if (this.hasAtlasFrame('world', 'rubber_duck_0')) {
        const duck = this.add
          .sprite(3360, 2320, 'world', 'rubber_duck_0')
          .setDepth(4)
          .setScale(1.4);
        this.safePlay(duck, 'kw_rubber_duck', false);
        this.cullables.push({ x: 3360, y: 2320, objects: [duck] });
      }

      // Dış çim zemin (Tiny Swords Tilemap_color1)
      for (let r = ARENA_ROW_MIN; r <= ARENA_ROW_MAX; r += 1) {
        for (let c = ARENA_COL_MIN; c <= ARENA_COL_MAX; c += 1) {
          const tileCol = c === ARENA_COL_MIN ? 0 : c === ARENA_COL_MAX ? 2 : 1;
          const tileRow = r === ARENA_ROW_MIN ? 0 : r === ARENA_ROW_MAX ? 2 : 1;
          const x = c * KINGDOM_WAR_TILE_SIZE;
          const y = r * KINGDOM_WAR_TILE_SIZE;
          const img = this.add
            .image(x, y, 'world', `tile_c${tileCol}_r${tileRow}`)
            .setOrigin(0, 0)
            .setDepth(5);
          this.cullables.push({
            x: x + KINGDOM_WAR_TILE_SIZE / 2,
            y: y + KINGDOM_WAR_TILE_SIZE / 2,
            objects: [img],
          });
        }
      }

      // Batı & doğu kamp kenarlarında yüksek çayır yamacı (Tilemap_color2)
      const paintHighlandPatch = (cMin: number, cMax: number, rMin: number, rMax: number) => {
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            const tc = c === cMin ? 0 : c === cMax ? 2 : 1;
            const tr = r === rMin ? 0 : r === rMax ? 2 : 1;
            const frame = `highland_c${tc}_r${tr}`;
            if (!this.hasAtlasFrame('world', frame)) continue;
            const x = c * KINGDOM_WAR_TILE_SIZE;
            const y = r * KINGDOM_WAR_TILE_SIZE;
            const tile = this.add.image(x, y, 'world', frame).setOrigin(0, 0).setDepth(5.5);
            this.cullables.push({
              x: x + KINGDOM_WAR_TILE_SIZE / 2,
              y: y + KINGDOM_WAR_TILE_SIZE / 2,
              objects: [tile],
            });
          }
        }
      };
      paintHighlandPatch(2, 5, 4, 33);
      paintHighlandPatch(48, 51, 4, 33);

      // Dış kenar taş engebe / yükseltilmiş kayalık sırtlar (Tilemap_color5 — kuzey kale & yan çıkıntılar)
      const paintCliffRidge = (cMin: number, cMax: number, rMin: number, rMax: number) => {
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            const tc = c === cMin ? 0 : c === cMax ? 2 : 1;
            const tr = r === rMin ? 0 : r === rMax ? 2 : 1;
            const frame = `cliff_c${tc}_r${tr}`;
            if (!this.hasAtlasFrame('world', frame)) continue;
            const x = c * KINGDOM_WAR_TILE_SIZE;
            const y = r * KINGDOM_WAR_TILE_SIZE;
            const tile = this.add.image(x, y, 'world', frame).setOrigin(0, 0).setDepth(8);
            this.cullables.push({
              x: x + KINGDOM_WAR_TILE_SIZE / 2,
              y: y + KINGDOM_WAR_TILE_SIZE / 2,
              objects: [tile],
            });
          }
        }
        // Taş sırtın ön uçurum duvarı
        for (let c = cMin; c <= cMax; c += 1) {
          const tc = c === cMin ? 0 : c === cMax ? 2 : 1;
          const wallFrame = `cliff_c${tc}_r3`;
          if (!this.hasAtlasFrame('world', wallFrame)) continue;
          const x = c * KINGDOM_WAR_TILE_SIZE;
          const y = (rMax + 1) * KINGDOM_WAR_TILE_SIZE;
          const wall = this.add.image(x, y, 'world', wallFrame).setOrigin(0, 0).setDepth(8);
          this.cullables.push({
            x: x + KINGDOM_WAR_TILE_SIZE / 2,
            y: y + KINGDOM_WAR_TILE_SIZE / 2,
            objects: [wall],
          });
        }
      };
      paintCliffRidge(23, 30, 2, 2);
      paintCliffRidge(9, 14, 2, 2);
      paintCliffRidge(39, 44, 2, 2);

      // Kamplardan merkeze uzanan düz toprak savaş yolları (Tiny Swords Tilemap_color4)
      const paintDirtStrip = (
        cMin: number,
        cMax: number,
        rMin: number,
        rMax: number,
        depth: number,
        tint: number,
      ) => {
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            const tc = c === cMin ? 0 : c === cMax ? 2 : 1;
            const tr = r === rMin ? 0 : r === rMax ? 2 : 1;
            const x = c * KINGDOM_WAR_TILE_SIZE;
            const y = r * KINGDOM_WAR_TILE_SIZE;
            const frame = `dirt_c${tc}_r${tr}`;
            if (!this.hasAtlasFrame('world', frame)) continue;
            const tile = this.add
              .image(x, y, 'world', frame)
              .setOrigin(0, 0)
              .setTint(tint)
              .setDepth(depth);
            this.cullables.push({
              x: x + KINGDOM_WAR_TILE_SIZE / 2,
              y: y + KINGDOM_WAR_TILE_SIZE / 2,
              objects: [tile],
            });
          }
        }
      };

      paintDirtStrip(
        WAR_ROAD_HORIZ_COLS[0],
        WAR_ROAD_HORIZ_COLS[1],
        WAR_ROAD_HORIZ_ROWS[0],
        WAR_ROAD_HORIZ_ROWS[1],
        6,
        0xcba87d,
      );
      paintDirtStrip(
        WAR_ROAD_VERT_COLS[0],
        WAR_ROAD_VERT_COLS[1],
        WAR_ROAD_VERT_ROWS[0],
        WAR_ROAD_VERT_ROWS[1],
        6,
        0xcba87d,
      );

      // Ortada sıcak toprak savaş meydanı (Tiny Swords Tilemap_color4 9-slice, toprak tonlaması)
      paintDirtStrip(DIRT_COL_MIN, DIRT_COL_MAX, DIRT_ROW_MIN, DIRT_ROW_MAX, 7, 0xd9b88c);

      // Taktiksel Arazi 1: Okçu Tepeleri (Tiny Swords 3B yükseltilmiş kaya/çim plato + ön uçurum duvarı)
      for (const hill of KINGDOM_WAR_ARENA_HILLS) {
        const cMin = Math.floor(hill.minX / KINGDOM_WAR_TILE_SIZE);
        const cMax = Math.floor((hill.maxX - 1) / KINGDOM_WAR_TILE_SIZE);
        const rMin = Math.floor(hill.minY / KINGDOM_WAR_TILE_SIZE);
        const rMax = Math.floor((hill.maxY - 1) / KINGDOM_WAR_TILE_SIZE);
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            const tc = c === cMin ? 5 : c === cMax ? 7 : 6;
            const tr = r === rMin ? 0 : r === rMax ? 2 : 1;
            const x = c * KINGDOM_WAR_TILE_SIZE;
            const y = r * KINGDOM_WAR_TILE_SIZE;
            const tile = this.add
              .image(x, y, 'world', `tile_c${tc}_r${tr}`)
              .setOrigin(0, 0)
              .setDepth(10);
            this.cullables.push({
              x: x + KINGDOM_WAR_TILE_SIZE / 2,
              y: y + KINGDOM_WAR_TILE_SIZE / 2,
              objects: [tile],
            });
          }
        }
        // Tepe ön uçurum çıkıntısı + yumuşak gölge (3B yükseklik/engebe hissi)
        for (let c = cMin; c <= cMax; c += 1) {
          const tc = c === cMin ? 5 : c === cMax ? 7 : 6;
          const wallFrame = `tile_c${tc}_r3`;
          if (!this.hasAtlasFrame('world', wallFrame)) continue;
          const x = c * KINGDOM_WAR_TILE_SIZE;
          const y = (rMax + 1) * KINGDOM_WAR_TILE_SIZE - 20;
          const wall = this.add
            .image(x, y, 'world', wallFrame)
            .setOrigin(0, 0)
            .setScale(1, 0.42)
            .setDepth(9.5);
          this.cullables.push({
            x: x + KINGDOM_WAR_TILE_SIZE / 2,
            y: y + 16,
            objects: [wall],
          });
        }
        // Tepe eteğinde dekoratif kayalar
        const edgeRocks = [
          { x: hill.minX + 10, y: hill.maxY + 2, frame: 'rock_1' },
          { x: hill.maxX - 10, y: hill.maxY + 2, frame: 'rock_3' },
        ];
        for (const rk of edgeRocks) {
          if (!this.hasAtlasFrame('world', rk.frame)) continue;
          const rImg = this.add
            .image(rk.x, rk.y, 'world', rk.frame)
            .setScale(0.75)
            .setAlpha(0.9)
            .setDepth(11);
          this.cullables.push({ x: rk.x, y: rk.y, objects: [rImg] });
        }
        // Tepe etiketi
        const hCx = (hill.minX + hill.maxX) / 2;
        const hCy = hill.minY - 8;
        const hBadge = this.add.container(hCx, hCy).setDepth(3980);
        const hTxt = this.add
          .text(0, 0, '⛰️ Okçu Tepesi +Menzil', {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#020617',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setResolution(2);
        const hBg = this.add.graphics();
        hBg.fillStyle(0x090d1a, 0.78);
        hBg.lineStyle(1.2, 0xfbbf24, 0.85);
        hBg.fillRoundedRect(-76, -11, 152, 22, 8);
        hBg.strokeRoundedRect(-76, -11, 152, 22, 8);
        hBadge.add([hBg, hTxt]);
        this.terrainLabels.push(hBadge);
      }

      // Taktiksel Arazi 2: Yavaşlatan Ormanlar (Tiny Swords koyu orman zemini + geçilebilir çalı kenarları)
      for (const forest of KINGDOM_WAR_ARENA_FORESTS) {
        const cMin = Math.floor(forest.minX / KINGDOM_WAR_TILE_SIZE);
        const cMax = Math.floor((forest.maxX - 1) / KINGDOM_WAR_TILE_SIZE);
        const rMin = Math.floor(forest.minY / KINGDOM_WAR_TILE_SIZE);
        const rMax = Math.floor((forest.maxY - 1) / KINGDOM_WAR_TILE_SIZE);
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            const tc = c === cMin ? 0 : c === cMax ? 2 : 1;
            const tr = r === rMin ? 0 : r === rMax ? 2 : 1;
            const frame = `forest_floor_c${tc}_r${tr}`;
            if (!this.hasAtlasFrame('world', frame)) continue;
            const x = c * KINGDOM_WAR_TILE_SIZE;
            const y = r * KINGDOM_WAR_TILE_SIZE;
            const tile = this.add
              .image(x, y, 'world', frame)
              .setOrigin(0, 0)
              .setTint(0x74a662)
              .setDepth(10);
            this.cullables.push({
              x: x + KINGDOM_WAR_TILE_SIZE / 2,
              y: y + KINGDOM_WAR_TILE_SIZE / 2,
              objects: [tile],
            });
          }
        }
        // Yürüyüşü engellemeyen yarı saydam orman çalı vurguları (4 köşede çeşitli çalılar)
        const forestBushVariants = ['bush1', 'bush2', 'bush3', 'bush4'] as const;
        const cornerOffsets = [
          { x: forest.minX + 20, y: forest.minY + 24 },
          { x: forest.maxX - 20, y: forest.minY + 24 },
          { x: forest.minX + 22, y: forest.maxY - 18 },
          { x: forest.maxX - 22, y: forest.maxY - 18 },
        ];
        cornerOffsets.forEach((pt, idx) => {
          const bVar = forestBushVariants[idx % forestBushVariants.length]!;
          const bFrame = this.hasAtlasFrame('world', `${bVar}_0`) ? `${bVar}_0` : 'bush1_0';
          const bAnim = this.anims.exists(`kw_${bVar}`) ? `kw_${bVar}` : 'kw_bush1';
          const bush = this.add
            .sprite(pt.x, pt.y, 'world', bFrame)
            .setOrigin(0.5, 0.72)
            .setScale(0.76)
            .setAlpha(0.72)
            .setDepth(14);
          if (this.anims.exists(bAnim)) {
            bush.play({ key: bAnim, startFrame: (idx * 2) % 8 });
          }
          this.cullables.push({ x: pt.x, y: pt.y, objects: [bush] });
        });
        // Orman etiketi
        const fCx = (forest.minX + forest.maxX) / 2;
        const fCy = forest.maxY + 10;
        const fBadge = this.add.container(fCx, fCy).setDepth(3980);
        const fTxt = this.add
          .text(0, 0, '🌲 Orman (Yavaşlatır)', {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#86efac',
            stroke: '#020617',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setResolution(2);
        const fBg = this.add.graphics();
        fBg.fillStyle(0x090d1a, 0.78);
        fBg.lineStyle(1.2, 0x34d399, 0.85);
        fBg.fillRoundedRect(-72, -11, 144, 22, 8);
        fBg.strokeRoundedRect(-72, -11, 144, 22, 8);
        fBadge.add([fBg, fTxt]);
        this.terrainLabels.push(fBadge);
      }

      // Taktiksel Arazi 3: Doğal yuvarlak/oval geçilemez savaş gölleri (ordular etrafından dolanır!)
      for (const lake of KINGDOM_WAR_ARENA_LAKES) {
        const lakeW = lake.maxX - lake.minX;
        const lakeH = lake.maxY - lake.minY;
        const lakeCx = (lake.minX + lake.maxX) / 2;
        const lakeCy = (lake.minY + lake.maxY) / 2;
        const rx = lakeW / 2;
        const ry = lakeH / 2;

        // Katmanlı doğal kıyı ve derin su ovali (kumsallı kenar -> sığ turkuaz -> derin göl)
        const lakeGfx = this.add.graphics().setDepth(11);
        lakeGfx.fillStyle(0xd6b78a, 0.72);
        lakeGfx.fillEllipse(lakeCx, lakeCy, lakeW + 22, lakeH + 20);
        lakeGfx.fillStyle(0x38bdf8, 0.88);
        lakeGfx.fillEllipse(lakeCx, lakeCy, lakeW, lakeH);
        lakeGfx.fillStyle(0x0ea5e9, 0.92);
        lakeGfx.fillEllipse(lakeCx, lakeCy + 4, lakeW * 0.82, lakeH * 0.8);
        lakeGfx.fillStyle(0x0284c7, 0.85);
        lakeGfx.fillEllipse(lakeCx, lakeCy + 6, lakeW * 0.56, lakeH * 0.52);

        // Göl çevresinde elips boyunca animasyonlu Tiny Swords köpük halkası
        const foamSteps = 14;
        for (let fi = 0; fi < foamSteps; fi += 1) {
          const ang = (fi / foamSteps) * Math.PI * 2;
          const fx = lakeCx + Math.cos(ang) * (rx - 10);
          const fy = lakeCy + Math.sin(ang) * (ry - 10);
          const f = this.add
            .sprite(fx, fy, 'world', 'water_foam_0')
            .setScale(0.46)
            .setAlpha(0.75)
            .setDepth(12);
          if (this.anims.exists('kw_water_foam')) {
            f.play({ key: 'kw_water_foam', startFrame: (fi * 2) % 16 });
          }
          this.cullables.push({ x: fx, y: fy, objects: [f] });
        }

        // Kıyı taşları ve doğal göl kenarı çalıları
        const shoreProps = [
          { x: lakeCx - rx + 12, y: lakeCy - ry * 0.55, kind: 'rock', frame: 'rock_1' },
          { x: lakeCx + rx - 14, y: lakeCy + ry * 0.52, kind: 'rock', frame: 'rock_3' },
          { x: lakeCx + rx - 10, y: lakeCy - ry * 0.62, kind: 'bush', frame: 'bush3' },
          { x: lakeCx - rx + 16, y: lakeCy + ry * 0.62, kind: 'bush', frame: 'bush4' },
        ];
        shoreProps.forEach((sp, idx) => {
          if (sp.kind === 'rock' && this.hasAtlasFrame('world', sp.frame)) {
            const rImg = this.add.image(sp.x, sp.y, 'world', sp.frame).setScale(0.85).setDepth(13);
            this.cullables.push({ x: sp.x, y: sp.y, objects: [rImg] });
          } else if (sp.kind === 'bush' && this.hasAtlasFrame('world', `${sp.frame}_0`)) {
            const bImg = this.add
              .sprite(sp.x, sp.y, 'world', `${sp.frame}_0`)
              .setScale(0.65)
              .setDepth(13);
            if (this.anims.exists(`kw_${sp.frame}`)) {
              bImg.play({ key: `kw_${sp.frame}`, startFrame: idx * 2 });
            }
            this.cullables.push({ x: sp.x, y: sp.y, objects: [bImg] });
          }
        });

        // Göl içi su kayası + Kuzey Gölünde yüzen ördek
        const wrFrame = this.hasAtlasFrame('world', 'water_rock2_0')
          ? 'water_rock2_0'
          : 'water_rock_0';
        const wrAnim = this.anims.exists('kw_water_rock2') ? 'kw_water_rock2' : 'kw_water_rock';
        const innerRock = this.add
          .sprite(lakeCx - rx * 0.32, lakeCy + ry * 0.14, 'world', wrFrame)
          .setScale(0.95)
          .setDepth(13);
        if (this.anims.exists(wrAnim)) innerRock.play(wrAnim);
        this.cullables.push({
          x: lakeCx - rx * 0.32,
          y: lakeCy + ry * 0.14,
          objects: [innerRock],
        });

        if (lake.id === 'lake_north' && this.hasAtlasFrame('world', 'rubber_duck_0')) {
          const duck = this.add
            .sprite(lakeCx + rx * 0.28, lakeCy - ry * 0.14, 'world', 'rubber_duck_0')
            .setScale(1.15)
            .setDepth(13);
          this.safePlay(duck, 'kw_rubber_duck', false);
          this.cullables.push({ x: lakeCx + rx * 0.28, y: lakeCy - ry * 0.14, objects: [duck] });
        }

        // Göl etiketi
        const lBadge = this.add.container(lakeCx, lakeCy).setDepth(3980);
        const lTxt = this.add
          .text(0, 0, `🌊 ${lake.label}`, {
            fontFamily: 'system-ui, -apple-system, sans-serif',
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#bae6fd',
            stroke: '#020617',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setResolution(2);
        const lBg = this.add.graphics();
        lBg.fillStyle(0x082f49, 0.84);
        lBg.lineStyle(1.4, 0x38bdf8, 0.9);
        lBg.fillRoundedRect(-74, -11, 148, 22, 8);
        lBg.strokeRoundedRect(-74, -11, 148, 22, 8);
        lBadge.add([lBg, lTxt]);
        this.terrainLabels.push(lBadge);
      }

      // Savaş alanı üzerinde yüksekte yavaşça süzülen Tiny Swords bulutları (saf atmosfer)
      const cloudSpots: ReadonlyArray<{
        frame: string;
        x: number;
        y: number;
        scale: number;
        speed: number;
      }> = [
        { frame: 'cloud_1', x: 520, y: 240, scale: 1.0, speed: 12 },
        { frame: 'cloud_2', x: 1840, y: 310, scale: 0.9, speed: 9 },
        { frame: 'cloud_3', x: 1120, y: 2150, scale: 0.95, speed: 11 },
        { frame: 'cloud_4', x: 2820, y: 1280, scale: 0.88, speed: 10 },
      ];
      for (const c of cloudSpots) {
        if (!this.hasAtlasFrame('world', c.frame)) continue;
        const cloud = this.add
          .image(c.x, c.y, 'world', c.frame)
          .setScale(c.scale)
          .setAlpha(0.2)
          .setDepth(4500);
        this.driftingClouds.push({ sprite: cloud, speed: c.speed });
      }

      // Kenar orman, kayalar, kütükler ve yıkık savaş alanı kalıntıları (tamamen dış kuşakta;
      // merkez toprak meydan temiz tutulur ki asker/mızrak sprite'larının arkasına silah parçası binmesin)
      ARENA_PERIMETER_DECOR.forEach((d, idx) => {
        const depth = Math.round(d.y);
        if (d.kind === 'tree') {
          const isTall = d.variant === 'tree1' || d.variant === 'tree2';
          const shadow = this.add
            .image(d.x, d.y + 4, 'world', 'shadow')
            .setScale(isTall ? 1.25 : 1.0, 0.54)
            .setAlpha(0.32)
            .setDepth(depth - 1);
          const tree = this.add
            .sprite(d.x, d.y, 'world', `${d.variant}_0`)
            .setOrigin(0.5, 0.87)
            .setDepth(depth);
          const animKey = `kw_${d.variant}`;
          if (this.anims.exists(animKey)) {
            tree.play({ key: animKey, startFrame: (idx * 3) % 8 });
          }
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, tree] });
        } else if (d.kind === 'bush') {
          const shadow = this.add
            .image(d.x, d.y + 4, 'world', 'shadow')
            .setScale(0.74, 0.36)
            .setAlpha(0.28)
            .setDepth(depth - 1);
          const bush = this.add
            .sprite(d.x, d.y, 'world', `${d.variant}_0`)
            .setOrigin(0.5, 0.72)
            .setDepth(depth);
          const animKey = `kw_${d.variant}`;
          if (this.anims.exists(animKey)) {
            bush.play({ key: animKey, startFrame: (idx * 2) % 8 });
          }
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, bush] });
        } else if (d.kind === 'stump') {
          const shadow = this.add
            .image(d.x, d.y + 3, 'world', 'shadow')
            .setScale(0.6, 0.32)
            .setAlpha(0.26)
            .setDepth(depth - 1);
          const stump = this.add
            .image(d.x, d.y, 'world', d.variant)
            .setOrigin(0.5, 0.86)
            .setDepth(depth);
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, stump] });
        } else if (d.kind === 'rock') {
          const shadow = this.add
            .image(d.x, d.y + 3, 'world', 'shadow')
            .setScale(0.68, 0.32)
            .setAlpha(0.28)
            .setDepth(depth - 1);
          const rock = this.add
            .image(d.x, d.y, 'world', d.variant)
            .setOrigin(0.5, 0.65)
            .setScale(1.15)
            .setDepth(depth);
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, rock] });
        } else if (d.kind === 'ruin' && this.hasAtlasFrame('world', d.variant)) {
          const isCastle = d.variant === 'ruin_castle';
          const isLarge =
            isCastle ||
            d.variant === 'ruin_barracks' ||
            d.variant === 'ruin_archery' ||
            d.variant === 'ruin_monastery';
          const isTower = d.variant === 'ruin_tower';
          const shadow = this.add
            .image(d.x, d.y + 8, 'world', 'shadow')
            .setScale(isCastle ? 2.1 : isLarge ? 1.65 : isTower ? 1.55 : 1.4, 0.7)
            .setAlpha(0.38)
            .setDepth(depth - 1);
          const ruin = this.add
            .image(d.x, d.y, 'world', d.variant)
            .setOrigin(0.5, 0.88)
            .setScale(isCastle ? 0.68 : isLarge ? 0.72 : isTower ? 0.8 : 0.84)
            .setTint(0xcbd5e1)
            .setDepth(depth);
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, ruin] });
          if (d.withFire) {
            this.spawnCampfire(d.x + (isCastle ? 78 : 54), d.y + 10, true);
            if (isCastle) {
              this.spawnCampfire(d.x - 78, d.y + 10, true);
            }
          }
        }
      });
    }

    private buildTeamCamps(zones: readonly KingdomWarArenaZone[]): void {
      for (const z of zones) {
        const anchor = ARENA_CAMP_ANCHORS[z.slot];
        if (!anchor) continue;
        const depth = Math.round(anchor.y);
        const fKey = `faction_${z.factionColor}`;
        const campFrame = `camp_${z.factionColor}`;
        const flagFrame = `flag_${z.factionColor}`;

        // Ana askeri kışla binası (takım renginde Archery — kışla/talim alanı görünümü)
        if (this.hasAtlasFrame(fKey, 'archery')) {
          const bShadow = this.add
            .image(anchor.x, anchor.y + 8, 'world', 'shadow')
            .setScale(1.65, 0.72)
            .setAlpha(0.38)
            .setDepth(depth - 1);
          const archeryMain = this.add
            .image(anchor.x, anchor.y, fKey, 'archery')
            .setOrigin(0.5, 0.86)
            .setScale(0.72)
            .setFlipX(z.facingLeft)
            .setDepth(depth);
          this.cullables.push({ x: anchor.x, y: anchor.y, objects: [bShadow, archeryMain] });
        } else if (this.hasAtlasFrame('world', campFrame)) {
          const shadow = this.add
            .image(anchor.x, anchor.y + 6, 'world', 'shadow')
            .setScale(1.35, 0.6)
            .setAlpha(0.34)
            .setDepth(depth - 1);
          const house = this.add
            .image(anchor.x, anchor.y, 'world', campFrame)
            .setOrigin(0.5, 0.86)
            .setScale(0.76)
            .setFlipX(z.facingLeft)
            .setDepth(depth);
          this.cullables.push({ x: anchor.x, y: anchor.y, objects: [shadow, house] });
        }

        // Yan destek binaları: Askeri Kışla (Barracks) + Gözcü Kulesi (Watchtower)
        const isSouth = z.slot === 'south';
        const sideBldPos = isSouth
          ? { x: anchor.x - 116, y: anchor.y + 4 }
          : { x: anchor.x, y: anchor.y - 84 };
        const towerPos = isSouth
          ? { x: anchor.x + 116, y: anchor.y + 4 }
          : { x: anchor.x, y: anchor.y + 84 };

        if (this.hasAtlasFrame(fKey, 'barracks')) {
          const aDepth = Math.round(sideBldPos.y);
          const aShadow = this.add
            .image(sideBldPos.x, sideBldPos.y + 6, 'world', 'shadow')
            .setScale(1.25, 0.56)
            .setAlpha(0.32)
            .setDepth(aDepth - 1);
          const barracksSide = this.add
            .image(sideBldPos.x, sideBldPos.y, fKey, 'barracks')
            .setOrigin(0.5, 0.86)
            .setScale(0.58)
            .setFlipX(z.facingLeft)
            .setDepth(aDepth);
          this.cullables.push({
            x: sideBldPos.x,
            y: sideBldPos.y,
            objects: [aShadow, barracksSide],
          });
        }

        if (this.hasAtlasFrame(fKey, 'watchtower')) {
          const tDepth = Math.round(towerPos.y);
          const tShadow = this.add
            .image(towerPos.x, towerPos.y + 6, 'world', 'shadow')
            .setScale(1.1, 0.52)
            .setAlpha(0.34)
            .setDepth(tDepth - 1);
          const tower = this.add
            .image(towerPos.x, towerPos.y, fKey, 'watchtower')
            .setOrigin(0.5, 0.88)
            .setScale(0.58)
            .setFlipX(z.facingLeft)
            .setDepth(tDepth);
          this.cullables.push({ x: towerPos.x, y: towerPos.y, objects: [tShadow, tower] });
        }

        // Takım renginde rüzgarda dalgalanan ikiz kamp bayrak flamaları
        if (this.hasAtlasFrame('world', flagFrame)) {
          const flagPositions = isSouth
            ? [
                { x: anchor.x - 56, y: anchor.y - 34 },
                { x: anchor.x + 56, y: anchor.y - 34 },
              ]
            : [
                { x: anchor.x + (z.facingLeft ? -48 : 48), y: anchor.y - 38 },
                { x: anchor.x + (z.facingLeft ? -48 : 48), y: anchor.y + 12 },
              ];
          for (const fp of flagPositions) {
            const flag = this.add
              .image(fp.x, fp.y, 'world', flagFrame)
              .setDisplaySize(30, 36)
              .setOrigin(0.5, 0.2)
              .setDepth(depth + 6);
            this.swayingFlags.push(flag);
            this.cullables.push({ x: fp.x, y: fp.y, objects: [flag] });
          }
        }

        // Kamp ateşi (kampın yanında, bölge dışında)
        const fireOffsetX = isSouth ? 56 : z.facingLeft ? -40 : 40;
        const fireOffsetY = isSouth ? 10 : 30;
        this.spawnCampfire(anchor.x + fireOffsetX, anchor.y + fireOffsetY, true);
      }
    }

    private buildGhostPool(): void {
      for (let i = 0; i < 45; i += 1) {
        const ghost = this.add
          .image(0, 0, factionKey, 'warrior_idle_0')
          .setAlpha(0.45)
          .setTint(0xfef08a)
          .setDepth(3500)
          .setVisible(false);
        this.ghostPool.push(ghost);
      }
    }

    private hideGhosts(): void {
      if (this.ghostFadeTween) {
        this.ghostFadeTween.stop();
        this.ghostFadeTween = null;
      }
      for (const g of this.ghostPool) {
        g.setVisible(false);
      }
    }

    private showGhostPreview(
      unitType: KingdomWarUnitType,
      zone: KingdomWarArenaZone,
      anchorX: number,
      anchorY: number,
      autoFade: boolean,
    ): void {
      const count = this.latestPrivate?.unitCounts[unitType] ?? 0;
      if (count <= 0) {
        this.hideGhosts();
        return;
      }
      const positions = computeFormationGroupPositions(zone, count, anchorX, anchorY);
      const frame = getUnitInitialFrame(unitType);
      const originY = getUnitOriginY(unitType);

      if (this.ghostFadeTween) {
        this.ghostFadeTween.stop();
        this.ghostFadeTween = null;
      }

      const activeSprites: PhaserType.GameObjects.Image[] = [];
      for (let i = 0; i < this.ghostPool.length; i += 1) {
        const g = this.ghostPool[i]!;
        const pos = positions[i];
        if (pos) {
          g.setTexture(factionKey, frame)
            .setOrigin(0.5, originY)
            .setPosition(pos.x, pos.y)
            .setFlipX(zone.facingLeft)
            .setAlpha(autoFade ? 0.62 : 0.42)
            .setVisible(true);
          activeSprites.push(g);
        } else {
          g.setVisible(false);
        }
      }

      if (autoFade && activeSprites.length > 0) {
        this.ghostFadeTween = this.tweens.add({
          targets: activeSprites,
          alpha: 0,
          duration: 420,
          ease: 'Sine.easeOut',
          onComplete: () => {
            for (const s of activeSprites) {
              s.setVisible(false);
            }
            this.ghostFadeTween = null;
          },
        });
      }
    }

    private pulseOwnZoneWarning(): void {
      const zone = this.latestPrivate?.myZone;
      if (!zone || !this.ownZonePulseGraphics) return;
      const g = this.ownZonePulseGraphics;
      g.clear();
      g.lineStyle(7, 0xfef08a, 1);
      g.fillStyle(0xfef08a, 0.18);
      g.fillRoundedRect(zone.minX, zone.minY, zone.maxX - zone.minX, zone.maxY - zone.minY, 16);
      g.strokeRoundedRect(zone.minX, zone.minY, zone.maxX - zone.minX, zone.maxY - zone.minY, 16);
      g.setAlpha(1);
      this.tweens.killTweensOf(g);
      this.tweens.add({
        targets: g,
        alpha: 0,
        duration: 650,
        ease: 'Cubic.easeOut',
      });
    }

    private drawZones(pub: KingdomWarPublicState, priv: KingdomWarPrivateState | null): void {
      const arena = pub.arena;
      if (!arena || !this.zoneGraphics) return;

      const g = this.zoneGraphics;
      g.clear();
      const isBattlePhase = pub.phase === 'BATTLE';

      for (const z of arena.zones) {
        const isMine = z.playerId === callbacks.currentPlayerId && !priv?.isSpectator;
        const hex = FACTION_HEX[z.factionColor] ?? 0x38bdf8;
        const w = z.maxX - z.minX;
        const h = z.maxY - z.minY;

        if (isBattlePhase) {
          // Savaşta sis yok; tüm ordular net görünür, yalnızca hafif sınır çerçevesi kalır
          g.fillStyle(hex, isMine ? 0.07 : 0.04);
          g.lineStyle(2, hex, isMine ? 0.52 : 0.3);
          g.fillRoundedRect(z.minX, z.minY, w, h, 16);
          g.strokeRoundedRect(z.minX, z.minY, w, h, 16);
        } else if (isMine) {
          g.fillStyle(hex, 0.16);
          g.lineStyle(4, hex, 0.96);
          g.fillRoundedRect(z.minX, z.minY, w, h, 16);
          g.strokeRoundedRect(z.minX, z.minY, w, h, 16);
        } else {
          // Rakip bölgesi gizli (içinde asker görünmez)
          g.fillStyle(0x0b1224, 0.34);
          g.lineStyle(3, hex, 0.55);
          g.fillRoundedRect(z.minX, z.minY, w, h, 16);
          g.strokeRoundedRect(z.minX, z.minY, w, h, 16);
        }
      }

      if (!this.zonesBuilt) {
        this.zonesBuilt = true;
        this.buildTeamCamps(arena.zones);

        for (const z of arena.zones) {
          const isMine = z.playerId === callbacks.currentPlayerId;
          const cx = (z.minX + z.maxX) / 2;
          const labelY = z.minY + 22;
          const container = this.add.container(cx, labelY).setDepth(4200);
          const hex = FACTION_HEX[z.factionColor] ?? 0x38bdf8;

          const textObj = this.add
            .text(0, 0, '', {
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: '13px',
              fontStyle: 'bold',
              color: isMine ? '#fef08a' : '#e2e8f0',
              stroke: '#020617',
              strokeThickness: 3,
            })
            .setOrigin(0.5, 0.5)
            .setResolution(2);

          const bg = this.add.graphics();
          bg.fillStyle(0x090d1a, 0.84);
          bg.lineStyle(1.5, hex, isMine ? 0.95 : 0.6);
          bg.fillRoundedRect(-96, -13, 192, 26, 9);
          bg.strokeRoundedRect(-96, -13, 192, 26, 9);
          container.add(bg);
          container.add(textObj);

          this.zoneLabels.push({ playerId: z.playerId, container, textObj });
        }
      }

      const alliedSet = new Set(priv?.alliedPlayerIds ?? []);
      for (const entry of this.zoneLabels) {
        const player = pub.players.find((p) => p.id === entry.playerId);
        const isMine = entry.playerId === callbacks.currentPlayerId;
        const isAlly = alliedSet.has(entry.playerId);
        if (!player) continue;
        if (isBattlePhase) {
          if (player.isEliminated || player.aliveUnits <= 0) {
            entry.textObj.setText(`${player.nickname} · 💀 Elendi`);
          } else if (isMine) {
            entry.textObj.setText(`★ ${player.nickname} · ⚔️ ${player.aliveUnits}`);
          } else if (isAlly) {
            entry.textObj.setText(`🤝 ${player.nickname} · ⚔️ ${player.aliveUnits}`);
          } else {
            entry.textObj.setText(`${player.nickname} · ⚔️ ${player.aliveUnits}`);
          }
        } else if (player.isSpectator) {
          entry.textObj.setText(`${player.nickname} · İzleyici`);
        } else if (isMine) {
          entry.textObj.setText(
            player.formationReady ? '★ Senin Bölgen · ✓ Hazır' : '★ Senin Bölgen',
          );
        } else if (isAlly) {
          entry.textObj.setText(
            player.formationReady
              ? `🤝 ${player.nickname} · ✓ Hazır`
              : `🤝 ${player.nickname} · Müttefik`,
          );
        } else {
          entry.textObj.setText(
            player.formationReady ? `${player.nickname} · ✓ Hazır` : `${player.nickname} · Gizli`,
          );
        }
      }
    }

    private drawGroupFacings(
      pub: KingdomWarPublicState | null,
      priv: KingdomWarPrivateState | null,
    ): void {
      const g = this.facingGraphics;
      if (!g) return;
      g.clear();
      if (!pub || pub.phase !== 'FORMATION' || !priv || priv.isSpectator) return;

      for (const grp of priv.formationGroups ?? []) {
        const isSel =
          this.selectedGroupId !== null
            ? grp.id === this.selectedGroupId
            : this.selectedUnitType === grp.unitType;
        const rad = facingDirToRad(grp.facing);
        const ux = Math.cos(rad);
        const uy = Math.sin(rad);
        const px = -uy;
        const py = ux;
        const tipX = grp.x + ux * 46;
        const tipY = grp.y + uy * 46;
        const baseX = grp.x + ux * 28;
        const baseY = grp.y + uy * 28;
        const color = isSel ? 0xfef08a : 0x38bdf8;

        g.lineStyle(isSel ? 3 : 2, color, isSel ? 0.95 : 0.65);
        g.beginPath();
        g.moveTo(grp.x + ux * 16, grp.y + uy * 16);
        g.lineTo(tipX, tipY);
        g.strokePath();

        g.fillStyle(color, isSel ? 0.95 : 0.65);
        g.fillTriangle(tipX, tipY, baseX + px * 8, baseY + py * 8, baseX - px * 8, baseY - py * 8);
      }
    }

    private refreshSelectedTint(): void {
      const isBattlePhase = this.latestPublic?.phase === 'BATTLE';
      for (const visual of this.unitVisuals.values()) {
        const isMatched = this.selectedGroupId
          ? visual.groupId === this.selectedGroupId
          : Boolean(this.selectedUnitType && visual.unitType === this.selectedUnitType);
        if (!isBattlePhase && isMatched) {
          visual.sprite.setTint(0xfef9c3);
        } else if (visual.isElite) {
          visual.sprite.setTint(0xfef08a);
        } else {
          visual.sprite.clearTint();
        }
      }
    }

    private syncOwnArenaUnits(units: readonly KingdomWarArenaUnit[]): void {
      const liveIds = new Set<string>();
      for (const u of units) {
        liveIds.add(u.id);
        let visual = this.unitVisuals.get(u.id);
        if (!visual) {
          const shadow = this.add
            .image(u.x, u.y + 3, 'world', 'shadow')
            .setScale(0.76, 0.36)
            .setAlpha(0.36)
            .setDepth(Math.round(u.y) - 1);

          const isElite = Boolean(u.isElite);
          const idleKey = getUnitAnimKey(u.unitType, false, factionKey);
          const sprite = this.add
            .sprite(u.x, u.y, factionKey, getUnitInitialFrame(u.unitType))
            .setOrigin(0.5, getUnitOriginY(u.unitType))
            .setScale(isElite ? 1.13 : 1)
            .setFlipX(u.facingLeft)
            .setDepth(Math.round(u.y))
            .setData('debugTag', `arenaUnit:${u.id}:${u.unitType}${isElite ? ':elite' : ''}`);
          if (isElite) {
            sprite.setTint(0xfef08a);
          }
          this.safePlay(sprite, idleKey, false);

          visual = {
            id: u.id,
            ownerId: u.ownerId,
            factionColor: callbacks.factionColor,
            factionKey,
            unitType: u.unitType,
            groupId: u.groupId,
            isElite,
            sprite,
            shadow,
            targetX: u.x,
            targetY: u.y,
            facingLeft: u.facingLeft,
            hp: u.hp,
            maxHp: u.maxHp,
            battleState: 'idle',
            lastAttackSeq: 0,
            attackAnimUntilMs: 0,
            currentAnimKey: idleKey,
          };
          this.unitVisuals.set(u.id, visual);
        } else {
          visual.groupId = u.groupId;
          visual.targetX = u.x;
          visual.targetY = u.y;
          visual.facingLeft = u.facingLeft;
          visual.hp = u.hp;
          visual.maxHp = u.maxHp;
        }
      }

      for (const [id, visual] of this.unitVisuals.entries()) {
        if (!liveIds.has(id)) {
          visual.sprite.destroy();
          visual.shadow.destroy();
          this.unitVisuals.delete(id);
        }
      }

      this.refreshSelectedTint();
    }

    private spawnProjectileVisual(p: KingdomWarBattleProjectilePublic): void {
      if (!this.hasAtlasFrame('world', 'arrow')) return;
      const dist = Math.hypot(p.toX - p.fromX, p.toY - p.fromY);
      const durationMs = Phaser.Math.Clamp(Math.round(dist * 1.15), 210, 420);
      const arcHeight = Math.min(54, dist * 0.16);
      const initialAngle = Math.atan2(p.toY - p.fromY - arcHeight, p.toX - p.fromX);

      const sprite = this.add
        .image(p.fromX, p.fromY, 'world', 'arrow')
        .setScale(0.76)
        .setRotation(initialAngle)
        .setDepth(3900);

      this.flyingArrows.push({
        sprite,
        fromX: p.fromX,
        fromY: p.fromY,
        toX: p.toX,
        toY: p.toY,
        arcHeight,
        elapsedMs: 0,
        durationMs,
      });
    }

    private spawnDeathBurst(d: KingdomWarBattleDeathEvent): void {
      if (!this.hasAtlasFrame('world', 'dust_0')) return;
      const dust = this.add
        .sprite(d.x, d.y - 6, 'world', 'dust_0')
        .setOrigin(0.5, 0.72)
        .setScale(1.05)
        .setDepth(Math.round(d.y) + 8);
      if (this.anims.exists('kw_dust')) {
        dust.play('kw_dust');
        dust.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
          dust.destroy();
        });
      } else {
        this.tweens.add({
          targets: dust,
          alpha: 0,
          scale: 1.4,
          duration: 360,
          onComplete: () => dust.destroy(),
        });
      }
    }

    private spawnHealBurst(h: KingdomWarBattleHealEvent): void {
      const fxFactionKey = `faction_${h.factionColor}`;
      const animKey = `${fxFactionKey}_monk_heal_fx`;
      if (!this.hasAtlasFrame(fxFactionKey, 'monk_heal_fx_0')) return;
      const fx = this.add
        .sprite(h.x, h.y - 10, fxFactionKey, 'monk_heal_fx_0')
        .setOrigin(0.5, 0.72)
        .setScale(0.85)
        .setDepth(Math.round(h.y) + 10);
      if (this.anims.exists(animKey)) {
        fx.play(animKey);
        fx.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
          fx.destroy();
        });
      } else {
        this.tweens.add({
          targets: fx,
          alpha: 0,
          duration: 420,
          onComplete: () => fx.destroy(),
        });
      }
    }

    private syncBattleState(
      units: readonly KingdomWarBattleUnitPublic[],
      projectiles: readonly KingdomWarBattleProjectilePublic[],
      deaths: readonly KingdomWarBattleDeathEvent[],
      heals: readonly KingdomWarBattleHealEvent[] = [],
    ): void {
      const nowMs = this.time?.now ?? 0;
      const liveIds = new Set<string>();

      for (const u of units) {
        liveIds.add(u.id);
        const uFactionKey = `faction_${u.factionColor}`;
        let visual = this.unitVisuals.get(u.id);

        if (!visual) {
          const isElite = Boolean(u.isElite);
          const shadow = this.add
            .image(u.x, u.y + 3, 'world', 'shadow')
            .setScale(isElite ? 0.86 : 0.76, isElite ? 0.42 : 0.36)
            .setAlpha(0.36)
            .setDepth(Math.round(u.y) - 1);

          const idleKey = getUnitAnimKey(u.unitType, false, uFactionKey);
          const sprite = this.add
            .sprite(u.x, u.y, uFactionKey, getUnitInitialFrame(u.unitType))
            .setOrigin(0.5, getUnitOriginY(u.unitType))
            .setScale(isElite ? 1.14 : 1)
            .setFlipX(u.facingLeft)
            .setDepth(Math.round(u.y))
            .setData(
              'debugTag',
              `battleUnit:${u.id}:${u.unitType}:${u.factionColor}${isElite ? ':elite' : ''}`,
            );
          if (isElite) {
            sprite.setTint(0xfef08a);
          }
          this.safePlay(sprite, idleKey, false);

          visual = {
            id: u.id,
            ownerId: u.ownerId,
            factionColor: u.factionColor,
            factionKey: uFactionKey,
            unitType: u.unitType,
            groupId: u.groupId,
            isElite,
            sprite,
            shadow,
            targetX: u.x,
            targetY: u.y,
            facingLeft: u.facingLeft,
            hp: u.hp,
            maxHp: u.maxHp,
            battleState: u.state,
            lastAttackSeq: u.lastAttackSeq,
            attackAnimUntilMs: 0,
            currentAnimKey: idleKey,
          };
          this.unitVisuals.set(u.id, visual);
        } else {
          visual.targetX = u.x;
          visual.targetY = u.y;
          visual.facingLeft = u.facingLeft;
          visual.hp = u.hp;
          visual.maxHp = u.maxHp;
          visual.battleState = u.state;

          if (u.lastAttackSeq > visual.lastAttackSeq) {
            visual.lastAttackSeq = u.lastAttackSeq;
            const atkKey = getUnitAttackAnimKey(u.unitType, visual.factionKey, visual.isElite);
            visual.currentAnimKey = atkKey;
            visual.attackAnimUntilMs =
              nowMs + (u.unitType === 'monk' ? 780 : u.unitType === 'archer' ? 680 : 480);
            this.safePlay(visual.sprite, atkKey, false);
          }
        }
      }

      for (const [id, visual] of this.unitVisuals.entries()) {
        if (!liveIds.has(id)) {
          visual.sprite.destroy();
          visual.shadow.destroy();
          this.unitVisuals.delete(id);
        }
      }

      for (const p of projectiles) {
        if (!this.seenProjectileIds.has(p.id)) {
          this.seenProjectileIds.add(p.id);
          this.spawnProjectileVisual(p);
        }
      }
      if (this.seenProjectileIds.size > 300) {
        const keep = new Set(projectiles.map((p) => p.id));
        this.seenProjectileIds = keep;
      }

      for (const d of deaths) {
        if (!this.seenDeathIds.has(d.id)) {
          this.seenDeathIds.add(d.id);
          this.spawnDeathBurst(d);
        }
      }
      if (this.seenDeathIds.size > 300) {
        const keep = new Set(deaths.map((d) => d.id));
        this.seenDeathIds = keep;
      }

      for (const h of heals) {
        if (!this.seenHealIds.has(h.id)) {
          this.seenHealIds.add(h.id);
          this.spawnHealBurst(h);
        }
      }
      if (this.seenHealIds.size > 200) {
        const keep = new Set(heals.map((h) => h.id));
        this.seenHealIds = keep;
      }
    }

    private applyState(pub: KingdomWarPublicState, priv: KingdomWarPrivateState | null): void {
      const enteringBattle = pub.phase === 'BATTLE' && this.lastSyncedPhase !== 'BATTLE';
      this.lastSyncedPhase = pub.phase;
      this.drawZones(pub, priv);
      this.drawGroupFacings(pub, priv);

      if (pub.phase === 'BATTLE' && pub.battle) {
        if (enteringBattle) {
          this.hideGhosts();
          this.selectedUnitType = null;
          this.selectedGroupId = null;
          if (!this.hasUserMovedCamera) {
            this.centerCameraSmooth();
          }
        }
        this.syncBattleState(
          pub.battle.units,
          pub.battle.projectiles,
          pub.battle.recentDeaths,
          pub.battle.recentHeals ?? [],
        );
      } else {
        this.hpBarGraphics?.clear();
        this.syncOwnArenaUnits(priv?.arenaUnits ?? []);
      }
    }

    private getMinZoom(viewW = this.scale.width, viewH = this.scale.height): number {
      return computeCoverMinZoom(
        viewW || 800,
        viewH || 450,
        KINGDOM_WAR_ARENA_WIDTH,
        KINGDOM_WAR_ARENA_HEIGHT,
        MIN_ZOOM,
      );
    }

    private ensureCanvasFillsHost(): void {
      const canvas = this.game.canvas;
      if (!canvas) return;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.margin = '0';
    }

    private syncCameraAfterResize(width: number, height: number): void {
      const cam = this.cameras?.main;
      if (!cam) return;
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      const prevCenterX =
        cam.worldView.width > 0 ? cam.worldView.centerX : KINGDOM_WAR_ARENA_WIDTH / 2;
      const prevCenterY =
        cam.worldView.height > 0 ? cam.worldView.centerY : KINGDOM_WAR_ARENA_HEIGHT / 2;

      this.ensureCanvasFillsHost();
      cam.setViewport(0, 0, w, h);
      cam.setBounds(0, 0, KINGDOM_WAR_ARENA_WIDTH, KINGDOM_WAR_ARENA_HEIGHT);

      const minZoom = this.getMinZoom(w, h);
      if (!this.hasUserMovedCamera) {
        this.centerCameraImmediate();
      } else {
        const nextZoom = Phaser.Math.Clamp(cam.zoom, minZoom, Math.max(minZoom, MAX_ZOOM));
        cam.setZoom(nextZoom);
        cam.centerOn(prevCenterX, prevCenterY);
      }

      if (callbacks.debugMode && callbacks.onDebugInspect) {
        callbacks.onDebugInspect(
          buildDebugSceneSnapshot({
            scene: this,
            factionKey,
            atlasUrl: this.loadedFactionUrl,
            worldUrl: this.loadedWorldUrl,
            tapWorld: null,
          }),
        );
      }
    }

    private handleViewportResize(width: number, height: number): void {
      const w = Math.max(1, Math.round(width));
      const h = Math.max(1, Math.round(height));
      if (Math.round(this.scale.width) !== w || Math.round(this.scale.height) !== h) {
        this.scale.resize(w, h);
      }
      this.syncCameraAfterResize(w, h);
    }

    private setupCameraAndInput(): void {
      const cam = this.cameras.main;
      this.ensureCanvasFillsHost();
      cam.setViewport(0, 0, this.scale.width || 800, this.scale.height || 450);
      cam.setBounds(0, 0, KINGDOM_WAR_ARENA_WIDTH, KINGDOM_WAR_ARENA_HEIGHT);

      const canvas = this.game.canvas;
      if (canvas) {
        this.cleanupGestures = attachCanvasCameraGestures({
          canvas,
          getScaleSize: () => ({ width: this.scale.width, height: this.scale.height }),
          camera: cam,
          getMinZoom: () => this.getMinZoom(),
          maxZoom: MAX_ZOOM,
          onDragOrZoomStart: () => {
            this.hasUserMovedCamera = true;
            this.hideGhosts();
          },
          onMouseHover: (canvasX, canvasY) => {
            if (
              this.latestPublic?.phase !== 'FORMATION' ||
              !this.selectedUnitType ||
              !this.latestPrivate ||
              this.latestPrivate.isSpectator ||
              !this.latestPrivate.myZone
            ) {
              return;
            }
            const worldPt = cam.getWorldPoint(canvasX, canvasY);
            if (isPointInArenaZone(this.latestPrivate.myZone, worldPt.x, worldPt.y)) {
              this.showGhostPreview(
                this.selectedUnitType,
                this.latestPrivate.myZone,
                worldPt.x,
                worldPt.y,
                false,
              );
            } else {
              this.hideGhosts();
            }
          },
          onTap: (canvasX, canvasY) => {
            const worldPt = cam.getWorldPoint(canvasX, canvasY);
            if (callbacks.debugMode && callbacks.onDebugInspect) {
              callbacks.onDebugInspect(
                buildDebugSceneSnapshot({
                  scene: this,
                  factionKey,
                  atlasUrl: this.loadedFactionUrl,
                  worldUrl: this.loadedWorldUrl,
                  tapWorld: { x: worldPt.x, y: worldPt.y },
                }),
              );
              if (this.debugInspectOnly) {
                return;
              }
            }

            // BATTLE fazında rakip askere veya rakip bölgeye dokunarak hızlı hedef seç (müttefik hariç)
            if (this.latestPublic?.phase === 'BATTLE') {
              if (!callbacks.onSelectBattleTarget) return;
              const alliedSet = new Set(this.latestPrivate?.alliedPlayerIds ?? []);
              let closestEnemyId: string | null = null;
              let closestDist = 56;
              for (const visual of this.unitVisuals.values()) {
                if (visual.ownerId === callbacks.currentPlayerId || alliedSet.has(visual.ownerId)) {
                  continue;
                }
                const d = Math.hypot(visual.sprite.x - worldPt.x, visual.sprite.y - worldPt.y);
                if (d < closestDist) {
                  closestDist = d;
                  closestEnemyId = visual.ownerId;
                }
              }
              if (!closestEnemyId && this.latestPublic.arena) {
                for (const z of this.latestPublic.arena.zones) {
                  if (z.playerId === callbacks.currentPlayerId || alliedSet.has(z.playerId)) {
                    continue;
                  }
                  if (isPointInArenaZone(z, worldPt.x, worldPt.y)) {
                    closestEnemyId = z.playerId;
                    break;
                  }
                }
              }
              if (closestEnemyId) {
                callbacks.onSelectBattleTarget(closestEnemyId);
              } else if (
                callbacks.onMoveBattleGroup &&
                worldPt.x >= 278 &&
                worldPt.x <= 1642 &&
                worldPt.y >= 264 &&
                worldPt.y <= 1144
              ) {
                callbacks.onMoveBattleGroup(Math.round(worldPt.x), Math.round(worldPt.y));
              }
              return;
            }

            const priv = this.latestPrivate;
            const activeGroup = this.selectedGroupId
              ? priv?.formationGroups?.find((g) => g.id === this.selectedGroupId)
              : undefined;
            const activeUnitType = activeGroup?.unitType ?? this.selectedUnitType;
            if (!priv || priv.isSpectator || !priv.myZone || !activeUnitType) {
              return;
            }
            if ((priv.unitCounts[activeUnitType] ?? 0) <= 0) {
              return;
            }

            if (!isPointInArenaZone(priv.myZone, worldPt.x, worldPt.y)) {
              this.hideGhosts();
              this.pulseOwnZoneWarning();
              callbacks.onOutOfZoneTap();
              return;
            }

            // Kısa hayalet önizleme göster ve sunucuya grup yerleşim komutu gönder
            this.showGhostPreview(activeUnitType, priv.myZone, worldPt.x, worldPt.y, true);
            callbacks.onPlaceGroup(
              activeUnitType,
              Math.round(worldPt.x),
              Math.round(worldPt.y),
              activeGroup?.id,
            );
          },
        });
      }

      const teardown = () => {
        if (this.cleanupGestures) {
          this.cleanupGestures();
          this.cleanupGestures = null;
        }
      };
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, teardown);
      this.events.once(Phaser.Scenes.Events.DESTROY, teardown);

      this.scale.on('resize', (gameSize: PhaserType.Structs.Size) => {
        this.syncCameraAfterResize(gameSize.width, gameSize.height);
      });
    }

    private computeFocusTarget(): { x: number; y: number; zoom: number } {
      const w = this.scale.width || 800;
      const h = this.scale.height || 450;
      const minZoom = this.getMinZoom(w, h);
      const isCompactPhone = w < 1024 || h < 520;
      const isBattlePhase = this.latestPublic?.phase === 'BATTLE';
      const zone = this.latestPrivate?.myZone;
      if (!isBattlePhase && zone && !this.latestPrivate?.isSpectator) {
        // Kendi bölgesi ile merkez toprak meydan arası dengeli bakış
        const zcx = (zone.minX + zone.maxX) / 2;
        const zcy = (zone.minY + zone.maxY) / 2;
        const focusX = zcx * 0.72 + (KINGDOM_WAR_ARENA_WIDTH / 2) * 0.28;
        const focusY = zcy * 0.8 + (KINGDOM_WAR_ARENA_HEIGHT / 2) * 0.2;
        const fitW = w / (isCompactPhone ? 1420 : 1220);
        const fitH = h / (isCompactPhone ? 960 : 880);
        const upper = Math.max(minZoom, isCompactPhone ? 0.76 : 0.96);
        return {
          x: focusX,
          y: focusY,
          zoom: Phaser.Math.Clamp(Math.min(fitW, fitH), minZoom, upper),
        };
      }
      // Savaş aşamasında veya izleyicide tüm savaş meydanını gösteren geniş kadraj
      const fitW = w / (isCompactPhone ? 1680 : 1760);
      const fitH = h / (isCompactPhone ? 1140 : 1220);
      return {
        x: KINGDOM_WAR_ARENA_WIDTH / 2,
        y: KINGDOM_WAR_ARENA_HEIGHT / 2,
        zoom: Phaser.Math.Clamp(Math.min(fitW, fitH), minZoom, Math.max(minZoom, 0.88)),
      };
    }

    private centerCameraImmediate(): void {
      const cam = this.cameras.main;
      const target = this.computeFocusTarget();
      cam.setZoom(target.zoom);
      cam.centerOn(target.x, target.y);
    }

    private centerCameraSmooth(): void {
      const cam = this.cameras.main;
      const target = this.computeFocusTarget();
      cam.pan(target.x, target.y, 280, 'Sine.easeOut');
      cam.zoomTo(target.zoom, 280, 'Sine.easeOut');
    }

    override update(_time: number, delta: number): void {
      const dtSec = Math.min(delta, 100) / 1000;

      this.waterPhase += dtSec;
      if (this.waterBg) {
        this.waterBg.tilePositionX = Math.sin(this.waterPhase * 0.55) * 6;
        this.waterBg.tilePositionY = Math.cos(this.waterPhase * 0.4) * 4;
      }

      // Takım kamp bayrakları hafif rüzgar salınımı
      this.swayingFlags.forEach((flag, idx) => {
        flag.rotation = Math.sin(this.waterPhase * 2.3 + idx * 1.1) * 0.09;
      });

      // Arena bulutlarının yavaş süzülüşü
      for (const c of this.driftingClouds) {
        c.sprite.x += c.speed * dtSec;
        if (c.sprite.x > KINGDOM_WAR_ARENA_WIDTH + 180) {
          c.sprite.x = -180;
        }
      }

      const cam = this.cameras.main;
      const uiScale = Phaser.Math.Clamp(1 / Math.sqrt(cam.zoom), 0.9, 1.38);
      for (const entry of this.zoneLabels) {
        entry.container.setScale(uiScale);
      }
      for (const tLabel of this.terrainLabels) {
        tLabel.setScale(uiScale);
      }

      const view = cam.worldView;
      const left = view.x - CULL_MARGIN_PX;
      const right = view.right + CULL_MARGIN_PX;
      const top = view.y - CULL_MARGIN_PX;
      const bottom = view.bottom + CULL_MARGIN_PX;

      for (const entry of this.cullables) {
        const visible = entry.x >= left && entry.x <= right && entry.y >= top && entry.y <= bottom;
        for (const obj of entry.objects) {
          if (obj.visible !== visible) {
            obj.setVisible(visible);
          }
        }
      }

      const isBattlePhase = this.latestPublic?.phase === 'BATTLE';
      const nowMs = this.time?.now ?? 0;
      const hpGfx = this.hpBarGraphics;
      if (hpGfx) {
        hpGfx.clear();
      }

      const lerpAlpha = 1 - Math.exp(-delta * (isBattlePhase ? 0.011 : 0.014));
      for (const visual of this.unitVisuals.values()) {
        const dx = visual.targetX - visual.sprite.x;
        const dy = visual.targetY - visual.sprite.y;
        const dist = Math.hypot(dx, dy);
        const moving = dist > 4;

        const nx = moving
          ? Phaser.Math.Linear(visual.sprite.x, visual.targetX, lerpAlpha)
          : visual.targetX;
        const ny = moving
          ? Phaser.Math.Linear(visual.sprite.y, visual.targetY, lerpAlpha)
          : visual.targetY;
        const depth = Math.round(ny);

        visual.sprite.setPosition(nx, ny);
        visual.sprite.setFlipX(
          isBattlePhase ? visual.facingLeft : moving ? dx < 0 : visual.facingLeft,
        );
        visual.sprite.setDepth(depth);

        visual.shadow.setPosition(nx, ny + 3);
        visual.shadow.setDepth(depth - 1);

        if (nowMs >= visual.attackAnimUntilMs) {
          const isVisuallyMoving = isBattlePhase
            ? visual.battleState === 'moving' || moving
            : moving;
          const nextAnim = getUnitAnimKey(visual.unitType, isVisuallyMoving, visual.factionKey);
          if (visual.currentAnimKey !== nextAnim) {
            visual.currentAnimKey = nextAnim;
            this.safePlay(visual.sprite, nextAnim, true);
          }
        }

        const inView = nx >= left && nx <= right && ny >= top && ny <= bottom;
        visual.sprite.setVisible(inView);
        visual.shadow.setVisible(inView);

        // Savaş aşamasında ekrandaki her birim için tek Graphics üstünde yüksek performanslı can çubuğu
        if (isBattlePhase && inView && hpGfx && visual.maxHp > 0) {
          const ratio = Math.max(0, Math.min(1, visual.hp / visual.maxHp));
          const barW = 28;
          const barH = 4;
          const bx = nx - barW / 2;
          const by = ny - (visual.unitType === 'lancer' ? 42 : 36);
          const teamHex = FACTION_HEX[visual.factionColor] ?? 0x38bdf8;
          const fillHex = ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444;

          hpGfx.fillStyle(0x020617, 0.85);
          hpGfx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
          hpGfx.fillStyle(fillHex, 0.96);
          hpGfx.fillRect(bx, by, Math.max(1, Math.round(barW * ratio)), barH);
          // Takım rengi ince sol uç işaretçisi + Elit altın üst taç noktası
          hpGfx.fillStyle(teamHex, 1);
          hpGfx.fillRect(bx - 3, by - 1, 2, barH + 2);
          if (visual.isElite) {
            hpGfx.fillStyle(0xfbbf24, 1);
            hpGfx.fillRect(bx + barW + 1, by - 1, 3, barH + 2);
          }
        }
      }

      // Uçan ok animasyonlarını parabolik yay ile güncelle
      for (let i = this.flyingArrows.length - 1; i >= 0; i -= 1) {
        const arrow = this.flyingArrows[i]!;
        arrow.elapsedMs += delta;
        const t = Math.min(1, arrow.elapsedMs / arrow.durationMs);
        const prevT = Math.max(0, t - 0.05);

        const curX = Phaser.Math.Linear(arrow.fromX, arrow.toX, t);
        const curY =
          Phaser.Math.Linear(arrow.fromY, arrow.toY, t) - 4 * arrow.arcHeight * t * (1 - t);
        const prevX = Phaser.Math.Linear(arrow.fromX, arrow.toX, prevT);
        const prevY =
          Phaser.Math.Linear(arrow.fromY, arrow.toY, prevT) -
          4 * arrow.arcHeight * prevT * (1 - prevT);

        arrow.sprite.setPosition(curX, curY);
        if (t > 0.02) {
          arrow.sprite.setRotation(Math.atan2(curY - prevY, curX - prevX));
        }
        if (t >= 0.85) {
          arrow.sprite.setAlpha((1 - t) / 0.15);
        }
        if (t >= 1) {
          arrow.sprite.destroy();
          this.flyingArrows.splice(i, 1);
        }
      }
    }
  };
}
