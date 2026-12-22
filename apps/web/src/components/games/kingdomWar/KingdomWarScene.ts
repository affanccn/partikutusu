import {
  KINGDOM_WAR_MAP_HEIGHT,
  KINGDOM_WAR_MAP_WIDTH,
  KINGDOM_WAR_TILE_SIZE,
  type KingdomWarFactionColor,
  type KingdomWarPrivateState,
  type KingdomWarResourceKind,
  type KingdomWarVillagerPublic,
  type KingdomWarVillagerTask,
} from '@parti/shared';
import type PhaserType from 'phaser';

export interface KingdomWarSceneCallbacks {
  factionColor: KingdomWarFactionColor;
  getInitialState: () => KingdomWarPrivateState | null;
  onSelectVillager: (villagerId: string | null) => void;
  onAssignVillager: (villagerId: string, task: KingdomWarVillagerTask, nodeId?: string) => void;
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
  dust: PhaserType.GameObjects.Sprite;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  isBuildingWork: boolean;
  lastActivity: KingdomWarVillagerPublic['activity'];
  lastCarrying: KingdomWarResourceKind | null;
  currentAnimKey: string;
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

const DECOR_BUSHES: ReadonlyArray<{ x: number; y: number }> = [
  { x: 288, y: 248 },
  { x: 564, y: 242 },
  { x: 642, y: 312 },
  { x: 292, y: 694 },
  { x: 486, y: 726 },
  { x: 1124, y: 744 },
  { x: 1272, y: 696 },
  { x: 1244, y: 586 },
  { x: 916, y: 300 },
];

const DECOR_ROCKS: ReadonlyArray<{ x: number; y: number; frame: string }> = [
  { x: 320, y: 388, frame: 'rock_1' },
  { x: 528, y: 492, frame: 'rock_2' },
  { x: 1094, y: 516, frame: 'rock_3' },
  { x: 1296, y: 544, frame: 'rock_2' },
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
    if (v.task === 'build') return `${factionKey}_pawn_build`;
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
  if (v.task === 'build') return `${factionKey}_pawn_run_hammer`;
  return `${factionKey}_pawn_run`;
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
    private selectionAura: PhaserType.GameObjects.Sprite | null = null;
    private selectedVillagerId: string | null = null;
    private pendingState: KingdomWarPrivateState | null = null;
    private worldBuilt = false;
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

    constructor() {
      super({ key: 'KingdomWarScene' });
    }

    preload(): void {
      const base = '/images/games/kingdom-war/atlas';
      if (!this.textures.exists('world')) {
        this.load.atlas('world', `${base}/world-atlas.png`, `${base}/world-atlas.json`);
      }
      if (!this.textures.exists(factionKey)) {
        this.load.atlas(
          factionKey,
          `${base}/faction-${callbacks.factionColor}.png`,
          `${base}/faction-${callbacks.factionColor}.json`,
        );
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

    private ensureAnim(
      key: string,
      atlasKey: string,
      framePrefix: string,
      frameCount: number,
      frameRate: number,
      repeat = -1,
    ): void {
      if (this.anims.exists(key)) return;
      const frames = buildAnimFrames(framePrefix, frameCount).map((f) => ({
        key: atlasKey,
        frame: f.frame,
      }));
      this.anims.create({ key, frames, frameRate, repeat });
    }

    private createAnimations(): void {
      // Dünya animasyonları
      this.ensureAnim('kw_water_foam', 'world', 'water_foam', 16, 10);
      this.ensureAnim('kw_water_rock', 'world', 'water_rock', 16, 8);
      this.ensureAnim('kw_tree1', 'world', 'tree1', 8, 6);
      this.ensureAnim('kw_tree3', 'world', 'tree3', 8, 6);
      this.ensureAnim('kw_bush1', 'world', 'bush1', 8, 6);
      this.ensureAnim('kw_gold_hl', 'world', 'gold_hl', 6, 7);
      this.ensureAnim('kw_sheep_grass', 'world', 'sheep_grass', 12, 7);
      this.ensureAnim('kw_sheep_idle', 'world', 'sheep_idle', 6, 6);
      this.ensureAnim('kw_dust', 'world', 'dust', 8, 12);

      // Köylü (Pawn) animasyonları
      this.ensureAnim(`${factionKey}_pawn_idle`, factionKey, 'pawn_idle', 8, 8);
      this.ensureAnim(`${factionKey}_pawn_run`, factionKey, 'pawn_run', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_run_axe`, factionKey, 'pawn_run_axe', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_run_pickaxe`, factionKey, 'pawn_run_pickaxe', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_run_knife`, factionKey, 'pawn_run_knife', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_run_hammer`, factionKey, 'pawn_run_hammer', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_run_wood`, factionKey, 'pawn_run_wood', 6, 9);
      this.ensureAnim(`${factionKey}_pawn_run_gold`, factionKey, 'pawn_run_gold', 6, 9);
      this.ensureAnim(`${factionKey}_pawn_run_meat`, factionKey, 'pawn_run_meat', 6, 9);
      this.ensureAnim(`${factionKey}_pawn_chop`, factionKey, 'pawn_chop', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_mine`, factionKey, 'pawn_mine', 6, 10);
      this.ensureAnim(`${factionKey}_pawn_harvest`, factionKey, 'pawn_harvest', 4, 8);
      this.ensureAnim(`${factionKey}_pawn_build`, factionKey, 'pawn_build', 3, 8);
    }

    private buildTerrainAndWater(): void {
      // Sonsuz görünümlü deniz tabanı
      this.waterBg = this.add
        .tileSprite(0, 0, KINGDOM_WAR_MAP_WIDTH, KINGDOM_WAR_MAP_HEIGHT, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      // Kıyı köpükleri (ada kenarı boyunca dalga animasyonu)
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

      // Deniz kayaları (hareketli su dalgalı)
      WATER_ROCK_SPOTS.forEach((spot, idx) => {
        const rock = this.add
          .sprite(spot.x, spot.y, 'world', 'water_rock_0')
          .setDepth(4)
          .setScale(1.15);
        rock.play({ key: 'kw_water_rock', startFrame: (idx * 5) % 16 });
        this.cullables.push({ x: spot.x, y: spot.y, objects: [rock] });
      });

      // Ana çimen ada (Tilemap_color1 sol 3x3 karoları)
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

      // Kuzeydoğu yükseltilmiş altın platosu (Tilemap_color1 sağ 3x3 + uçurum duvarı)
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

      // Plato ön kaya duvarı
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

      // Dekoratif çalılar, taşlar, ağaç kütükleri (tamamı Y-sıralı + gölgeli)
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

    private buildWorldEntities(state: KingdomWarPrivateState): void {
      if (this.worldBuilt) return;
      this.worldBuilt = true;

      // Binalar (Yönetim Binası + Kışla)
      for (const b of state.buildings) {
        const isCastle = b.kind === 'town_hall';
        const frame = isCastle ? 'castle' : 'barracks';
        const footY = isCastle ? b.y + 52 : b.y + 42;
        if (isCastle) {
          this.dropOffPos = { x: b.x, y: b.y - 12 };
        }

        const shadow = this.add
          .image(b.x, footY + 6, 'world', 'shadow')
          .setScale(isCastle ? 3.5 : 2.1, isCastle ? 1.25 : 0.95)
          .setAlpha(0.36)
          .setDepth(Math.round(footY) - 1);

        const building = this.add
          .image(b.x, footY, factionKey, frame)
          .setOrigin(0.5, 0.9)
          .setDepth(Math.round(footY))
          .setInteractive({ useHandCursor: true });

        building.on('pointerdown', () => {
          if (!this.selectedVillagerId) return;
          this.interactiveHandledDown = true;
          callbacks.onAssignVillager(this.selectedVillagerId, 'build');
          this.pulseTint(building, 0xfde68a);
        });

        this.cullables.push({ x: b.x, y: footY, objects: [shadow, building] });
      }

      // Kaynak düğümleri (Ağaçlar, Altın Kayalıkları, Koyunlar)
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
            callbacks.onAssignVillager(this.selectedVillagerId, 'wood', node.id);
            this.pulseTint(tree, 0x86efac);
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
            callbacks.onAssignVillager(this.selectedVillagerId, 'gold', node.id);
            this.pulseTint(stone, 0xfef08a);
          });

          this.cullables.push({ x: node.x, y: node.y, objects: [shadow, stone, sparkle] });
        } else {
          // Koyunlar (yiyecek kaynağı)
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
            callbacks.onAssignVillager(this.selectedVillagerId, 'food', node.id);
            this.pulseTint(sheep, 0xfda4af);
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

    private applyState(state: KingdomWarPrivateState): void {
      this.buildWorldEntities(state);

      const liveIds = new Set<string>();
      for (const v of state.villagers) {
        liveIds.add(v.id);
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

          const dust = this.add
            .sprite(v.x + 14, v.y - 4, 'world', 'dust_0')
            .setOrigin(0.5, 0.7)
            .setScale(0.85)
            .setVisible(false)
            .setDepth(Math.round(v.y) + 2);
          dust.play('kw_dust');

          const villagerId = v.id;
          sprite.on('pointerdown', () => {
            this.interactiveHandledDown = true;
            this.selectedVillagerId = this.selectedVillagerId === villagerId ? null : villagerId;
            callbacks.onSelectVillager(this.selectedVillagerId);
          });

          const animKey = pickVillagerAnimKey(v, factionKey);
          sprite.play(animKey);

          visual = {
            id: v.id,
            sprite,
            shadow,
            dust,
            targetX: v.x,
            targetY: v.y,
            facingLeft: v.facingLeft,
            isBuildingWork: v.activity === 'working' && v.task === 'build',
            lastActivity: v.activity,
            lastCarrying: v.carrying,
            currentAnimKey: animKey,
          };
          this.villagers.set(v.id, visual);
        } else {
          // Kaynak teslim anı (returning -> moving_to_node) görsel simge uçuşu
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
            visual.sprite.play(animKey, true);
          }
        }

        visual.isBuildingWork = v.activity === 'working' && v.task === 'build';
        visual.dust.setVisible(visual.isBuildingWork);
      }

      // Silinen köylü varsa temizle
      for (const [id, visual] of this.villagers.entries()) {
        if (!liveIds.has(id)) {
          visual.sprite.destroy();
          visual.shadow.destroy();
          visual.dust.destroy();
          this.villagers.delete(id);
          if (this.selectedVillagerId === id) {
            this.selectedVillagerId = null;
            callbacks.onSelectVillager(null);
          }
        }
      }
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

          if (this.dragDistancePx > 6) {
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
          const wasTap = this.dragDistancePx < 10 && !this.interactiveHandledDown;
          if (wasTap && this.selectedVillagerId) {
            this.selectedVillagerId = null;
            callbacks.onSelectVillager(null);
          }
          this.isDragging = false;
          this.dragPointerId = null;
        }

        this.interactiveHandledDown = false;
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
      cam.centerOn(788, 548);
    }

    private centerCameraSmooth(): void {
      const cam = this.cameras.main;
      cam.pan(788, 548, 280, 'Sine.easeOut');
      cam.zoomTo(this.computeFitZoom(), 280, 'Sine.easeOut');
    }

    override update(_time: number, delta: number): void {
      const dtSec = Math.min(delta, 100) / 1000;

      // Hafif deniz hareketi
      this.waterPhase += dtSec;
      if (this.waterBg) {
        this.waterBg.tilePositionX = Math.sin(this.waterPhase * 0.55) * 6;
        this.waterBg.tilePositionY = Math.cos(this.waterPhase * 0.4) * 4;
      }

      // Bulutların süzülmesi
      for (const cloud of this.clouds) {
        cloud.sprite.x += cloud.speed * dtSec;
        if (cloud.sprite.x > KINGDOM_WAR_MAP_WIDTH + 280) {
          cloud.sprite.x = -280;
        }
      }

      // Görünür kamera penceresi (ekran dışı nesneleri gizlemek için frustum culling)
      const view = this.cameras.main.worldView;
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

      // Köylülerin yumuşak konum geçişi (lerp), Y-sıralama ve ekran dışı gizleme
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

        const dustOffsetX = visual.facingLeft ? -16 : 16;
        visual.dust.setPosition(nx + dustOffsetX, ny - 2);
        visual.dust.setDepth(depth + 2);

        const inView = nx >= left && nx <= right && ny >= top && ny <= bottom;
        visual.sprite.setVisible(inView);
        visual.shadow.setVisible(inView);
        visual.dust.setVisible(visual.isBuildingWork && inView);

        if (visual.id === this.selectedVillagerId) {
          selectedVisual = visual;
        }
      }

      // Seçili köylü halkası (Tiny Swords gold_hl animasyonu)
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
