import {
  KINGDOM_WAR_MAP_HEIGHT,
  KINGDOM_WAR_MAP_WIDTH,
  KINGDOM_WAR_TILE_SIZE,
  type KingdomWarFactionColor,
  type KingdomWarPrivateState,
  type KingdomWarResourceKind,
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

export interface KingdomWarSceneCallbacks {
  factionColor: KingdomWarFactionColor;
  getInitialState: () => KingdomWarPrivateState | null;
  onSelectVillager: (villagerId: string | null) => void;
  onAssignVillager: (villagerId: string, task: KingdomWarVillagerTask, nodeId?: string) => void;
  onOpenBarracks: () => void;
  onOpenTownHall: () => void;
  onReady: () => void;
}

export interface KingdomWarSceneHandle {
  syncState: (state: KingdomWarPrivateState) => void;
  setSelectedVillager: (villagerId: string | null) => void;
  centerOnCastle: () => void;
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

interface CloudEntry {
  sprite: PhaserType.GameObjects.Image;
  speed: number;
}

const ISLAND_COL_MIN = 3;
const ISLAND_COL_MAX = 21;
const ISLAND_ROW_MIN = 2;
const ISLAND_ROW_MAX = 14;

const PLATEAU_COL_MIN = 17;
const PLATEAU_COL_MAX = 20;
const PLATEAU_ROW_MIN = 3;
const PLATEAU_ROW_MAX = 6;

const MIN_ZOOM = 0.65;
const MAX_ZOOM = 1.8;
const CULL_MARGIN_PX = 220;
const BAR_FILL_MAX_W = 86;

const DECOR_BUSHES: ReadonlyArray<{ x: number; y: number }> = [
  { x: 288, y: 248 },
  { x: 564, y: 242 },
  { x: 642, y: 312 },
  { x: 292, y: 694 },
  { x: 486, y: 726 },
  { x: 1316, y: 744 },
  { x: 1312, y: 632 },
  { x: 916, y: 300 },
];

const DECOR_ROCKS: ReadonlyArray<{ x: number; y: number; frame: string }> = [
  { x: 320, y: 388, frame: 'rock_1' },
  { x: 528, y: 492, frame: 'rock_2' },
  { x: 1126, y: 516, frame: 'rock_3' },
  { x: 1316, y: 544, frame: 'rock_2' },
  { x: 632, y: 842, frame: 'rock_1' },
  { x: 944, y: 848, frame: 'rock_3' },
  { x: 1134, y: 238, frame: 'rock_1' },
  { x: 1276, y: 274, frame: 'rock_2' },
];

const DECOR_STUMPS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 432, y: 534 },
  { x: 524, y: 364 },
];

const WATER_ROCK_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 108, y: 212 },
  { x: 128, y: 540 },
  { x: 144, y: 868 },
  { x: 460, y: 78 },
  { x: 1044, y: 74 },
  { x: 1476, y: 248 },
  { x: 1484, y: 660 },
  { x: 1438, y: 948 },
  { x: 760, y: 1018 },
  { x: 1188, y: 1004 },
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
  const base =
    s.unitType === 'infantry' ? 'warrior' : s.unitType === 'archer' ? 'archer' : 'lancer';
  return `${factionKey}_${base}_${s.activity === 'moving' ? 'run' : 'idle'}`;
}

function pickSoldierDrillAnimKey(unitType: KingdomWarUnitType, factionKey: string): string {
  if (unitType === 'infantry') return `${factionKey}_warrior_attack`;
  if (unitType === 'archer') return `${factionKey}_archer_shoot`;
  return `${factionKey}_lancer_attack`;
}

function getSoldierInitialFrame(unitType: KingdomWarUnitType): string {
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
    private barracksActiveGlow: PhaserType.GameObjects.Sprite | null = null;
    private barracksFlag: PhaserType.GameObjects.Image | null = null;
    private townHallLabelContainer: PhaserType.GameObjects.Container | null = null;
    private townHallLabelText: PhaserType.GameObjects.Text | null = null;
    private barracksLabelContainer: PhaserType.GameObjects.Container | null = null;
    private townHallProgress: BuildingProgressOverlay | null = null;
    private barracksProgress: BuildingProgressOverlay | null = null;
    private selectedVillagerId: string | null = null;
    private pendingState: KingdomWarPrivateState | null = null;
    private worldBuilt = false;
    private townHallPos = { x: 768, y: 512 };
    private barracksPos = { x: 1008, y: 544 };
    private dropOffPos = { x: 768, y: 520 };
    private floatIconPool: PhaserType.GameObjects.Image[] = [];

    // Kamera dokunma / kaydırma / yakınlaştırma durumu
    private isDragging = false;
    private dragPointerId: number | null = null;
    private dragLastScreen = { x: 0, y: 0 };
    private dragDistancePx = 0;
    private isPinching = false;
    private lastPinchDistance = 0;
    private interactiveHandledDown = false;
    private pendingBuildingTap: 'town_hall' | 'barracks' | null = null;
    private pendingVillagerTap: string | null = null;
    private pendingResourceTap: {
      task: Exclude<KingdomWarVillagerTask, 'idle'>;
      nodeId: string;
      target: PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite;
      tint: number;
    } | null = null;

    constructor() {
      super({ key: 'KingdomWarScene' });
    }

    preload(): void {
      if (!this.textures.exists('world')) {
        const worldUrls = getWorldAtlasUrls();
        this.load.atlas('world', worldUrls.png, worldUrls.json);
      }
      if (!this.textures.exists(factionKey)) {
        const factionUrls = getFactionAtlasUrls(callbacks.factionColor);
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
        centerOnCastle: () => {
          this.centerCameraSmooth();
        },
        adjustZoom: (delta) => {
          const cam = this.cameras?.main;
          if (!cam) return;
          const next = Phaser.Math.Clamp(cam.zoom + delta, MIN_ZOOM, MAX_ZOOM);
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
        .setDepth(0);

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
            .setDepth(5);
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
            .setDepth(8);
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
          .setDepth(8);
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
          .setOrigin(0.5, 0.5);
        container.add(flag);
        this.barracksFlag = flag;
      }

      container.add(textObj);
      container.setSize(bgW + 16, bgH + 16);
      container.setInteractive(
        new Phaser.Geom.Rectangle(-(bgW + 16) / 2, -(bgH + 16) / 2, bgW + 16, bgH + 16),
        Phaser.Geom.Rectangle.Contains,
      );
      if (container.input) {
        container.input.cursor = 'pointer';
      }
      return { container, textObj };
    }

    private createBuildingProgressOverlay(
      x: number,
      y: number,
      fillColor: number,
    ): BuildingProgressOverlay {
      const container = this.add.container(x, y).setDepth(4250).setVisible(false);

      const bg = this.add.graphics();
      bg.fillStyle(0x090d1a, 0.9);
      bg.lineStyle(1.5, fillColor, 0.85);
      bg.fillRoundedRect(-68, -14, 136, 28, 9);
      bg.strokeRoundedRect(-68, -14, 136, 28, 9);
      container.add(bg);

      const icon = this.add
        .image(-48, 0, factionKey, 'warrior_idle_0')
        .setDisplaySize(28, 28)
        .setOrigin(0.5, 0.5);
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
      // Kışla önünde Tiny Swords silah ekipmanlarıyla talim alanı (kılıç, oklar, balta, hançer)
      const props: ReadonlyArray<{
        atlas: string;
        frame: string;
        x: number;
        y: number;
        scale: number;
        angle: number;
      }> = [
        {
          atlas: factionKey,
          frame: 'faction_sword',
          x: bx - 88,
          y: by + 44,
          scale: 0.42,
          angle: -82,
        },
        { atlas: 'world', frame: 'tool_axe', x: bx - 66, y: by + 54, scale: 0.68, angle: 16 },
        { atlas: 'world', frame: 'tool_dagger', x: bx + 84, y: by + 48, scale: 0.66, angle: -24 },
        { atlas: 'world', frame: 'arrow', x: bx + 106, y: by + 56, scale: 0.72, angle: 28 },
        { atlas: 'world', frame: 'arrow', x: bx + 114, y: by + 44, scale: 0.68, angle: 22 },
      ];

      for (const prop of props) {
        if (!this.hasAtlasFrame(prop.atlas, prop.frame)) continue;
        const shadow = this.add
          .image(prop.x, prop.y + 5, 'world', 'shadow')
          .setScale(0.36, 0.18)
          .setAlpha(0.28)
          .setDepth(Math.round(prop.y) - 1);
        const sprite = this.add
          .image(prop.x, prop.y, prop.atlas, prop.frame)
          .setScale(prop.scale)
          .setAngle(prop.angle)
          .setDepth(Math.round(prop.y));
        this.cullables.push({ x: prop.x, y: prop.y, objects: [shadow, sprite] });
      }
    }

    private buildWorldEntities(state: KingdomWarPrivateState): void {
      if (this.worldBuilt) return;
      this.worldBuilt = true;

      for (const b of state.buildings) {
        const isCastle = b.kind === 'town_hall';
        const frame = isCastle ? 'castle' : 'barracks';
        const footY = isCastle ? b.y + 52 : b.y + 42;
        if (isCastle) {
          this.townHallPos = { x: b.x, y: b.y };
          this.dropOffPos = { x: b.x, y: b.y - 12 };
        } else {
          this.barracksPos = { x: b.x, y: b.y };
        }

        const shadow = this.add
          .image(b.x, footY + 6, 'world', 'shadow')
          .setScale(isCastle ? 3.5 : 2.1, isCastle ? 1.25 : 0.95)
          .setAlpha(0.36)
          .setDepth(Math.round(footY) - 1);

        const building = this.add
          .image(b.x, footY, factionKey, frame)
          .setOrigin(0.5, 0.9)
          .setDepth(Math.round(footY));

        if (isCastle) {
          // Yönetim Binası için geniş parmak dokunma alanı
          building.setInteractive(
            new Phaser.Geom.Rectangle(-24, -24, 368, 304),
            Phaser.Geom.Rectangle.Contains,
          );
          if (building.input) {
            building.input.cursor = 'pointer';
          }
          building.on('pointerdown', () => {
            this.interactiveHandledDown = true;
            this.pendingBuildingTap = 'town_hall';
          });
          this.townHallSprite = building;

          const { container, textObj } = this.createBuildingLabel(
            b.x,
            footY - 196,
            `👑 Yönetim Binası · Sv.${state.townHallLevel}`,
            0xfbbf24,
            false,
          );
          container.on('pointerdown', () => {
            this.interactiveHandledDown = true;
            this.pendingBuildingTap = 'town_hall';
          });
          this.townHallLabelContainer = container;
          this.townHallLabelText = textObj;
          this.townHallProgress = this.createBuildingProgressOverlay(b.x, footY - 160, 0x34d399);
        } else {
          // Kışla için geniş parmak dokunma alanı
          building.setInteractive(
            new Phaser.Geom.Rectangle(-28, -24, 248, 304),
            Phaser.Geom.Rectangle.Contains,
          );
          if (building.input) {
            building.input.cursor = 'pointer';
          }
          building.on('pointerdown', () => {
            this.interactiveHandledDown = true;
            this.pendingBuildingTap = 'barracks';
          });
          this.barracksSprite = building;

          const glow = this.add
            .sprite(b.x, footY - 8, 'world', 'gold_hl_0')
            .setOrigin(0.5, 0.65)
            .setScale(1.8)
            .setAlpha(0.85)
            .setDepth(Math.round(footY) + 1)
            .setVisible(false);
          glow.play('kw_gold_hl');
          this.barracksActiveGlow = glow;

          const { container } = this.createBuildingLabel(
            b.x,
            footY - 172,
            '⚔️ Kışla',
            0x38bdf8,
            true,
          );
          container.on('pointerdown', () => {
            this.interactiveHandledDown = true;
            this.pendingBuildingTap = 'barracks';
          });
          this.barracksLabelContainer = container;
          this.barracksProgress = this.createBuildingProgressOverlay(b.x, footY - 136, 0xf59e0b);

          this.buildBarracksTrainingYard(b.x, b.y);
        }

        this.cullables.push({ x: b.x, y: footY, objects: [shadow, building] });
      }

      state.resourceNodes.forEach((node, idx) => {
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
            .setDepth(depth)
            .setInteractive({ useHandCursor: true });
          tree.play({
            key: isTall ? 'kw_tree1' : 'kw_tree3',
            startFrame: (idx * 3) % 8,
          });

          tree.on('pointerdown', () => {
            if (!this.selectedVillagerId) return;
            this.interactiveHandledDown = true;
            this.pendingResourceTap = {
              task: 'wood',
              nodeId: node.id,
              target: tree,
              tint: 0x86efac,
            };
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
            .setDepth(depth)
            .setInteractive({ useHandCursor: true });

          const sparkle = this.add
            .sprite(node.x, node.y - 2, 'world', 'gold_hl_0')
            .setOrigin(0.5, 0.65)
            .setScale(1.2)
            .setAlpha(0.75)
            .setDepth(depth + 1);
          sparkle.play({ key: 'kw_gold_hl', startFrame: (idx * 2) % 6 });

          stone.on('pointerdown', () => {
            if (!this.selectedVillagerId) return;
            this.interactiveHandledDown = true;
            this.pendingResourceTap = {
              task: 'gold',
              nodeId: node.id,
              target: stone,
              tint: 0xfef08a,
            };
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
            .setDepth(depth)
            .setInteractive({ useHandCursor: true });
          sheep.play({
            key: idx % 2 === 0 ? 'kw_sheep_grass' : 'kw_sheep_idle',
            startFrame: (idx * 3) % 6,
          });

          sheep.on('pointerdown', () => {
            if (!this.selectedVillagerId) return;
            this.interactiveHandledDown = true;
            this.pendingResourceTap = {
              task: 'food',
              nodeId: node.id,
              target: sheep,
              tint: 0xfda4af,
            };
          });

          this.cullables.push({ x: node.x, y: node.y, objects: [shadow, sheep] });
        }
      });
    }

    private buildClouds(): void {
      const specs = [
        { x: 260, y: 170, frame: 'cloud_1', speed: 8, scale: 0.72, alpha: 0.2 },
        { x: 1120, y: 230, frame: 'cloud_2', speed: 11, scale: 0.8, alpha: 0.18 },
        { x: 680, y: 890, frame: 'cloud_2', speed: 7, scale: 0.75, alpha: 0.16 },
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

      if (this.barracksActiveGlow) {
        this.barracksActiveGlow.setVisible(state.barracksQueue.length > 0);
      }

      // Kışla üstü üretim ilerleme çubuğu + üretilen birim ikonu
      if (this.barracksProgress) {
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
                : 'Mızraklı';
          this.barracksProgress.icon
            .setTexture(factionKey, getSoldierInitialFrame(head.unitType))
            .setDisplaySize(
              head.unitType === 'lancer' ? 38 : 28,
              head.unitType === 'lancer' ? 38 : 28,
            );
          this.barracksProgress.fillBar.width = Math.max(4, Math.round(BAR_FILL_MAX_W * ratio));
          this.barracksProgress.label.setText(`${unitName} · ${sec}s`);
          this.barracksProgress.container.setVisible(true);
        } else {
          this.barracksProgress.container.setVisible(false);
        }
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
            .setInteractive(
              new Phaser.Geom.Rectangle(56, 48, 80, 96),
              Phaser.Geom.Rectangle.Contains,
            );

          const villagerId = v.id;
          sprite.on('pointerdown', () => {
            this.interactiveHandledDown = true;
            this.pendingVillagerTap = villagerId;
          });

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

          const sprite = this.add
            .sprite(s.x, s.y, factionKey, getSoldierInitialFrame(s.unitType))
            .setOrigin(0.5, getSoldierOriginY(s.unitType))
            .setDepth(Math.round(s.y));
          this.safePlay(sprite, animKey, false);

          visual = {
            id: s.id,
            unitType: s.unitType,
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

    private hitTestBuildingAtWorld(
      worldX: number,
      worldY: number,
    ): 'town_hall' | 'barracks' | null {
      // Köylüler binanın önünde birikse bile bina gövdesine yapılan temiz dokunuş yakalanır
      const th = this.townHallPos;
      const inTownHall =
        worldX >= th.x - 165 && worldX <= th.x + 165 && worldY >= th.y - 175 && worldY <= th.y + 68;
      const bk = this.barracksPos;
      const inBarracks =
        worldX >= bk.x - 108 && worldX <= bk.x + 108 && worldY >= bk.y - 165 && worldY <= bk.y + 58;
      if (inTownHall && inBarracks) {
        const dTh = Math.hypot(worldX - th.x, worldY - (th.y - 40));
        const dBk = Math.hypot(worldX - bk.x, worldY - (bk.y - 40));
        return dTh <= dBk ? 'town_hall' : 'barracks';
      }
      if (inTownHall) return 'town_hall';
      if (inBarracks) return 'barracks';
      return null;
    }

    private resetTouchState(): void {
      this.isDragging = false;
      this.dragPointerId = null;
      this.dragDistancePx = 0;
      this.isPinching = false;
      this.lastPinchDistance = 0;
      this.interactiveHandledDown = false;
      this.pendingBuildingTap = null;
      this.pendingVillagerTap = null;
      this.pendingResourceTap = null;
    }

    private setupCameraAndInput(): void {
      const cam = this.cameras.main;
      cam.setBounds(0, 0, KINGDOM_WAR_MAP_WIDTH, KINGDOM_WAR_MAP_HEIGHT);
      this.input.addPointer(2);

      this.input.on('pointerdown', (pointer: PhaserType.Input.Pointer) => {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;

        if (p1.isDown && p2.isDown) {
          this.isPinching = true;
          this.isDragging = false;
          this.dragPointerId = null;
          this.pendingBuildingTap = null;
          this.pendingVillagerTap = null;
          this.pendingResourceTap = null;
          this.lastPinchDistance = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
          return;
        }

        this.isDragging = true;
        this.dragPointerId = pointer.id;
        this.dragLastScreen = { x: pointer.x, y: pointer.y };
        this.dragDistancePx = 0;
      });

      this.input.on('pointermove', (pointer: PhaserType.Input.Pointer) => {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;

        if (this.isPinching && p1.isDown && p2.isDown) {
          const dist = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
          if (this.lastPinchDistance > 0 && dist > 0) {
            const ratio = dist / this.lastPinchDistance;
            const nextZoom = Phaser.Math.Clamp(cam.zoom * ratio, MIN_ZOOM, MAX_ZOOM);
            cam.setZoom(nextZoom);
          }
          this.lastPinchDistance = dist;
          return;
        }

        if (this.isDragging && this.dragPointerId === pointer.id && pointer.isDown) {
          const dx = pointer.x - this.dragLastScreen.x;
          const dy = pointer.y - this.dragLastScreen.y;
          this.dragDistancePx += Math.hypot(dx, dy);
          this.dragLastScreen = { x: pointer.x, y: pointer.y };

          if (this.dragDistancePx > 8) {
            this.pendingBuildingTap = null;
            this.pendingVillagerTap = null;
            this.pendingResourceTap = null;
            cam.scrollX -= dx / cam.zoom;
            cam.scrollY -= dy / cam.zoom;
          }
        }
      });

      this.input.on('pointerup', (pointer: PhaserType.Input.Pointer) => {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;

        if (this.isPinching && (!p1.isDown || !p2.isDown)) {
          this.isPinching = false;
          this.lastPinchDistance = 0;
        }

        if (this.dragPointerId === pointer.id) {
          const isCleanTap = this.dragDistancePx < 10;
          if (isCleanTap) {
            const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
            // Bina gövdesi veya etiketi köylü sprite'ının altında kalsa bile öncelikli açılır
            const buildingHit =
              this.pendingBuildingTap ?? this.hitTestBuildingAtWorld(worldPt.x, worldPt.y);

            if (this.pendingResourceTap && this.selectedVillagerId) {
              callbacks.onAssignVillager(
                this.selectedVillagerId,
                this.pendingResourceTap.task,
                this.pendingResourceTap.nodeId,
              );
              this.pulseTint(this.pendingResourceTap.target, this.pendingResourceTap.tint);
            } else if (buildingHit) {
              this.selectedVillagerId = null;
              callbacks.onSelectVillager(null);
              if (buildingHit === 'barracks') {
                if (this.barracksSprite) this.pulseTint(this.barracksSprite, 0xfde68a);
                callbacks.onOpenBarracks();
              } else {
                if (this.townHallSprite) this.pulseTint(this.townHallSprite, 0xfde68a);
                callbacks.onOpenTownHall();
              }
            } else if (this.pendingVillagerTap) {
              const vid = this.pendingVillagerTap;
              this.selectedVillagerId = this.selectedVillagerId === vid ? null : vid;
              callbacks.onSelectVillager(this.selectedVillagerId);
            } else if (!this.interactiveHandledDown && this.selectedVillagerId) {
              this.selectedVillagerId = null;
              callbacks.onSelectVillager(null);
            }
          }
          this.isDragging = false;
          this.dragPointerId = null;
        }

        this.pendingBuildingTap = null;
        this.pendingVillagerTap = null;
        this.pendingResourceTap = null;
        this.interactiveHandledDown = false;
      });

      this.input.on('pointercancel', () => {
        this.resetTouchState();
      });

      this.input.on('gameout', () => {
        this.resetTouchState();
      });

      this.input.on(
        'wheel',
        (
          _pointer: PhaserType.Input.Pointer,
          _currentlyOver: PhaserType.GameObjects.GameObject[],
          _deltaX: number,
          deltaY: number,
        ) => {
          const step = deltaY > 0 ? -0.1 : 0.1;
          cam.setZoom(Phaser.Math.Clamp(cam.zoom + step, MIN_ZOOM, MAX_ZOOM));
        },
      );

      this.scale.on('resize', () => {
        cam.setBounds(0, 0, KINGDOM_WAR_MAP_WIDTH, KINGDOM_WAR_MAP_HEIGHT);
      });
    }

    private computeFitZoom(): number {
      const w = this.scale.width || 800;
      const h = this.scale.height || 450;
      const fitW = w / 1180;
      const fitH = h / 760;
      return Phaser.Math.Clamp(Math.max(fitW, fitH), 0.72, 1.15);
    }

    private centerCameraImmediate(): void {
      const cam = this.cameras.main;
      cam.setZoom(this.computeFitZoom());
      cam.centerOn(830, 560);
    }

    private centerCameraSmooth(): void {
      const cam = this.cameras.main;
      cam.pan(830, 560, 280, 'Sine.easeOut');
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
      if (this.townHallProgress) this.townHallProgress.container.setScale(uiScale);
      if (this.barracksProgress) this.barracksProgress.container.setScale(uiScale);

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
            const drillKey = pickSoldierDrillAnimKey(visual.unitType, factionKey);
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
