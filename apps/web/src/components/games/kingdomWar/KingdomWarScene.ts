import {
  KINGDOM_WAR_BARRACKS_LEVELS,
  KINGDOM_WAR_BARRACKS_MAX_LEVEL,
  KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL,
  KINGDOM_WAR_ECONOMY_BUILDING_SPECS,
  KINGDOM_WAR_EXPANSION_ZONES,
  KINGDOM_WAR_EXPANSION_ZONE_IDS,
  KINGDOM_WAR_MAP_HEIGHT,
  KINGDOM_WAR_MAP_WIDTH,
  KINGDOM_WAR_TECH_IDS,
  KINGDOM_WAR_TECH_SPECS,
  KINGDOM_WAR_TILE_SIZE,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_TOWN_HALL_MAX_LEVEL,
  type KingdomWarBuildingKind,
  type KingdomWarExpansionZoneId,
  type KingdomWarFactionColor,
  type KingdomWarPrivateState,
  type KingdomWarResourceKind,
  type KingdomWarResourceNode,
  type KingdomWarSoldierPublic,
  type KingdomWarUnitType,
  type KingdomWarVillagerPublic,
  type KingdomWarVillagerTask,
} from '@parti/shared';
import type PhaserType from 'phaser';
import {
  REQUIRED_FACTION_ANIMS,
  REQUIRED_WORLD_ANIMS,
  getFactionAtlasUrls,
  getWorldAtlasUrls,
} from './atlasSpec';
import { attachCanvasCameraGestures } from './cameraGestures';
import { computeCoverMinZoom } from './cameraViewport';
import { buildDebugSceneSnapshot } from './debugInspector';
import type { DebugSceneSnapshot } from './debugTypes';

export interface KingdomWarSceneCallbacks {
  factionColor: KingdomWarFactionColor;
  debugMode?: boolean;
  getInitialState: () => KingdomWarPrivateState | null;
  onSelectVillager: (villagerId: string | null) => void;
  onAssignVillager: (villagerId: string, task: KingdomWarVillagerTask, nodeId?: string) => void;
  onOpenBarracks: () => void;
  onOpenTownHall: () => void;
  onOpenEconomy: (focus?: 'farm' | 'warehouse') => void;
  onOpenBlacksmith: () => void;
  onOpenZones: (focus?: KingdomWarExpansionZoneId) => void;
  onOpenScout: () => void;
  onDebugInspect?: (snapshot: DebugSceneSnapshot) => void;
  onReady: () => void;
}

export interface KingdomWarSceneHandle {
  syncState: (state: KingdomWarPrivateState) => void;
  setSelectedVillager: (villagerId: string | null) => void;
  setDebugInspectOnly: (enabled: boolean) => void;
  resizeViewport: (width: number, height: number) => void;
  centerOnCastle: () => void;
  focusPoint: (worldX: number, worldY: number) => void;
  adjustZoom: (delta: number) => void;
}

interface VillagerVisual {
  id: string;
  sprite: PhaserType.GameObjects.Sprite;
  shadow: PhaserType.GameObjects.Image;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  lastActivity: KingdomWarVillagerPublic['activity'];
  lastCarrying: KingdomWarResourceKind | null;
  currentAnimKey: string;
}

interface SoldierVisual {
  id: string;
  unitType: KingdomWarUnitType;
  isElite: boolean;
  sprite: PhaserType.GameObjects.Sprite;
  shadow: PhaserType.GameObjects.Image;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  activity: KingdomWarSoldierPublic['activity'];
  currentAnimKey: string;
  drillCooldownMs: number;
  drillElapsedMs: number;
  isDrilling: boolean;
}

interface BuildingProgressOverlay {
  container: PhaserType.GameObjects.Container;
  fillBar: PhaserType.GameObjects.Rectangle;
  icon: PhaserType.GameObjects.Image;
  label: PhaserType.GameObjects.Text;
}

interface CullableEntry {
  x: number;
  y: number;
  objects: Array<PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite>;
}

interface ResourceHitTarget {
  id: string;
  task: Exclude<KingdomWarVillagerTask, 'idle'>;
  x: number;
  y: number;
  radius: number;
  target: PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite;
  tint: number;
  depleted: boolean;
}

interface ResourceNodeVisual {
  id: string;
  kind: KingdomWarResourceKind;
  main: PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite;
  shadow: PhaserType.GameObjects.Image;
  sparkle?: PhaserType.GameObjects.Sprite;
  depletedApplied: boolean;
}

interface ZoneMarkerVisual {
  id: KingdomWarExpansionZoneId;
  x: number;
  y: number;
  container: PhaserType.GameObjects.Container;
  unlocked: boolean;
}

interface CloudEntry {
  sprite: PhaserType.GameObjects.Image;
  speed: number;
}

const ISLAND_COL_MIN = 3;
const ISLAND_COL_MAX = 32;
const ISLAND_ROW_MIN = 2;
const ISLAND_ROW_MAX = 21;

const PLATEAU_COL_MIN = 25;
const PLATEAU_COL_MAX = 31;
const PLATEAU_ROW_MIN = 3;
const PLATEAU_ROW_MAX = 7;

const MIN_ZOOM = 0.38;
const MAX_ZOOM = 1.65;
const CULL_MARGIN_PX = 260;
const BAR_FILL_MAX_W = 86;

const DECOR_BUSHES: ReadonlyArray<{ x: number; y: number }> = [
  { x: 268, y: 236 },
  { x: 740, y: 256 },
  { x: 1180, y: 274 },
  { x: 1410, y: 340 },
  { x: 290, y: 950 },
  { x: 350, y: 1290 },
  { x: 1240, y: 1280 },
  { x: 1960, y: 760 },
  { x: 1980, y: 1180 },
  { x: 1740, y: 1290 },
];

const DECOR_ROCKS: ReadonlyArray<{ x: number; y: number; frame: string }> = [
  { x: 276, y: 640, frame: 'rock_1' },
  { x: 670, y: 430, frame: 'rock_2' },
  { x: 1240, y: 470, frame: 'rock_3' },
  { x: 1960, y: 620, frame: 'rock_2' },
  { x: 1980, y: 960, frame: 'rock_1' },
  { x: 560, y: 980, frame: 'rock_3' },
  { x: 1210, y: 1160, frame: 'rock_1' },
  { x: 1620, y: 1260, frame: 'rock_2' },
];

const DECOR_STUMPS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 610, y: 370 },
  { x: 600, y: 590 },
  { x: 430, y: 840 },
];

const WATER_ROCK_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 108, y: 260 },
  { x: 116, y: 720 },
  { x: 124, y: 1180 },
  { x: 640, y: 68 },
  { x: 1480, y: 72 },
  { x: 2180, y: 310 },
  { x: 2200, y: 820 },
  { x: 2170, y: 1260 },
  { x: 760, y: 1468 },
  { x: 1580, y: 1464 },
];

function buildAnimFrames(prefix: string, count: number): Array<{ key: string; frame: string }> {
  const frames: Array<{ key: string; frame: string }> = [];
  for (let i = 0; i < count; i += 1) {
    frames.push({ key: '', frame: `${prefix}_${i}` });
  }
  return frames;
}

function pickVillagerAnimKey(v: KingdomWarVillagerPublic, factionKey: string): string {
  if (v.activity === 'idle') {
    return `${factionKey}_pawn_idle`;
  }
  if (v.activity === 'working') {
    if (v.task === 'wood') return `${factionKey}_pawn_chop`;
    if (v.task === 'gold') return `${factionKey}_pawn_mine`;
    if (v.task === 'food') return `${factionKey}_pawn_harvest`;
    return `${factionKey}_pawn_idle`;
  }
  if (v.activity === 'returning') {
    if (v.carrying === 'wood') return `${factionKey}_pawn_run_wood`;
    if (v.carrying === 'gold') return `${factionKey}_pawn_run_gold`;
    if (v.carrying === 'food') return `${factionKey}_pawn_run_meat`;
    return `${factionKey}_pawn_run`;
  }
  if (v.task === 'wood') return `${factionKey}_pawn_run_axe`;
  if (v.task === 'gold') return `${factionKey}_pawn_run_pickaxe`;
  if (v.task === 'food') return `${factionKey}_pawn_run_knife`;
  return `${factionKey}_pawn_run`;
}

function pickSoldierAnimKey(s: KingdomWarSoldierPublic, factionKey: string): string {
  if (s.unitType === 'shieldbearer') {
    return `${factionKey}_${s.activity === 'moving' ? 'warrior_run' : 'warrior_guard'}`;
  }
  if (s.unitType === 'monk') {
    return `${factionKey}_monk_${s.activity === 'moving' ? 'run' : 'idle'}`;
  }
  const base =
    s.unitType === 'infantry' ? 'warrior' : s.unitType === 'archer' ? 'archer' : 'lancer';
  return `${factionKey}_${base}_${s.activity === 'moving' ? 'run' : 'idle'}`;
}

function pickSoldierDrillAnimKey(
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

function getSoldierInitialFrame(unitType: KingdomWarUnitType): string {
  if (unitType === 'shieldbearer') return 'warrior_guard_0';
  if (unitType === 'monk') return 'monk_idle_0';
  if (unitType === 'infantry') return 'warrior_idle_0';
  if (unitType === 'archer') return 'archer_idle_0';
  return 'lancer_idle_0';
}

function getSoldierOriginY(unitType: KingdomWarUnitType): number {
  return unitType === 'lancer' ? 0.62 : 0.71;
}

export function createKingdomWarSceneClass(
  Phaser: typeof PhaserType,
  callbacks: KingdomWarSceneCallbacks,
  onHandleReady: (handle: KingdomWarSceneHandle) => void,
) {
  const factionKey = `faction_${callbacks.factionColor}`;

  return class KingdomWarPhaserScene extends Phaser.Scene {
    private waterBg: PhaserType.GameObjects.TileSprite | null = null;
    private waterPhase = 0;
    private cullables: CullableEntry[] = [];
    private clouds: CloudEntry[] = [];
    private villagers = new Map<string, VillagerVisual>();
    private soldiers = new Map<string, SoldierVisual>();
    private selectionAura: PhaserType.GameObjects.Sprite | null = null;
    private townHallSprite: PhaserType.GameObjects.Image | null = null;
    private barracksSprite: PhaserType.GameObjects.Image | null = null;
    private farmSprite: PhaserType.GameObjects.Image | null = null;
    private warehouseSprite: PhaserType.GameObjects.Image | null = null;
    private blacksmithSprite: PhaserType.GameObjects.Image | null = null;
    private watchtowerSprite: PhaserType.GameObjects.Image | null = null;
    private barracksActiveGlow: PhaserType.GameObjects.Sprite | null = null;
    private barracksFlag: PhaserType.GameObjects.Image | null = null;
    private townHallLabelContainer: PhaserType.GameObjects.Container | null = null;
    private townHallLabelText: PhaserType.GameObjects.Text | null = null;
    private barracksLabelContainer: PhaserType.GameObjects.Container | null = null;
    private barracksLabelText: PhaserType.GameObjects.Text | null = null;
    private farmLabelContainer: PhaserType.GameObjects.Container | null = null;
    private farmLabelText: PhaserType.GameObjects.Text | null = null;
    private warehouseLabelContainer: PhaserType.GameObjects.Container | null = null;
    private warehouseLabelText: PhaserType.GameObjects.Text | null = null;
    private blacksmithLabelContainer: PhaserType.GameObjects.Container | null = null;
    private blacksmithLabelText: PhaserType.GameObjects.Text | null = null;
    private watchtowerLabelContainer: PhaserType.GameObjects.Container | null = null;
    private upgradeArrows: Array<{
      kind: 'town_hall' | 'barracks' | 'farm' | 'warehouse' | 'blacksmith';
      container: PhaserType.GameObjects.Container;
      baseY: number;
    }> = [];
    private townHallProgress: BuildingProgressOverlay | null = null;
    private barracksProgress: BuildingProgressOverlay | null = null;
    private farmProgress: BuildingProgressOverlay | null = null;
    private warehouseProgress: BuildingProgressOverlay | null = null;
    private blacksmithProgress: BuildingProgressOverlay | null = null;
    private selectedVillagerId: string | null = null;
    private pendingState: KingdomWarPrivateState | null = null;
    private worldBuilt = false;
    private townHallPos = { x: 960, y: 680 };
    private barracksPos = { x: 1520, y: 660 };
    private farmPos = { x: 680, y: 920 };
    private warehousePos = { x: 760, y: 520 };
    private blacksmithPos = { x: 1240, y: 500 };
    private watchtowerPos = { x: 450, y: 920 };
    private dropOffPos = { x: 960, y: 668 };
    private floatIconPool: PhaserType.GameObjects.Image[] = [];
    private resourceTargets: ResourceHitTarget[] = [];
    private resourceNodeVisuals = new Map<string, ResourceNodeVisual>();
    private zoneMarkers = new Map<KingdomWarExpansionZoneId, ZoneMarkerVisual>();
    private initialNodesRendered = false;
    private cleanupGestures: (() => void) | null = null;
    private hasUserMovedCamera = false;
    private debugInspectOnly = false;
    private loadedWorldUrl = '';
    private loadedFactionUrl = '';

    constructor() {
      super({ key: 'KingdomWarScene' });
    }

    preload(): void {
      const worldUrls = getWorldAtlasUrls();
      const factionUrls = getFactionAtlasUrls(callbacks.factionColor);
      this.loadedWorldUrl = worldUrls.json;
      this.loadedFactionUrl = factionUrls.json;

      if (callbacks.debugMode) {
        this.load.on('loaderror', (file: { key?: string; src?: string }) => {
          console.error('[KingdomWar loaderror]', file?.key, file?.src);
        });
      }

      if (!this.textures.exists('world')) {
        this.load.atlas('world', worldUrls.png, worldUrls.json);
      }
      if (!this.textures.exists(factionKey)) {
        this.load.atlas(factionKey, factionUrls.png, factionUrls.json);
      }
    }

    create(): void {
      this.createAnimations();
      this.buildTerrainAndWater();
      this.buildClouds();
      this.buildSelectionAura();
      this.buildFloatIconPool();
      this.setupCameraAndInput();

      const initial = this.pendingState ?? callbacks.getInitialState();
      if (initial) {
        this.applyState(initial);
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
        syncState: (state) => {
          this.pendingState = state;
          if (this.scene && this.scene.isActive()) {
            this.applyState(state);
          }
        },
        setSelectedVillager: (villagerId) => {
          this.selectedVillagerId = villagerId;
        },
        setDebugInspectOnly: (enabled) => {
          this.debugInspectOnly = enabled;
        },
        resizeViewport: (width, height) => {
          if (this.scene && this.scene.isActive()) {
            this.handleViewportResize(width, height);
          }
        },
        centerOnCastle: () => {
          this.hasUserMovedCamera = false;
          this.centerCameraSmooth();
        },
        focusPoint: (worldX, worldY) => {
          const cam = this.cameras?.main;
          if (!cam) return;
          this.hasUserMovedCamera = true;
          cam.pan(worldX, worldY, 450, 'Sine.easeInOut');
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
          console.error(`[KingdomWar] Eksik atlas karesi: ${atlasKey}/${f.frame} (${key})`);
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
      for (const spec of REQUIRED_WORLD_ANIMS) {
        this.ensureAnim(
          `kw_${spec.prefix}`,
          'world',
          spec.prefix,
          spec.count,
          spec.frameRate,
          spec.repeat ?? -1,
        );
      }

      for (const spec of REQUIRED_FACTION_ANIMS) {
        this.ensureAnim(
          `${factionKey}_${spec.prefix}`,
          factionKey,
          spec.prefix,
          spec.count,
          spec.frameRate,
          spec.repeat ?? -1,
        );
      }
    }

    private buildTerrainAndWater(): void {
      this.waterBg = this.add
        .tileSprite(0, 0, KINGDOM_WAR_MAP_WIDTH, KINGDOM_WAR_MAP_HEIGHT, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0)
        .setData('debugTag', 'water_bg');

      let foamIdx = 0;
      const addFoam = (col: number, row: number) => {
        const x = col * KINGDOM_WAR_TILE_SIZE + KINGDOM_WAR_TILE_SIZE / 2;
        const y = row * KINGDOM_WAR_TILE_SIZE + KINGDOM_WAR_TILE_SIZE / 2;
        const foam = this.add.sprite(x, y, 'world', 'water_foam_0').setDepth(3).setAlpha(0.92);
        foam.play({ key: 'kw_water_foam', startFrame: foamIdx % 16 });
        foamIdx += 3;
        this.cullables.push({ x, y, objects: [foam] });
      };

      for (let c = ISLAND_COL_MIN; c <= ISLAND_COL_MAX; c += 1) {
        addFoam(c, ISLAND_ROW_MIN);
        addFoam(c, ISLAND_ROW_MAX);
      }
      for (let r = ISLAND_ROW_MIN + 1; r <= ISLAND_ROW_MAX - 1; r += 1) {
        addFoam(ISLAND_COL_MIN, r);
        addFoam(ISLAND_COL_MAX, r);
      }

      WATER_ROCK_SPOTS.forEach((spot, idx) => {
        const rock = this.add
          .sprite(spot.x, spot.y, 'world', 'water_rock_0')
          .setDepth(4)
          .setScale(1.15);
        rock.play({ key: 'kw_water_rock', startFrame: (idx * 5) % 16 });
        this.cullables.push({ x: spot.x, y: spot.y, objects: [rock] });
      });

      for (let r = ISLAND_ROW_MIN; r <= ISLAND_ROW_MAX; r += 1) {
        for (let c = ISLAND_COL_MIN; c <= ISLAND_COL_MAX; c += 1) {
          const tileCol = c === ISLAND_COL_MIN ? 0 : c === ISLAND_COL_MAX ? 2 : 1;
          const tileRow = r === ISLAND_ROW_MIN ? 0 : r === ISLAND_ROW_MAX ? 2 : 1;
          const x = c * KINGDOM_WAR_TILE_SIZE;
          const y = r * KINGDOM_WAR_TILE_SIZE;
          const img = this.add
            .image(x, y, 'world', `tile_c${tileCol}_r${tileRow}`)
            .setOrigin(0, 0)
            .setDepth(5)
            .setData('debugTag', `tile:${c},${r}`);
          this.cullables.push({
            x: x + KINGDOM_WAR_TILE_SIZE / 2,
            y: y + KINGDOM_WAR_TILE_SIZE / 2,
            objects: [img],
          });
        }
      }

      for (let r = PLATEAU_ROW_MIN; r <= PLATEAU_ROW_MAX; r += 1) {
        for (let c = PLATEAU_COL_MIN; c <= PLATEAU_COL_MAX; c += 1) {
          const tileCol = c === PLATEAU_COL_MIN ? 5 : c === PLATEAU_COL_MAX ? 7 : 6;
          const tileRow = r === PLATEAU_ROW_MIN ? 0 : r === PLATEAU_ROW_MAX ? 2 : 1;
          const x = c * KINGDOM_WAR_TILE_SIZE;
          const y = r * KINGDOM_WAR_TILE_SIZE;
          const img = this.add
            .image(x, y, 'world', `tile_c${tileCol}_r${tileRow}`)
            .setOrigin(0, 0)
            .setDepth(8)
            .setData('debugTag', `tile:plateau:${c},${r}`);
          this.cullables.push({
            x: x + KINGDOM_WAR_TILE_SIZE / 2,
            y: y + KINGDOM_WAR_TILE_SIZE / 2,
            objects: [img],
          });
        }
      }

      const cliffRow = PLATEAU_ROW_MAX + 1;
      for (let c = PLATEAU_COL_MIN; c <= PLATEAU_COL_MAX; c += 1) {
        const tileCol = c === PLATEAU_COL_MIN ? 5 : c === PLATEAU_COL_MAX ? 7 : 6;
        const x = c * KINGDOM_WAR_TILE_SIZE;
        const y = cliffRow * KINGDOM_WAR_TILE_SIZE;
        const cliff = this.add
          .image(x, y, 'world', `tile_c${tileCol}_r3`)
          .setOrigin(0, 0)
          .setDepth(8)
          .setData('debugTag', `tile:cliff:${c}`);
        this.cullables.push({
          x: x + KINGDOM_WAR_TILE_SIZE / 2,
          y: y + KINGDOM_WAR_TILE_SIZE / 2,
          objects: [cliff],
        });
      }

      DECOR_BUSHES.forEach((b, idx) => {
        const shadow = this.add
          .image(b.x, b.y + 4, 'world', 'shadow')
          .setScale(0.75, 0.36)
          .setAlpha(0.28)
          .setDepth(Math.round(b.y) - 1);
        const bush = this.add
          .sprite(b.x, b.y, 'world', 'bush1_0')
          .setOrigin(0.5, 0.72)
          .setDepth(Math.round(b.y));
        bush.play({ key: 'kw_bush1', startFrame: (idx * 2) % 8 });
        this.cullables.push({ x: b.x, y: b.y, objects: [shadow, bush] });
      });

      DECOR_ROCKS.forEach((r) => {
        const shadow = this.add
          .image(r.x, r.y + 3, 'world', 'shadow')
          .setScale(0.62, 0.3)
          .setAlpha(0.26)
          .setDepth(Math.round(r.y) - 1);
        const rock = this.add
          .image(r.x, r.y, 'world', r.frame)
          .setOrigin(0.5, 0.65)
          .setDepth(Math.round(r.y));
        this.cullables.push({ x: r.x, y: r.y, objects: [shadow, rock] });
      });

      DECOR_STUMPS.forEach((s) => {
        const shadow = this.add
          .image(s.x, s.y + 3, 'world', 'shadow')
          .setScale(0.6, 0.32)
          .setAlpha(0.26)
          .setDepth(Math.round(s.y) - 1);
        const stump = this.add
          .image(s.x, s.y, 'world', 'stump_1')
          .setOrigin(0.5, 0.86)
          .setDepth(Math.round(s.y));
        this.cullables.push({ x: s.x, y: s.y, objects: [shadow, stump] });
      });
    }

    private createBuildingLabel(
      x: number,
      y: number,
      text: string,
      borderColor: number,
      withFlag = false,
    ): { container: PhaserType.GameObjects.Container; textObj: PhaserType.GameObjects.Text } {
      const container = this.add.container(x, y).setDepth(4200);

      const textObj = this.add
        .text(withFlag ? 10 : 0, 0, text, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fefce8',
          stroke: '#020617',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setResolution(2);

      const padX = withFlag ? 24 : 14;
      const bgW = Math.max(108, textObj.width + padX * 2);
      const bgH = 28;
      const bg = this.add.graphics();
      bg.fillStyle(0x090d1a, 0.88);
      bg.lineStyle(2, borderColor, 0.9);
      bg.fillRoundedRect(-bgW / 2, -bgH / 2, bgW, bgH, 10);
      bg.strokeRoundedRect(-bgW / 2, -bgH / 2, bgW, bgH, 10);
      container.add(bg);

      if (withFlag && this.hasAtlasFrame(factionKey, 'faction_flag')) {
        const flag = this.add
          .image(-bgW / 2 + 14, 1, factionKey, 'faction_flag')
          .setDisplaySize(22, 26)
          .setOrigin(0.5, 0.5)
          .setData('debugTag', 'barracks:flag');
        container.add(flag);
        this.barracksFlag = flag;
      }

      container.add(textObj);
      return { container, textObj };
    }

    private createUpgradeArrow(
      kind: 'town_hall' | 'barracks' | 'farm' | 'warehouse' | 'blacksmith',
      x: number,
      y: number,
    ): void {
      const container = this.add
        .container(x, y)
        .setDepth(4280)
        .setVisible(false)
        .setData('debugTag', `upgradeArrow:${kind}`);
      const bg = this.add.graphics();
      bg.fillStyle(0x10b981, 0.96);
      bg.lineStyle(2, 0xfef08a, 1);
      bg.fillCircle(0, 0, 14);
      bg.strokeCircle(0, 0, 14);
      const arrowTxt = this.add
        .text(0, -1, '⬆', {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#022c22',
        })
        .setOrigin(0.5, 0.5)
        .setResolution(2);
      container.add([bg, arrowTxt]);
      this.upgradeArrows.push({ kind, container, baseY: y });
    }

    private createBuildingProgressOverlay(
      x: number,
      y: number,
      fillColor: number,
      debugPrefix: string,
    ): BuildingProgressOverlay {
      const container = this.add
        .container(x, y)
        .setDepth(4250)
        .setVisible(false)
        .setData('debugTag', `${debugPrefix}:progress`);

      const bg = this.add.graphics();
      bg.fillStyle(0x090d1a, 0.9);
      bg.lineStyle(1.5, fillColor, 0.85);
      bg.fillRoundedRect(-68, -14, 136, 28, 9);
      bg.strokeRoundedRect(-68, -14, 136, 28, 9);
      container.add(bg);

      const icon = this.add
        .image(-48, 0, factionKey, 'warrior_idle_0')
        .setDisplaySize(28, 28)
        .setOrigin(0.5, 0.5)
        .setData('debugTag', 'icon');
      container.add(icon);

      const track = this.add.rectangle(-28, 4, BAR_FILL_MAX_W, 7, 0x1e293b, 1).setOrigin(0, 0.5);
      container.add(track);

      const fillBar = this.add.rectangle(-28, 4, 2, 7, fillColor, 1).setOrigin(0, 0.5);
      container.add(fillBar);

      const label = this.add
        .text(-28, -6, '', {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#fef3c7',
        })
        .setOrigin(0, 0.5)
        .setResolution(2);
      container.add(label);

      return { container, fillBar, icon, label };
    }

    private buildBarracksTrainingYard(bx: number, by: number): void {
      // Talim meydanı sınır çerçevesi (Kışla konumuna göre göreceli — 100 askere kadar saf alanı,
      // Mızraklı'nın 150px dikey mızrağına çakışacak kenar ekipmanı konulmaz)
      const yardGfx = this.add.graphics().setDepth(9);
      yardGfx.fillStyle(0x785a32, 0.14);
      yardGfx.lineStyle(2, 0xfef08a, 0.28);
      yardGfx.fillRoundedRect(bx - 214, by + 150, 500, 430, 18);
      yardGfx.strokeRoundedRect(bx - 214, by + 150, 500, 430, 18);
    }

    private addResourceNodeVisual(node: KingdomWarResourceNode, idx: number): void {
      if (this.resourceNodeVisuals.has(node.id)) return;
      const depth = Math.round(node.y);
      if (node.kind === 'wood') {
        const isTall = node.variant % 2 === 0;
        const shadow = this.add
          .image(node.x, node.y + 4, 'world', 'shadow')
          .setScale(isTall ? 1.3 : 1.05, 0.58)
          .setAlpha(0.34)
          .setDepth(depth - 1);

        const tree = this.add
          .sprite(node.x, node.y, 'world', isTall ? 'tree1_0' : 'tree3_0')
          .setOrigin(0.5, 0.87)
          .setDepth(depth);
        tree.play({
          key: isTall ? 'kw_tree1' : 'kw_tree3',
          startFrame: (idx * 3) % 8,
        });

        this.resourceTargets.push({
          id: node.id,
          task: 'wood',
          x: node.x,
          y: node.y - 44,
          radius: 74,
          target: tree,
          tint: 0x86efac,
          depleted: node.depleted,
        });
        this.resourceNodeVisuals.set(node.id, {
          id: node.id,
          kind: 'wood',
          main: tree,
          shadow,
          depletedApplied: false,
        });
        this.cullables.push({ x: node.x, y: node.y, objects: [shadow, tree] });
      } else if (node.kind === 'gold') {
        const stoneFrame = `gold_stone_${(node.variant % 3) + 1}`;
        const shadow = this.add
          .image(node.x, node.y + 6, 'world', 'shadow')
          .setScale(1.05, 0.5)
          .setAlpha(0.32)
          .setDepth(depth - 1);

        const stone = this.add
          .image(node.x, node.y, 'world', stoneFrame)
          .setOrigin(0.5, 0.65)
          .setScale(1.35)
          .setDepth(depth);

        const sparkle = this.add
          .sprite(node.x, node.y - 2, 'world', 'gold_hl_0')
          .setOrigin(0.5, 0.65)
          .setScale(1.2)
          .setAlpha(0.75)
          .setDepth(depth + 1);
        sparkle.play({ key: 'kw_gold_hl', startFrame: (idx * 2) % 6 });

        this.resourceTargets.push({
          id: node.id,
          task: 'gold',
          x: node.x,
          y: node.y - 10,
          radius: 64,
          target: stone,
          tint: 0xfef08a,
          depleted: node.depleted,
        });
        this.resourceNodeVisuals.set(node.id, {
          id: node.id,
          kind: 'gold',
          main: stone,
          shadow,
          sparkle,
          depletedApplied: false,
        });
        this.cullables.push({ x: node.x, y: node.y, objects: [shadow, stone, sparkle] });
      } else {
        const shadow = this.add
          .image(node.x, node.y + 4, 'world', 'shadow')
          .setScale(0.78, 0.4)
          .setAlpha(0.3)
          .setDepth(depth - 1);

        const sheep = this.add
          .sprite(node.x, node.y, 'world', 'sheep_grass_0')
          .setOrigin(0.5, 0.66)
          .setScale(1.15)
          .setFlipX(idx % 2 === 1)
          .setDepth(depth);
        sheep.play({
          key: idx % 2 === 0 ? 'kw_sheep_grass' : 'kw_sheep_idle',
          startFrame: (idx * 3) % 6,
        });

        this.resourceTargets.push({
          id: node.id,
          task: 'food',
          x: node.x,
          y: node.y - 6,
          radius: 58,
          target: sheep,
          tint: 0xfda4af,
          depleted: node.depleted,
        });
        this.resourceNodeVisuals.set(node.id, {
          id: node.id,
          kind: 'food',
          main: sheep,
          shadow,
          depletedApplied: false,
        });
        this.cullables.push({ x: node.x, y: node.y, objects: [shadow, sheep] });
      }
    }

    private syncResourceNodesAndZones(state: KingdomWarPrivateState): void {
      state.resourceNodes.forEach((node, idx) => {
        const isNewlyAdded = !this.resourceNodeVisuals.has(node.id);
        if (isNewlyAdded) {
          this.addResourceNodeVisual(node, idx);
        }
        const visual = this.resourceNodeVisuals.get(node.id);
        if (!visual) return;

        if (isNewlyAdded && this.initialNodesRendered) {
          const targetScaleX = visual.main.scaleX;
          const targetScaleY = visual.main.scaleY;
          visual.main.setScale(targetScaleX * 0.2, targetScaleY * 0.2);
          this.tweens.add({
            targets: visual.main,
            scaleX: targetScaleX,
            scaleY: targetScaleY,
            duration: 380,
            ease: 'Back.easeOut',
          });
          const pulseColor =
            visual.kind === 'wood' ? 0x86efac : visual.kind === 'gold' ? 0xfef08a : 0xfda4af;
          this.pulseTint(visual.main, pulseColor);
        }

        const targetEntry = this.resourceTargets.find((t) => t.id === node.id);
        if (targetEntry) {
          targetEntry.depleted = node.depleted;
        }

        if (node.depleted && !visual.depletedApplied) {
          visual.depletedApplied = true;
          if (visual.kind === 'wood') {
            if (visual.main instanceof Phaser.GameObjects.Sprite) {
              visual.main.anims.stop();
            }
            visual.main.setTexture('world', 'stump_1').setOrigin(0.5, 0.86).setAlpha(0.8);
            visual.shadow.setScale(0.6, 0.32).setAlpha(0.24);
          } else if (visual.kind === 'gold') {
            visual.main.setAlpha(0.32).setTint(0x64748b);
            visual.shadow.setAlpha(0.16);
            if (visual.sparkle) {
              visual.sparkle.anims.stop();
              visual.sparkle.setAlpha(0);
            }
          } else {
            if (visual.main instanceof Phaser.GameObjects.Sprite) {
              visual.main.anims.stop();
            }
            visual.main.setAlpha(0.18).setTint(0x94a3b8);
            visual.shadow.setAlpha(0.12);
          }
        }
      });

      const unlockedSet = new Set(
        (state.expansionZones ?? []).filter((z) => z.unlocked).map((z) => z.id),
      );
      for (const marker of this.zoneMarkers.values()) {
        const isUnlocked = unlockedSet.has(marker.id);
        marker.unlocked = isUnlocked;
        marker.container.setVisible(!isUnlocked);
      }
      this.initialNodesRendered = true;
    }

    private buildZoneMarkers(): void {
      for (const zoneId of KINGDOM_WAR_EXPANSION_ZONE_IDS) {
        const spec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
        const border =
          spec.resourceKind === 'wood'
            ? 0x34d399
            : spec.resourceKind === 'gold'
              ? 0xfbbf24
              : 0xfb7185;
        const { container } = this.createBuildingLabel(
          spec.markerX,
          spec.markerY,
          `🔒 ${spec.name}`,
          border,
          false,
        );
        container.setDepth(4150).setData('debugTag', `zone:${zoneId}`);
        this.zoneMarkers.set(zoneId, {
          id: zoneId,
          x: spec.markerX,
          y: spec.markerY,
          container,
          unlocked: false,
        });
      }
    }

    private buildWorldEntities(state: KingdomWarPrivateState): void {
      if (this.worldBuilt) return;
      this.worldBuilt = true;

      for (const b of state.buildings) {
        const isCastle = b.kind === 'town_hall';
        const isBarracks = b.kind === 'barracks';
        const frame =
          b.kind === 'town_hall'
            ? 'castle'
            : b.kind === 'barracks'
              ? 'barracks'
              : b.kind === 'farm'
                ? 'house_farm'
                : b.kind === 'warehouse'
                  ? 'house_warehouse'
                  : b.kind === 'watchtower'
                    ? 'watchtower'
                    : 'house_blacksmith';
        const footY = isCastle
          ? b.y + 52
          : isBarracks || b.kind === 'watchtower'
            ? b.y + 42
            : b.y + 34;

        if (b.kind === 'town_hall') {
          this.townHallPos = { x: b.x, y: b.y };
          this.dropOffPos = { x: b.x, y: b.y - 12 };
        } else if (b.kind === 'barracks') {
          this.barracksPos = { x: b.x, y: b.y };
        } else if (b.kind === 'farm') {
          this.farmPos = { x: b.x, y: b.y };
        } else if (b.kind === 'warehouse') {
          this.warehousePos = { x: b.x, y: b.y };
        } else if (b.kind === 'blacksmith') {
          this.blacksmithPos = { x: b.x, y: b.y };
        } else if (b.kind === 'watchtower') {
          this.watchtowerPos = { x: b.x, y: b.y };
        }

        const shadow = this.add
          .image(b.x, footY + 6, 'world', 'shadow')
          .setScale(
            isCastle ? 3.5 : isBarracks ? 2.1 : 1.5,
            isCastle ? 1.25 : isBarracks ? 0.95 : 0.72,
          )
          .setAlpha(0.36)
          .setDepth(Math.round(footY) - 1);

        const building = this.add
          .image(b.x, footY, factionKey, frame)
          .setOrigin(0.5, 0.9)
          .setDepth(Math.round(footY))
          .setData('debugTag', `building:${b.kind}`);

        if (isCastle) {
          this.townHallSprite = building;

          const { container, textObj } = this.createBuildingLabel(
            b.x,
            footY - 196,
            `👑 Yönetim Binası · Sv.${state.townHallLevel}`,
            0xfbbf24,
            false,
          );
          container.setData('debugTag', 'label:town_hall');
          this.townHallLabelContainer = container;
          this.townHallLabelText = textObj;
          this.createUpgradeArrow('town_hall', b.x + 114, footY - 208);
          this.townHallProgress = this.createBuildingProgressOverlay(
            b.x,
            footY - 160,
            0x34d399,
            'town_hall',
          );
        } else if (isBarracks) {
          this.barracksSprite = building;

          const glow = this.add
            .sprite(b.x, footY - 8, 'world', 'gold_hl_0')
            .setOrigin(0.5, 0.65)
            .setScale(1.8)
            .setAlpha(0.85)
            .setDepth(Math.round(footY) + 1)
            .setVisible(false)
            .setData('debugTag', 'barracks:glow');
          glow.play('kw_gold_hl');
          this.barracksActiveGlow = glow;

          const { container, textObj } = this.createBuildingLabel(
            b.x,
            footY - 172,
            `⚔️ Kışla · Sv.${state.barracksLevel}`,
            0x38bdf8,
            true,
          );
          container.setData('debugTag', 'label:barracks');
          this.barracksLabelContainer = container;
          this.barracksLabelText = textObj;
          this.createUpgradeArrow('barracks', b.x + 86, footY - 184);
          this.barracksProgress = this.createBuildingProgressOverlay(
            b.x,
            footY - 136,
            0xf59e0b,
            'barracks',
          );

          this.buildBarracksTrainingYard(b.x, b.y);
        } else if (b.kind === 'farm') {
          this.farmSprite = building;
          const { container, textObj } = this.createBuildingLabel(
            b.x,
            footY - 138,
            state.farmLevel > 0 ? `🌾 Çiftlik · Sv.${state.farmLevel}` : '🌾 Çiftlik (İnşa Et)',
            0x4ade80,
            false,
          );
          container.setData('debugTag', 'label:farm');
          this.farmLabelContainer = container;
          this.farmLabelText = textObj;
          this.createUpgradeArrow('farm', b.x + 82, footY - 150);
          this.farmProgress = this.createBuildingProgressOverlay(
            b.x,
            footY - 104,
            0x4ade80,
            'farm',
          );
        } else if (b.kind === 'warehouse') {
          this.warehouseSprite = building;
          const { container, textObj } = this.createBuildingLabel(
            b.x,
            footY - 138,
            state.warehouseLevel > 0 ? `📦 Depo · Sv.${state.warehouseLevel}` : '📦 Depo (İnşa Et)',
            0x38bdf8,
            false,
          );
          container.setData('debugTag', 'label:warehouse');
          this.warehouseLabelContainer = container;
          this.warehouseLabelText = textObj;
          this.createUpgradeArrow('warehouse', b.x + 76, footY - 150);
          this.warehouseProgress = this.createBuildingProgressOverlay(
            b.x,
            footY - 104,
            0x38bdf8,
            'warehouse',
          );
        } else if (b.kind === 'blacksmith') {
          this.blacksmithSprite = building;
          const { container, textObj } = this.createBuildingLabel(
            b.x,
            footY - 138,
            `⚒️ Demirci · ${state.researchedTechs.length}/${state.maxTechPicks}`,
            0xf97316,
            false,
          );
          container.setData('debugTag', 'label:blacksmith');
          this.blacksmithLabelContainer = container;
          this.blacksmithLabelText = textObj;
          this.createUpgradeArrow('blacksmith', b.x + 82, footY - 150);
          this.blacksmithProgress = this.createBuildingProgressOverlay(
            b.x,
            footY - 104,
            0xf97316,
            'blacksmith',
          );
        } else if (b.kind === 'watchtower') {
          this.watchtowerSprite = building;
          const { container } = this.createBuildingLabel(
            b.x,
            footY - 182,
            '🔭 Gözcü Kulesi',
            0xa78bfa,
            false,
          );
          container.setData('debugTag', 'label:watchtower');
          this.watchtowerLabelContainer = container;
        }

        this.cullables.push({ x: b.x, y: footY, objects: [shadow, building] });
      }

      this.buildZoneMarkers();
      this.syncResourceNodesAndZones(state);

      // İlk harita varlıkları sunucu koordinatlarıyla kurulunca kamera kullanıcı kaydırmadıysa tekrar ortalanır
      if (!this.hasUserMovedCamera) {
        this.centerCameraImmediate();
      }
    }

    private buildClouds(): void {
      const specs = [
        { x: 340, y: 210, frame: 'cloud_1', speed: 8, scale: 0.78, alpha: 0.2 },
        { x: 1480, y: 270, frame: 'cloud_2', speed: 11, scale: 0.85, alpha: 0.18 },
        { x: 960, y: 1220, frame: 'cloud_2', speed: 7, scale: 0.8, alpha: 0.16 },
      ];
      for (const spec of specs) {
        const sprite = this.add
          .image(spec.x, spec.y, 'world', spec.frame)
          .setScale(spec.scale)
          .setAlpha(spec.alpha)
          .setDepth(5000);
        this.clouds.push({ sprite, speed: spec.speed });
      }
    }

    private buildSelectionAura(): void {
      this.selectionAura = this.add
        .sprite(0, 0, 'world', 'gold_hl_0')
        .setOrigin(0.5, 0.62)
        .setScale(1.35)
        .setAlpha(0.92)
        .setVisible(false);
      this.selectionAura.play('kw_gold_hl');
    }

    private buildFloatIconPool(): void {
      for (let i = 0; i < 12; i += 1) {
        const icon = this.add
          .image(0, 0, 'world', 'icon_wood')
          .setScale(0.7)
          .setDepth(4500)
          .setVisible(false);
        this.floatIconPool.push(icon);
      }
    }

    private spawnDropOffFloatIcon(kind: KingdomWarResourceKind): void {
      const icon = this.floatIconPool.find((img) => !img.visible);
      if (!icon) return;
      const frame = kind === 'wood' ? 'icon_wood' : kind === 'gold' ? 'icon_gold' : 'icon_meat';
      const jitterX = (Math.random() - 0.5) * 34;
      icon
        .setFrame(frame)
        .setPosition(this.dropOffPos.x + jitterX, this.dropOffPos.y)
        .setAlpha(1)
        .setScale(0.75)
        .setVisible(true);

      this.tweens.add({
        targets: icon,
        y: this.dropOffPos.y - 44,
        alpha: 0,
        duration: 850,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          icon.setVisible(false);
        },
      });
    }

    private pulseTint(
      target: PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite,
      tint: number,
    ): void {
      target.setTint(tint);
      this.time.delayedCall(220, () => {
        if (target.scene) {
          target.clearTint();
        }
      });
    }

    private updateBuildingOverlays(state: KingdomWarPrivateState): void {
      if (this.townHallLabelText) {
        this.townHallLabelText.setText(`👑 Yönetim Binası · Sv.${state.townHallLevel}`);
      }
      if (this.barracksLabelText) {
        this.barracksLabelText.setText(`⚔️ Kışla · Sv.${state.barracksLevel}`);
      }

      if (this.farmSprite) {
        this.farmSprite.setAlpha(state.farmLevel > 0 ? 1 : 0.48);
      }
      if (this.farmLabelText) {
        this.farmLabelText.setText(
          state.farmLevel > 0 ? `🌾 Çiftlik · Sv.${state.farmLevel}` : '🌾 Çiftlik (İnşa Et)',
        );
      }

      if (this.warehouseSprite) {
        this.warehouseSprite.setAlpha(state.warehouseLevel > 0 ? 1 : 0.48);
      }
      if (this.warehouseLabelText) {
        this.warehouseLabelText.setText(
          state.warehouseLevel > 0 ? `📦 Depo · Sv.${state.warehouseLevel}` : '📦 Depo (İnşa Et)',
        );
      }

      if (this.blacksmithLabelText) {
        this.blacksmithLabelText.setText(
          `⚒️ Demirci · ${state.researchedTechs.length}/${state.maxTechPicks}`,
        );
      }

      // Çiftlik & Depo inşaat ilerleme çubuğu
      if (this.farmProgress) {
        if (state.economyBuild && state.economyBuild.kind === 'farm') {
          const eb = state.economyBuild;
          const ratio = Phaser.Math.Clamp((eb.totalMs - eb.remainingMs) / eb.totalMs, 0.04, 1);
          const sec = Math.ceil(eb.remainingMs / 1000);
          this.farmProgress.icon.setTexture(factionKey, 'house_farm').setDisplaySize(22, 26);
          this.farmProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.farmProgress.label.setText(`Sv.${eb.targetLevel} · ${sec}s`);
          this.farmProgress.container.setVisible(true);
        } else {
          this.farmProgress.container.setVisible(false);
        }
      }

      if (this.warehouseProgress) {
        if (state.economyBuild && state.economyBuild.kind === 'warehouse') {
          const eb = state.economyBuild;
          const ratio = Phaser.Math.Clamp((eb.totalMs - eb.remainingMs) / eb.totalMs, 0.04, 1);
          const sec = Math.ceil(eb.remainingMs / 1000);
          this.warehouseProgress.icon
            .setTexture(factionKey, 'house_warehouse')
            .setDisplaySize(22, 26);
          this.warehouseProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.warehouseProgress.label.setText(`Sv.${eb.targetLevel} · ${sec}s`);
          this.warehouseProgress.container.setVisible(true);
        } else {
          this.warehouseProgress.container.setVisible(false);
        }
      }

      if (this.blacksmithProgress) {
        if (state.activeTechResearch) {
          const tr = state.activeTechResearch;
          const ratio = Phaser.Math.Clamp((tr.totalMs - tr.remainingMs) / tr.totalMs, 0.04, 1);
          const sec = Math.ceil(tr.remainingMs / 1000);
          const shortName = KINGDOM_WAR_TECH_SPECS[tr.techId].name.split(' ')[0] ?? 'Ar-Ge';
          this.blacksmithProgress.icon
            .setTexture(factionKey, 'house_blacksmith')
            .setDisplaySize(22, 26);
          this.blacksmithProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.blacksmithProgress.label.setText(`${shortName} · ${sec}s`);
          this.blacksmithProgress.container.setVisible(true);
        } else {
          this.blacksmithProgress.container.setVisible(false);
        }
      }

      if (this.barracksActiveGlow) {
        this.barracksActiveGlow.setVisible(
          state.barracksQueue.length > 0 || state.barracksUpgrade !== null,
        );
      }

      // Kışla üstü yükseltme veya üretim ilerleme çubuğu
      if (this.barracksProgress) {
        if (state.barracksUpgrade) {
          const bu = state.barracksUpgrade;
          const ratio = Phaser.Math.Clamp((bu.totalMs - bu.remainingMs) / bu.totalMs, 0.04, 1);
          const sec = Math.ceil(bu.remainingMs / 1000);
          this.barracksProgress.icon.setTexture(factionKey, 'barracks').setDisplaySize(22, 26);
          this.barracksProgress.fillBar.setFillStyle(0x38bdf8, 1);
          this.barracksProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.barracksProgress.label.setText(`⬆ Sv.${bu.targetLevel} · ${sec}s`);
          this.barracksProgress.container.setVisible(true);
        } else {
          const head = state.barracksQueue[0];
          if (head) {
            const ratio = Phaser.Math.Clamp(
              (head.totalMs - head.remainingMs) / head.totalMs,
              0.04,
              1,
            );
            const sec = Math.ceil(head.remainingMs / 1000);
            const unitName =
              head.unitType === 'infantry'
                ? 'Piyade'
                : head.unitType === 'archer'
                  ? 'Okçu'
                  : head.unitType === 'lancer'
                    ? 'Mızraklı'
                    : head.unitType === 'shieldbearer'
                      ? 'Kalkanlı'
                      : 'Keşiş';
            const prefix = head.isElite ? '⭐ ' : '';
            this.barracksProgress.icon
              .setTexture(factionKey, getSoldierInitialFrame(head.unitType))
              .setDisplaySize(
                head.unitType === 'lancer' ? 18 : 28,
                head.unitType === 'lancer' ? 32 : 28,
              );
            this.barracksProgress.fillBar.setFillStyle(0xf59e0b, 1);
            this.barracksProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
            this.barracksProgress.label.setText(`${prefix}${unitName} · ${sec}s`);
            this.barracksProgress.container.setVisible(true);
          } else {
            this.barracksProgress.container.setVisible(false);
          }
        }
      }

      // Yapılabilecek yükseltme / inşaat / araştırma varken bina üzerinde ok işareti (⬆) göster
      const canUpgradeTownHall =
        !state.townHallUpgrade &&
        state.townHallLevel < KINGDOM_WAR_TOWN_HALL_MAX_LEVEL &&
        (() => {
          const next = KINGDOM_WAR_TOWN_HALL_LEVELS[(state.townHallLevel + 1) as 2 | 3 | 4];
          return (
            state.resources.wood >= next.upgradeWoodCost &&
            state.resources.gold >= next.upgradeGoldCost
          );
        })();
      const canUpgradeBarracks =
        !state.barracksUpgrade &&
        state.barracksLevel < KINGDOM_WAR_BARRACKS_MAX_LEVEL &&
        (() => {
          const next = KINGDOM_WAR_BARRACKS_LEVELS[(state.barracksLevel + 1) as 2 | 3];
          return (
            state.townHallLevel >= next.requiredTownHall &&
            state.resources.wood >= next.upgradeWoodCost &&
            state.resources.gold >= next.upgradeGoldCost
          );
        })();
      const canBuildFarm =
        !state.economyBuild &&
        state.farmLevel < KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL &&
        (() => {
          const next =
            KINGDOM_WAR_ECONOMY_BUILDING_SPECS.farm.levels[(state.farmLevel + 1) as 1 | 2 | 3];
          return (
            state.townHallLevel >= next.requiredTownHall &&
            state.resources.wood >= next.woodCost &&
            state.resources.gold >= next.goldCost
          );
        })();
      const canBuildWarehouse =
        !state.economyBuild &&
        state.warehouseLevel < KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL &&
        (() => {
          const next =
            KINGDOM_WAR_ECONOMY_BUILDING_SPECS.warehouse.levels[
              (state.warehouseLevel + 1) as 1 | 2 | 3
            ];
          return (
            state.townHallLevel >= next.requiredTownHall &&
            state.resources.wood >= next.woodCost &&
            state.resources.gold >= next.goldCost
          );
        })();
      const canResearchAnyTech =
        !state.activeTechResearch &&
        state.researchedTechs.length < state.maxTechPicks &&
        KINGDOM_WAR_TECH_IDS.some((tid) => {
          if (state.researchedTechs.includes(tid)) return false;
          const spec = KINGDOM_WAR_TECH_SPECS[tid];
          if (state.townHallLevel < spec.requiredTownHall) return false;
          if (spec.prerequisite && !state.researchedTechs.includes(spec.prerequisite)) return false;
          return (
            state.resources.wood >= spec.woodCost &&
            state.resources.gold >= spec.goldCost &&
            state.resources.food >= spec.foodCost
          );
        });

      const arrowReadyMap: Record<
        'town_hall' | 'barracks' | 'farm' | 'warehouse' | 'blacksmith',
        boolean
      > = {
        town_hall: canUpgradeTownHall,
        barracks: canUpgradeBarracks,
        farm: canBuildFarm,
        warehouse: canBuildWarehouse,
        blacksmith: canResearchAnyTech,
      };
      for (const arrow of this.upgradeArrows) {
        arrow.container.setVisible(arrowReadyMap[arrow.kind]);
      }

      // Yönetim Binası üstü yükseltme veya köylü eğitim çubuğu
      if (this.townHallProgress) {
        if (state.townHallUpgrade) {
          const u = state.townHallUpgrade;
          const ratio = Phaser.Math.Clamp((u.totalMs - u.remainingMs) / u.totalMs, 0.04, 1);
          const sec = Math.ceil(u.remainingMs / 1000);
          this.townHallProgress.icon.setTexture(factionKey, 'castle').setDisplaySize(26, 22);
          this.townHallProgress.fillBar.setFillStyle(0x34d399, 1);
          this.townHallProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.townHallProgress.label.setText(`⬆ Sv.${u.targetLevel} · ${sec}s`);
          this.townHallProgress.container.setVisible(true);
        } else if (state.trainingQueue.length > 0) {
          const head = state.trainingQueue[0]!;
          const ratio = Phaser.Math.Clamp(
            (head.totalMs - head.remainingMs) / head.totalMs,
            0.04,
            1,
          );
          const sec = Math.ceil(head.remainingMs / 1000);
          this.townHallProgress.icon.setTexture(factionKey, 'pawn_idle_0').setDisplaySize(26, 26);
          this.townHallProgress.fillBar.setFillStyle(0xfbbf24, 1);
          this.townHallProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.townHallProgress.label.setText(`Köylü · ${sec}s`);
          this.townHallProgress.container.setVisible(true);
        } else {
          this.townHallProgress.container.setVisible(false);
        }
      }
    }

    private applyState(state: KingdomWarPrivateState): void {
      this.buildWorldEntities(state);
      this.syncResourceNodesAndZones(state);
      this.updateBuildingOverlays(state);

      // Köylüler
      const liveVillagerIds = new Set<string>();
      for (const v of state.villagers) {
        liveVillagerIds.add(v.id);
        let visual = this.villagers.get(v.id);
        if (!visual) {
          const shadow = this.add
            .image(v.x, v.y + 3, 'world', 'shadow')
            .setScale(0.68, 0.34)
            .setAlpha(0.34)
            .setDepth(Math.round(v.y) - 1);

          const sprite = this.add
            .sprite(v.x, v.y, factionKey, 'pawn_idle_0')
            .setOrigin(0.5, 0.7)
            .setDepth(Math.round(v.y))
            .setData('debugTag', `villager:${v.id}`);

          const animKey = pickVillagerAnimKey(v, factionKey);
          this.safePlay(sprite, animKey, false);

          visual = {
            id: v.id,
            sprite,
            shadow,
            targetX: v.x,
            targetY: v.y,
            facingLeft: v.facingLeft,
            lastActivity: v.activity,
            lastCarrying: v.carrying,
            currentAnimKey: animKey,
          };
          this.villagers.set(v.id, visual);
        } else {
          if (
            visual.lastActivity === 'returning' &&
            v.activity === 'moving_to_node' &&
            visual.lastCarrying
          ) {
            this.spawnDropOffFloatIcon(visual.lastCarrying);
          }

          visual.targetX = v.x;
          visual.targetY = v.y;
          visual.facingLeft = v.facingLeft;
          visual.lastActivity = v.activity;
          visual.lastCarrying = v.carrying;

          const animKey = pickVillagerAnimKey(v, factionKey);
          if (visual.currentAnimKey !== animKey) {
            visual.currentAnimKey = animKey;
            this.safePlay(visual.sprite, animKey, true);
          }
        }
      }

      for (const [id, visual] of this.villagers.entries()) {
        if (!liveVillagerIds.has(id)) {
          visual.sprite.destroy();
          visual.shadow.destroy();
          this.villagers.delete(id);
          if (this.selectedVillagerId === id) {
            this.selectedVillagerId = null;
            callbacks.onSelectVillager(null);
          }
        }
      }

      // Askerler (Kışla önü talim alanı + periyodik saldırı/atış talimi)
      const liveSoldierIds = new Set<string>();
      state.soldiers.forEach((s, idx) => {
        liveSoldierIds.add(s.id);
        let visual = this.soldiers.get(s.id);
        const animKey = pickSoldierAnimKey(s, factionKey);

        if (!visual) {
          const shadow = this.add
            .image(s.x, s.y + 3, 'world', 'shadow')
            .setScale(0.76, 0.36)
            .setAlpha(0.36)
            .setDepth(Math.round(s.y) - 1);

          const isElite = Boolean(s.isElite);
          const sprite = this.add
            .sprite(s.x, s.y, factionKey, getSoldierInitialFrame(s.unitType))
            .setOrigin(0.5, getSoldierOriginY(s.unitType))
            .setScale(isElite ? 1.13 : 1)
            .setDepth(Math.round(s.y))
            .setData('debugTag', `soldier:${s.id}:${s.unitType}${isElite ? ':elite' : ''}`);
          if (isElite) {
            sprite.setTint(0xfef08a);
          }
          this.safePlay(sprite, animKey, false);

          visual = {
            id: s.id,
            unitType: s.unitType,
            isElite,
            sprite,
            shadow,
            targetX: s.x,
            targetY: s.y,
            facingLeft: s.facingLeft,
            activity: s.activity,
            currentAnimKey: animKey,
            drillCooldownMs: 2_400 + (idx % 5) * 900,
            drillElapsedMs: 0,
            isDrilling: false,
          };

          const createdVisual = visual;
          sprite.on('animationcomplete', () => {
            if (createdVisual.isDrilling) {
              createdVisual.isDrilling = false;
              createdVisual.drillElapsedMs = 0;
              const idleKey = pickSoldierAnimKey(
                { ...s, activity: createdVisual.activity },
                factionKey,
              );
              createdVisual.currentAnimKey = idleKey;
              this.safePlay(sprite, idleKey, true);
            }
          });

          this.soldiers.set(s.id, visual);
        } else {
          visual.targetX = s.x;
          visual.targetY = s.y;
          visual.facingLeft = s.facingLeft;
          visual.activity = s.activity;
          if (s.activity === 'moving') {
            visual.isDrilling = false;
            visual.drillElapsedMs = 0;
          }
          if (!visual.isDrilling && visual.currentAnimKey !== animKey) {
            visual.currentAnimKey = animKey;
            this.safePlay(visual.sprite, animKey, true);
          }
        }
      });

      for (const [id, visual] of this.soldiers.entries()) {
        if (!liveSoldierIds.has(id)) {
          visual.sprite.destroy();
          visual.shadow.destroy();
          this.soldiers.delete(id);
        }
      }
    }

    private hitTestBuildingAtWorld(worldX: number, worldY: number): KingdomWarBuildingKind | null {
      // Bina gövdesi + üst etiketi geniş parmak dokunma alanı (köylüler altında kalsa da açılır)
      const candidates: Array<{
        kind: KingdomWarBuildingKind;
        cx: number;
        cy: number;
        hit: boolean;
      }> = [
        {
          kind: 'town_hall',
          cx: this.townHallPos.x,
          cy: this.townHallPos.y - 45,
          hit:
            worldX >= this.townHallPos.x - 175 &&
            worldX <= this.townHallPos.x + 175 &&
            worldY >= this.townHallPos.y - 210 &&
            worldY <= this.townHallPos.y + 72,
        },
        {
          kind: 'barracks',
          cx: this.barracksPos.x,
          cy: this.barracksPos.y - 45,
          hit:
            worldX >= this.barracksPos.x - 120 &&
            worldX <= this.barracksPos.x + 120 &&
            worldY >= this.barracksPos.y - 195 &&
            worldY <= this.barracksPos.y + 62,
        },
        {
          kind: 'farm',
          cx: this.farmPos.x,
          cy: this.farmPos.y - 36,
          hit:
            worldX >= this.farmPos.x - 90 &&
            worldX <= this.farmPos.x + 90 &&
            worldY >= this.farmPos.y - 145 &&
            worldY <= this.farmPos.y + 52,
        },
        {
          kind: 'warehouse',
          cx: this.warehousePos.x,
          cy: this.warehousePos.y - 36,
          hit:
            worldX >= this.warehousePos.x - 90 &&
            worldX <= this.warehousePos.x + 90 &&
            worldY >= this.warehousePos.y - 145 &&
            worldY <= this.warehousePos.y + 52,
        },
        {
          kind: 'blacksmith',
          cx: this.blacksmithPos.x,
          cy: this.blacksmithPos.y - 36,
          hit:
            worldX >= this.blacksmithPos.x - 95 &&
            worldX <= this.blacksmithPos.x + 95 &&
            worldY >= this.blacksmithPos.y - 145 &&
            worldY <= this.blacksmithPos.y + 52,
        },
        {
          kind: 'watchtower',
          cx: this.watchtowerPos.x,
          cy: this.watchtowerPos.y - 50,
          hit:
            worldX >= this.watchtowerPos.x - 90 &&
            worldX <= this.watchtowerPos.x + 90 &&
            worldY >= this.watchtowerPos.y - 190 &&
            worldY <= this.watchtowerPos.y + 58,
        },
      ];

      let best: KingdomWarBuildingKind | null = null;
      let bestDist = Infinity;
      for (const c of candidates) {
        if (!c.hit) continue;
        const d = Math.hypot(worldX - c.cx, worldY - c.cy);
        if (d < bestDist) {
          bestDist = d;
          best = c.kind;
        }
      }
      return best;
    }

    private hitTestLockedZoneAtWorld(
      worldX: number,
      worldY: number,
    ): KingdomWarExpansionZoneId | null {
      for (const marker of this.zoneMarkers.values()) {
        if (marker.unlocked) continue;
        if (Math.abs(worldX - marker.x) <= 95 && Math.abs(worldY - marker.y) <= 44) {
          return marker.id;
        }
      }
      return null;
    }

    private handleWorldTap(worldX: number, worldY: number): void {
      if (callbacks.debugMode && callbacks.onDebugInspect) {
        callbacks.onDebugInspect(
          buildDebugSceneSnapshot({
            scene: this,
            factionKey,
            atlasUrl: this.loadedFactionUrl,
            worldUrl: this.loadedWorldUrl,
            tapWorld: { x: worldX, y: worldY },
          }),
        );
        if (this.debugInspectOnly) {
          return;
        }
      }

      // 1) Seçili köylü varsa önce dokunulan aktif (tükenmemiş) kaynağa ata
      if (this.selectedVillagerId) {
        let bestRes: ResourceHitTarget | null = null;
        let bestDist = Infinity;
        for (const res of this.resourceTargets) {
          if (res.depleted) continue;
          const d = Math.hypot(worldX - res.x, worldY - res.y);
          if (d <= res.radius && d < bestDist) {
            bestDist = d;
            bestRes = res;
          }
        }
        if (bestRes) {
          callbacks.onAssignVillager(this.selectedVillagerId, bestRes.task, bestRes.id);
          this.pulseTint(bestRes.target, bestRes.tint);
          return;
        }
      }

      // 2) Kilitli genişleme alanı etiketi
      const zoneHit = this.hitTestLockedZoneAtWorld(worldX, worldY);
      if (zoneHit) {
        this.selectedVillagerId = null;
        callbacks.onSelectVillager(null);
        callbacks.onOpenZones(zoneHit);
        return;
      }

      // 3) Binalar (Yönetim Binası, Kışla, Çiftlik, Depo, Demirci)
      const buildingHit = this.hitTestBuildingAtWorld(worldX, worldY);
      if (buildingHit) {
        this.selectedVillagerId = null;
        callbacks.onSelectVillager(null);
        if (buildingHit === 'barracks') {
          if (this.barracksSprite) this.pulseTint(this.barracksSprite, 0xfde68a);
          callbacks.onOpenBarracks();
        } else if (buildingHit === 'town_hall') {
          if (this.townHallSprite) this.pulseTint(this.townHallSprite, 0xfde68a);
          callbacks.onOpenTownHall();
        } else if (buildingHit === 'farm') {
          if (this.farmSprite) this.pulseTint(this.farmSprite, 0x86efac);
          callbacks.onOpenEconomy('farm');
        } else if (buildingHit === 'warehouse') {
          if (this.warehouseSprite) this.pulseTint(this.warehouseSprite, 0x7dd3fc);
          callbacks.onOpenEconomy('warehouse');
        } else if (buildingHit === 'watchtower') {
          if (this.watchtowerSprite) this.pulseTint(this.watchtowerSprite, 0xc4b5fd);
          callbacks.onOpenScout();
        } else {
          if (this.blacksmithSprite) this.pulseTint(this.blacksmithSprite, 0xfdba74);
          callbacks.onOpenBlacksmith();
        }
        return;
      }

      // 3) Köylü seçimi
      let bestVillagerId: string | null = null;
      let bestVillagerDist = 48;
      for (const visual of this.villagers.values()) {
        const d = Math.hypot(worldX - visual.sprite.x, worldY - (visual.sprite.y - 16));
        if (d < bestVillagerDist) {
          bestVillagerDist = d;
          bestVillagerId = visual.id;
        }
      }
      if (bestVillagerId) {
        this.selectedVillagerId =
          this.selectedVillagerId === bestVillagerId ? null : bestVillagerId;
        callbacks.onSelectVillager(this.selectedVillagerId);
        return;
      }

      // 4) Boş zemin -> seçimi kaldır
      if (this.selectedVillagerId) {
        this.selectedVillagerId = null;
        callbacks.onSelectVillager(null);
      }
    }

    private getMinZoom(viewW = this.scale.width, viewH = this.scale.height): number {
      return computeCoverMinZoom(
        viewW || 800,
        viewH || 450,
        KINGDOM_WAR_MAP_WIDTH,
        KINGDOM_WAR_MAP_HEIGHT,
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
      const prevCenterX = cam.worldView.width > 0 ? cam.worldView.centerX : 1220;
      const prevCenterY = cam.worldView.height > 0 ? cam.worldView.centerY : 740;

      this.ensureCanvasFillsHost();
      cam.setViewport(0, 0, w, h);
      cam.setBounds(0, 0, KINGDOM_WAR_MAP_WIDTH, KINGDOM_WAR_MAP_HEIGHT);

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
      cam.setBounds(0, 0, KINGDOM_WAR_MAP_WIDTH, KINGDOM_WAR_MAP_HEIGHT);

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
          },
          onTap: (canvasX, canvasY) => {
            const worldPt = cam.getWorldPoint(canvasX, canvasY);
            this.handleWorldTap(worldPt.x, worldPt.y);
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

    private computeFitZoom(): number {
      const w = this.scale.width || 800;
      const h = this.scale.height || 450;
      const minZoom = this.getMinZoom(w, h);
      const isCompactPhone = w < 1024 || h < 520;
      // Telefonda daha uzak açılış; ancak asla haritadan küçük görünmeye izin vermeyen minZoom'un altına inmez
      const targetViewW = isCompactPhone ? 1860 : 1680;
      const targetViewH = isCompactPhone ? 1080 : 1020;
      const fit = Math.min(w / targetViewW, h / targetViewH);
      const upper = Math.max(minZoom, isCompactPhone ? 0.72 : 0.96);
      return Phaser.Math.Clamp(fit, minZoom, upper);
    }

    private centerCameraImmediate(): void {
      const cam = this.cameras.main;
      const cx = (this.townHallPos.x + this.barracksPos.x) / 2;
      const cy = Math.round((this.townHallPos.y + this.barracksPos.y) / 2 + 70);
      cam.setZoom(this.computeFitZoom());
      cam.centerOn(cx, cy);
    }

    private centerCameraSmooth(): void {
      const cam = this.cameras.main;
      const cx = (this.townHallPos.x + this.barracksPos.x) / 2;
      const cy = Math.round((this.townHallPos.y + this.barracksPos.y) / 2 + 70);
      cam.pan(cx, cy, 280, 'Sine.easeOut');
      cam.zoomTo(this.computeFitZoom(), 280, 'Sine.easeOut');
    }

    override update(_time: number, delta: number): void {
      const dtSec = Math.min(delta, 100) / 1000;

      this.waterPhase += dtSec;
      if (this.waterBg) {
        this.waterBg.tilePositionX = Math.sin(this.waterPhase * 0.55) * 6;
        this.waterBg.tilePositionY = Math.cos(this.waterPhase * 0.4) * 4;
      }

      // Kışla bayrağı hafif rüzgar salınımı
      if (this.barracksFlag) {
        this.barracksFlag.rotation = Math.sin(this.waterPhase * 2.4) * 0.08;
      }

      // Uzaklaştırınca da okunaklı kalması için bina etiket ve ilerleme çubuklarını kamera zoom'una göre ölçekle
      const cam = this.cameras.main;
      const uiScale = Phaser.Math.Clamp(1 / Math.sqrt(cam.zoom), 0.9, 1.38);
      if (this.townHallLabelContainer) this.townHallLabelContainer.setScale(uiScale);
      if (this.barracksLabelContainer) this.barracksLabelContainer.setScale(uiScale);
      if (this.farmLabelContainer) this.farmLabelContainer.setScale(uiScale);
      if (this.warehouseLabelContainer) this.warehouseLabelContainer.setScale(uiScale);
      if (this.blacksmithLabelContainer) this.blacksmithLabelContainer.setScale(uiScale);
      if (this.watchtowerLabelContainer) this.watchtowerLabelContainer.setScale(uiScale);
      if (this.townHallProgress) this.townHallProgress.container.setScale(uiScale);
      if (this.barracksProgress) this.barracksProgress.container.setScale(uiScale);
      if (this.farmProgress) this.farmProgress.container.setScale(uiScale);
      if (this.warehouseProgress) this.warehouseProgress.container.setScale(uiScale);
      if (this.blacksmithProgress) this.blacksmithProgress.container.setScale(uiScale);
      for (let i = 0; i < this.upgradeArrows.length; i += 1) {
        const arrow = this.upgradeArrows[i]!;
        if (arrow.container.visible) {
          arrow.container.setScale(uiScale);
          arrow.container.y = arrow.baseY + Math.sin(this.waterPhase * 4.5 + i) * 5;
        }
      }
      for (const marker of this.zoneMarkers.values()) {
        if (!marker.unlocked) {
          marker.container.setScale(uiScale);
        }
      }

      for (const cloud of this.clouds) {
        cloud.sprite.x += cloud.speed * dtSec;
        if (cloud.sprite.x > KINGDOM_WAR_MAP_WIDTH + 280) {
          cloud.sprite.x = -280;
        }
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

      const lerpAlpha = 1 - Math.exp(-delta * 0.011);
      let selectedVisual: VillagerVisual | null = null;

      for (const visual of this.villagers.values()) {
        const nx = Phaser.Math.Linear(visual.sprite.x, visual.targetX, lerpAlpha);
        const ny = Phaser.Math.Linear(visual.sprite.y, visual.targetY, lerpAlpha);
        const depth = Math.round(ny);

        visual.sprite.setPosition(nx, ny);
        visual.sprite.setFlipX(visual.facingLeft);
        visual.sprite.setDepth(depth);

        visual.shadow.setPosition(nx, ny + 3);
        visual.shadow.setDepth(depth - 1);

        const inView = nx >= left && nx <= right && ny >= top && ny <= bottom;
        visual.sprite.setVisible(inView);
        visual.shadow.setVisible(inView);

        if (visual.id === this.selectedVillagerId) {
          selectedVisual = visual;
        }
      }

      for (const visual of this.soldiers.values()) {
        const nx = Phaser.Math.Linear(visual.sprite.x, visual.targetX, lerpAlpha);
        const ny = Phaser.Math.Linear(visual.sprite.y, visual.targetY, lerpAlpha);
        const depth = Math.round(ny);

        visual.sprite.setPosition(nx, ny);
        visual.sprite.setFlipX(visual.facingLeft);
        visual.sprite.setDepth(depth);

        visual.shadow.setPosition(nx, ny + 3);
        visual.shadow.setDepth(depth - 1);

        const inView = nx >= left && nx <= right && ny >= top && ny <= bottom;
        visual.sprite.setVisible(inView);
        visual.shadow.setVisible(inView);

        // Kışla önünde bekleyen askerler aralıklarla talim animasyonu yapar
        if (visual.isDrilling) {
          visual.drillElapsedMs += delta;
          if (visual.drillElapsedMs >= 2_200) {
            visual.isDrilling = false;
            visual.drillElapsedMs = 0;
            const fallbackIdle = pickSoldierAnimKey(
              {
                id: visual.id,
                unitType: visual.unitType,
                activity: visual.activity,
                x: nx,
                y: ny,
                targetX: visual.targetX,
                targetY: visual.targetY,
                facingLeft: visual.facingLeft,
              },
              factionKey,
            );
            visual.currentAnimKey = fallbackIdle;
            this.safePlay(visual.sprite, fallbackIdle, true);
          }
        } else if (inView && visual.activity === 'idle') {
          visual.drillCooldownMs -= delta;
          if (visual.drillCooldownMs <= 0) {
            visual.drillCooldownMs = 3_600 + Math.random() * 2_800;
            const drillKey = pickSoldierDrillAnimKey(visual.unitType, factionKey, visual.isElite);
            if (this.anims.exists(drillKey)) {
              visual.isDrilling = true;
              visual.drillElapsedMs = 0;
              visual.currentAnimKey = drillKey;
              visual.sprite.play(drillKey, true);
            }
          }
        }
      }

      if (this.selectionAura) {
        if (selectedVisual && selectedVisual.sprite.visible) {
          this.selectionAura
            .setPosition(selectedVisual.sprite.x, selectedVisual.sprite.y + 4)
            .setDepth(Math.round(selectedVisual.sprite.y) - 1)
            .setVisible(true);
        } else {
          this.selectionAura.setVisible(false);
        }
      }
    }
  };
}
