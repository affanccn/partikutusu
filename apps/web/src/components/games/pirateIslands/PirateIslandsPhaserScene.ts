import {
  PIRATE_ISLANDS_ARENA_HEIGHT,
  PIRATE_ISLANDS_ARENA_WIDTH,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_MORTAR_MAX_RANGE,
  PIRATE_MORTAR_MIN_RANGE,
  getPirateBuildingUpgradeCost,
  type PirateBuildingId,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PirateModuleId,
  type PiratePlotBuildingId,
} from '@parti/shared';
import type PhaserType from 'phaser';
import {
  getFactionAtlasUrls,
  getWorldAtlasUrls,
  REQUIRED_FACTION_ANIMS,
  REQUIRED_WORLD_ANIMS,
} from '../kingdomWar/atlasSpec';
import { attachCanvasCameraGestures } from '../kingdomWar/cameraGestures';
import { computeCoverMinZoom } from '../kingdomWar/cameraViewport';
import { getPirateIslandsAtlasUrls } from './atlasSpec';

export interface PirateSceneCallbacks {
  getInitialPublic: () => PirateIslandsPublicState;
  getInitialPrivate: () => PirateIslandsPrivateState | null;
  currentPlayerId: string;
  onTapGovernor: () => void;
  onTapPlot: (plotIndex: number, buildingId: PiratePlotBuildingId | null) => void;
  onTapExpeditionBoat: () => void;
  onTapEventObject: () => void;
  onSeaTap: (worldX: number, worldY: number) => void;
}

export interface PirateSceneHandle {
  syncState: (
    pub: PirateIslandsPublicState,
    priv: PirateIslandsPrivateState | null,
    focusShipId: string | null,
    mortarAimActive: boolean,
  ) => void;
  resize: (w: number, h: number) => void;
  adjustZoom: (delta: number) => void;
  centerCamera: () => void;
}

const TILE = 64;
const ISLAND_W = 1920; // 30 tiles
const ISLAND_H = 1280; // 20 tiles
const SHIPYARD_W = 1408; // 22 tiles
const SHIPYARD_H = 768; // 12 tiles

const ISLAND_MIN_ZOOM = 0.42;
const ISLAND_MAX_ZOOM = 1.45;

// Ada merkezi ve 4 stratejik arsa konumu (geniş, ferah, yollarla bağlı)
const GOVERNOR_POS = { x: 960, y: 420 };
const PLOT_COORDS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 640, y: 540 }, // Batı-Orta (Ormana yakın)
  { x: 1280, y: 520 }, // Doğu-Orta (Madene yakın)
  { x: 670, y: 830 }, // Güney-Batı (Kumsala yakın)
  { x: 1240, y: 820 }, // Güney-Doğu (İskeleye yakın)
];
const DOCK_POS = { x: 1525, y: 745 };
const MERCHANT_POS = { x: 1640, y: 430 };
const TREASURE_POS = { x: 960, y: 970 };

// İşçilerin gidip çalışacağı doğal kaynak noktaları
const FOREST_WORK_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 430, y: 460 },
  { x: 400, y: 610 },
  { x: 455, y: 745 },
];
const QUARRY_WORK_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 1410, y: 345 },
  { x: 1495, y: 410 },
  { x: 1350, y: 310 },
];
const MARKET_WORK_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 1445, y: 725 },
  { x: 1120, y: 670 },
  { x: 960, y: 575 },
];

const BUILDING_SPRITE: Record<PirateBuildingId, string> = {
  governor: 'bld_governor',
  lumber: 'bld_lumber',
  forge: 'bld_forge',
  market: 'bld_market',
  tavern: 'bld_tavern',
  shipyard: 'bld_shipyard',
};

const BUILDING_LABEL: Record<PirateBuildingId, string> = {
  governor: 'Korsan Konağı',
  lumber: 'Kereste Atölyesi',
  forge: 'Demirhane',
  market: 'Ticaret İskelesi',
  tavern: 'Taverna',
  shipyard: 'Tersane',
};

const MODULE_SPRITE: Record<PirateModuleId, string> = {
  cannon: 'mod_cannon',
  mortar: 'mod_mortar',
  armor: 'mod_armor',
  sail: 'mod_sail',
  crew: 'mod_crew',
};

// Tersane gemisinin etrafında temiz dairesel donanım soketleri (gemiyi kapatmadan üstünde/kenarında)
const SHIPYARD_SOCKET_OFFSETS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: -115, dy: 28 },
  { dx: 115, dy: 28 },
  { dx: 0, dy: -115 },
  { dx: -102, dy: -56 },
  { dx: 102, dy: -56 },
  { dx: -72, dy: 96 },
  { dx: 72, dy: 96 },
  { dx: 0, dy: 110 },
  { dx: -158, dy: -14 },
  { dx: 158, dy: -14 },
];

interface PillLabel {
  container: PhaserType.GameObjects.Container;
  bg: PhaserType.GameObjects.Graphics;
  text: PhaserType.GameObjects.Text;
  borderColor: number;
}

interface PlotVisual {
  plotIndex: number;
  x: number;
  y: number;
  emptyFrame: PhaserType.GameObjects.Graphics;
  emptyPill: PillLabel;
  shadow: PhaserType.GameObjects.Image;
  buildingImg: PhaserType.GameObjects.Image;
  label: PillLabel;
  upgradeArrow: PhaserType.GameObjects.Container;
  progBg: PhaserType.GameObjects.Graphics;
  progFill: PhaserType.GameObjects.Rectangle;
  progText: PhaserType.GameObjects.Text;
  dust: PhaserType.GameObjects.Sprite;
}

type WorkerRole = 'idle' | 'lumber' | 'forge' | 'market';

interface IslandWorkerAgent {
  sprite: PhaserType.GameObjects.Sprite;
  shadow: PhaserType.GameObjects.Image;
  role: WorkerRole;
  homeX: number;
  homeY: number;
  workX: number;
  workY: number;
  state: 'to_work' | 'working' | 'to_home' | 'idle_wander';
  stateTimer: number;
  speed: number;
  currentAnim: string;
}

interface ShipVisual {
  container: PhaserType.GameObjects.Container;
  shadow: PhaserType.GameObjects.Image;
  hull: PhaserType.GameObjects.Image;
  hpBg: PhaserType.GameObjects.Rectangle;
  hpFill: PhaserType.GameObjects.Rectangle;
  namePill: PhaserType.GameObjects.Text;
  lastPortFireAt: number;
  lastStarboardFireAt: number;
  recoilX: number;
  recoilY: number;
  wasAlive: boolean;
}

const PAWN_ANIM_PREFIXES = new Set([
  'pawn_idle',
  'pawn_run',
  'pawn_run_axe',
  'pawn_run_pickaxe',
  'pawn_run_wood',
  'pawn_run_gold',
  'pawn_chop',
  'pawn_mine',
]);

export function createPirateIslandsSceneClass(
  Phaser: typeof PhaserType,
  callbacks: PirateSceneCallbacks,
  onHandleReady: (handle: PirateSceneHandle) => void,
) {
  return class PirateIslandsPhaserScene extends Phaser.Scene {
    private pubState: PirateIslandsPublicState = callbacks.getInitialPublic();
    private privState: PirateIslandsPrivateState | null = callbacks.getInitialPrivate();
    private focusShipId: string | null = null;
    private mortarAimActive = false;

    private activePhaseBuilt: PirateIslandsPublicState['phase'] | null = null;
    private waterTile: PhaserType.GameObjects.TileSprite | null = null;
    private waterPhase = 0;
    private clouds: Array<{ sprite: PhaserType.GameObjects.Image; speed: number }> = [];
    private detachGestures: (() => void) | null = null;

    // Ada sahnesi nesneleri
    private islandLayer: PhaserType.GameObjects.Container | null = null;
    private governorImg: PhaserType.GameObjects.Image | null = null;
    private governorLabel: PillLabel | null = null;
    private governorArrow: PhaserType.GameObjects.Container | null = null;
    private govProgBg: PhaserType.GameObjects.Graphics | null = null;
    private govProgFill: PhaserType.GameObjects.Rectangle | null = null;
    private govProgText: PhaserType.GameObjects.Text | null = null;
    private govDust: PhaserType.GameObjects.Sprite | null = null;
    private plotVisuals: PlotVisual[] = [];
    private workerAgents: IslandWorkerAgent[] = [];
    private workerSignature = '';
    private expBoat: PhaserType.GameObjects.Image | null = null;
    private expBoatShadow: PhaserType.GameObjects.Image | null = null;
    private expBoatLabel: PillLabel | null = null;
    private stormOverlay: PhaserType.GameObjects.Rectangle | null = null;
    private stormRainGfx: PhaserType.GameObjects.Graphics | null = null;
    private merchantShipSprite: PhaserType.GameObjects.Image | null = null;
    private merchantLabel: PillLabel | null = null;
    private treasureChestSprite: PhaserType.GameObjects.Image | null = null;
    private treasureGlow: PhaserType.GameObjects.Sprite | null = null;
    private treasureLabel: PillLabel | null = null;
    private floatTimer = 0;
    private rainOffset = 0;

    // Tersane sahnesi nesneleri
    private shipyardLayer: PhaserType.GameObjects.Container | null = null;
    private shipyardHullImg: PhaserType.GameObjects.Image | null = null;
    private shipyardHullShadow: PhaserType.GameObjects.Image | null = null;
    private shipyardSockets: PhaserType.GameObjects.Container[] = [];
    private lastShipyardModCount = 0;

    // Deniz Savaşı sahnesi nesneleri
    private battleLayer: PhaserType.GameObjects.Container | null = null;
    private battleGfx: PhaserType.GameObjects.Graphics | null = null;
    private battleOverlayGfx: PhaserType.GameObjects.Graphics | null = null;
    private shipVisuals = new Map<string, ShipVisual>();
    private projSprites = new Map<
      string,
      { img: PhaserType.GameObjects.Image; shadow: PhaserType.GameObjects.Ellipse }
    >();
    private seenCombatEvents = new Set<number>();
    private wakeTimer = 0;
    private isDraggingSea = false;
    private lastDragSentAt = 0;
    private battleCamX = PIRATE_ISLANDS_ARENA_WIDTH / 2;
    private battleCamY = PIRATE_ISLANDS_ARENA_HEIGHT / 2;

    constructor() {
      super({ key: 'PirateIslandsPhaserScene' });
    }

    preload(): void {
      const worldUrls = getWorldAtlasUrls();
      const pirateUrls = getPirateIslandsAtlasUrls();
      const factionUrls = getFactionAtlasUrls('blue');
      if (!this.textures.exists('world')) {
        this.load.atlas('world', worldUrls.png, worldUrls.json);
      }
      if (!this.textures.exists('pirate')) {
        this.load.atlas('pirate', pirateUrls.png, pirateUrls.json);
      }
      if (!this.textures.exists('faction_blue')) {
        this.load.atlas('faction_blue', factionUrls.png, factionUrls.json);
      }
    }

    create(): void {
      this.createAnims();
      this.rebuildForPhase(this.pubState.phase);
      this.syncVisuals();

      this.input.on('pointerdown', (pointer: PhaserType.Input.Pointer) => {
        if (this.pubState.phase !== 'BATTLE') return;
        this.isDraggingSea = true;
        this.emitSeaPointer(pointer);
      });
      this.input.on('pointermove', (pointer: PhaserType.Input.Pointer) => {
        if (this.pubState.phase !== 'BATTLE' || !this.isDraggingSea || this.mortarAimActive) return;
        const now = performance.now();
        if (now - this.lastDragSentAt < 140) return;
        this.lastDragSentAt = now;
        this.emitSeaPointer(pointer);
      });
      this.input.on('pointerup', () => {
        this.isDraggingSea = false;
      });

      this.events.once('shutdown', () => {
        this.detachGestures?.();
        this.detachGestures = null;
      });

      onHandleReady({
        syncState: (pub, priv, focusShipId, mortarAimActive) => {
          this.pubState = pub;
          this.privState = priv;
          this.focusShipId = focusShipId;
          this.mortarAimActive = mortarAimActive;
          if (!this.scene || !this.scene.isActive()) return;
          if (this.activePhaseBuilt !== pub.phase) {
            this.rebuildForPhase(pub.phase);
          }
          this.syncVisuals();
        },
        resize: (w, h) => {
          if (!this.scale || w <= 0 || h <= 0) return;
          this.scale.resize(w, h);
          this.fitCamera();
        },
        adjustZoom: (delta) => {
          const cam = this.cameras?.main;
          if (!cam || this.pubState.phase !== 'ISLAND') return;
          const minZ = computeCoverMinZoom(
            this.scale.width,
            this.scale.height,
            ISLAND_W,
            ISLAND_H,
            ISLAND_MIN_ZOOM,
          );
          cam.setZoom(Phaser.Math.Clamp(cam.zoom + delta, minZ, ISLAND_MAX_ZOOM));
        },
        centerCamera: () => {
          this.fitCamera();
        },
      });
    }

    private createAnims(): void {
      for (const spec of REQUIRED_WORLD_ANIMS) {
        const key = `pi_${spec.prefix}`;
        if (this.anims.exists(key)) continue;
        const tex = this.textures.get('world');
        const frames: Array<{ key: string; frame: string }> = [];
        let ok = true;
        for (let i = 0; i < spec.count; i += 1) {
          const fname = `${spec.prefix}_${i}`;
          if (!tex.has(fname)) {
            ok = false;
            break;
          }
          frames.push({ key: 'world', frame: fname });
        }
        if (ok) {
          this.anims.create({
            key,
            frames,
            frameRate: spec.frameRate,
            repeat: spec.repeat ?? -1,
          });
        }
      }

      if (this.textures.exists('faction_blue')) {
        const fTex = this.textures.get('faction_blue');
        for (const spec of REQUIRED_FACTION_ANIMS) {
          if (!PAWN_ANIM_PREFIXES.has(spec.prefix)) continue;
          const key = `pi_${spec.prefix}`;
          if (this.anims.exists(key)) continue;
          const frames: Array<{ key: string; frame: string }> = [];
          let ok = true;
          for (let i = 0; i < spec.count; i += 1) {
            const fname = `${spec.prefix}_${i}`;
            if (!fTex.has(fname)) {
              ok = false;
              break;
            }
            frames.push({ key: 'faction_blue', frame: fname });
          }
          if (ok) {
            this.anims.create({
              key,
              frames,
              frameRate: spec.frameRate,
              repeat: spec.repeat ?? -1,
            });
          }
        }
      }
    }

    private createPillLabel(
      x: number,
      y: number,
      initialText: string,
      borderColor = 0xfbbf24,
      textColor = '#FEF3C7',
      depth = 34,
    ): PillLabel {
      const container = this.add.container(x, y).setDepth(depth);
      const bg = this.add.graphics();
      const text = this.add
        .text(0, 0, initialText, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: textColor,
          resolution: 2,
        })
        .setOrigin(0.5);
      container.add([bg, text]);
      const pill: PillLabel = { container, bg, text, borderColor };
      this.redrawPillLabel(pill, initialText);
      return pill;
    }

    private redrawPillLabel(pill: PillLabel, labelText: string, borderColor?: number): void {
      if (borderColor !== undefined) pill.borderColor = borderColor;
      pill.text.setText(labelText);
      const w = Math.max(82, pill.text.width + 20);
      const h = 26;
      pill.bg.clear();
      pill.bg.fillStyle(0x0b172a, 0.9);
      pill.bg.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      pill.bg.lineStyle(2, pill.borderColor, 0.92);
      pill.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    }

    private createUpgradeArrow(x: number, y: number): PhaserType.GameObjects.Container {
      const c = this.add.container(x, y).setDepth(42).setVisible(false);
      const g = this.add.graphics();
      g.fillStyle(0x10b981, 0.96);
      g.lineStyle(2, 0xd1fae5, 1);
      g.fillCircle(0, 0, 15);
      g.strokeCircle(0, 0, 15);
      const t = this.add
        .text(0, -1, '▲', {
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#022C22',
          resolution: 2,
        })
        .setOrigin(0.5);
      c.add([g, t]);
      this.tweens.add({
        targets: c,
        y: y - 10,
        duration: 680,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      return c;
    }

    private emitSeaPointer(pointer: PhaserType.Input.Pointer): void {
      const pt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const wx = Phaser.Math.Clamp(pt.x, 0, PIRATE_ISLANDS_ARENA_WIDTH);
      const wy = Phaser.Math.Clamp(pt.y, 0, PIRATE_ISLANDS_ARENA_HEIGHT);
      callbacks.onSeaTap(wx, wy);
    }

    private clearAllLayers(): void {
      this.detachGestures?.();
      this.detachGestures = null;
      this.waterTile?.destroy();
      this.waterTile = null;
      this.clouds.forEach((c) => c.sprite.destroy());
      this.clouds = [];
      this.islandLayer?.destroy(true);
      this.islandLayer = null;
      this.plotVisuals = [];
      this.workerAgents = [];
      this.workerSignature = '';
      this.shipyardLayer?.destroy(true);
      this.shipyardLayer = null;
      this.shipyardSockets = [];
      this.battleLayer?.destroy(true);
      this.battleLayer = null;
      this.battleGfx = null;
      this.battleOverlayGfx = null;
      this.shipVisuals.clear();
      this.projSprites.clear();
    }

    private rebuildForPhase(phase: PirateIslandsPublicState['phase']): void {
      this.clearAllLayers();
      this.activePhaseBuilt = phase;

      if (phase === 'ISLAND') {
        this.buildIslandPhase();
      } else if (phase === 'SHIPYARD') {
        this.buildShipyardPhase();
      } else {
        this.buildBattlePhase();
      }
      this.fitCamera();
    }

    private buildClouds(worldW: number, worldH: number, count = 5): void {
      for (let i = 0; i < count; i += 1) {
        const frame = i % 2 === 0 ? 'cloud_1' : 'cloud_2';
        const sp = this.add
          .image((i * worldW) / count + 140, 80 + (i % 3) * (worldH * 0.24), 'world', frame)
          .setAlpha(0.26)
          .setScale(1.25)
          .setDepth(92);
        this.clouds.push({ sprite: sp, speed: 10 + i * 3.5 });
      }
    }

    // ==================== FAZ 1: YAŞAYAN KORSAN ADASI (TINY SWORDS + KORSAN) ====================
    private buildIslandPhase(): void {
      this.waterTile = this.add
        .tileSprite(0, 0, ISLAND_W, ISLAND_H, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      const layer = this.add.container(0, 0).setDepth(2);
      this.islandLayer = layer;

      // Organik ada haritası (ana kara + kuzey çıkıntısı + doğu iskele burnu)
      const isLand = (c: number, r: number): boolean => {
        if (c < 4 || c > 24 || r < 2 || r > 16) return false;
        // Köşeleri yuvarlatarak organik kıyı şeridi oluştur
        if ((c === 4 || c === 24) && (r <= 4 || r >= 14)) return false;
        if ((c === 5 || c === 23) && (r === 2 || r === 16)) return false;
        // Güney-doğu koyu (sefer teknesi & tüccar gemisi için açık liman koyu)
        if (c >= 23 && r >= 11) return false;
        if (c >= 24 && r >= 8) return false;
        return true;
      };

      // 1. Kıyı Köpüğü (suyla buluşan her kara kenarında animasyonlu Tiny Swords köpük)
      let foamIdx = 0;
      for (let r = 2; r <= 16; r += 1) {
        for (let c = 4; c <= 24; c += 1) {
          if (!isLand(c, r)) continue;
          const touchesWater =
            !isLand(c - 1, r) || !isLand(c + 1, r) || !isLand(c, r - 1) || !isLand(c, r + 1);
          if (!touchesWater) continue;
          const f = this.add
            .sprite(c * TILE + TILE / 2, r * TILE + TILE / 2, 'world', 'water_foam_0')
            .setAlpha(0.92)
            .setDepth(3);
          if (this.anims.exists('pi_water_foam')) {
            f.play({ key: 'pi_water_foam', startFrame: foamIdx % 16 });
          }
          foamIdx += 3;
          layer.add(f);
        }
      }

      // 2. Ana Çimen Ada Karoları (9-slice kenarlı)
      for (let r = 2; r <= 16; r += 1) {
        for (let c = 4; c <= 24; c += 1) {
          if (!isLand(c, r)) continue;
          const left = isLand(c - 1, r);
          const right = isLand(c + 1, r);
          const up = isLand(c, r - 1);
          const down = isLand(c, r + 1);
          const tc = !left ? 0 : !right ? 2 : 1;
          const tr = !up ? 0 : !down ? 2 : 1;
          const tile = this.add
            .image(c * TILE, r * TILE, 'world', `tile_c${tc}_r${tr}`)
            .setOrigin(0, 0)
            .setDepth(5);
          layer.add(tile);
        }
      }

      // 3. Yükseltilmiş Plato (Korsan Konağı'nın oturduğu görkemli tepe: col 12..17, row 4..7)
      const pMinC = 12;
      const pMaxC = 17;
      const pMinR = 4;
      const pMaxR = 7;
      for (let r = pMinR; r <= pMaxR; r += 1) {
        for (let c = pMinC; c <= pMaxC; c += 1) {
          const tc = c === pMinC ? 5 : c === pMaxC ? 7 : 6;
          const tr = r === pMinR ? 0 : r === pMaxR ? 2 : 1;
          layer.add(
            this.add
              .image(c * TILE, r * TILE, 'world', `tile_c${tc}_r${tr}`)
              .setOrigin(0, 0)
              .setDepth(6),
          );
        }
      }

      // 4. Batı Orman Zemini (Kereste biyomu: col 5..8, row 6..12)
      for (let r = 6; r <= 12; r += 1) {
        for (let c = 5; c <= 8; c += 1) {
          const tc = c === 5 ? 0 : c === 8 ? 2 : 1;
          const tr = r === 6 ? 0 : r === 12 ? 2 : 1;
          layer.add(
            this.add
              .image(c * TILE, r * TILE, 'world', `forest_floor_c${tc}_r${tr}`)
              .setOrigin(0, 0)
              .setDepth(6)
              .setAlpha(0.88),
          );
        }
      }

      // 5. Toprak Yol Ağı (Konak önünden 4 arsaya ve doğu iskeleye)
      const paintDirtRect = (c0: number, r0: number, c1: number, r1: number) => {
        for (let r = r0; r <= r1; r += 1) {
          for (let c = c0; c <= c1; c += 1) {
            const tc = c === c0 ? 0 : c === c1 ? 2 : 1;
            const tr = r === r0 ? 0 : r === r1 ? 2 : 1;
            layer.add(
              this.add
                .image(c * TILE, r * TILE, 'world', `dirt_c${tc}_r${tr}`)
                .setOrigin(0, 0)
                .setDepth(7)
                .setAlpha(0.92),
            );
          }
        }
      };
      // Merkez meydan ve yollar
      paintDirtRect(14, 9, 15, 13);
      paintDirtRect(9, 10, 22, 11);
      paintDirtRect(9, 8, 10, 13);
      paintDirtRect(19, 8, 20, 13);

      // 6. Deniz Kayalıkları (açık denizde hareketli köpüklü resifler)
      [
        { x: 155, y: 240 },
        { x: 185, y: 980 },
        { x: 1750, y: 245 },
        { x: 1740, y: 1050 },
        { x: 960, y: 1185 },
      ].forEach((pos, idx) => {
        const wr = this.add.sprite(pos.x, pos.y, 'world', 'water_rock_0').setScale(1.3).setDepth(4);
        if (this.anims.exists('pi_water_rock')) {
          wr.play({ key: 'pi_water_rock', startFrame: (idx * 4) % 16 });
        }
        layer.add(wr);
      });

      // 7. Kuzey-Doğu Altın & Demir Madeni (parlayan Tiny Swords altın taşları + kayalar)
      [
        { x: 1410, y: 315, frame: 'gold_stone_1', s: 1.05 },
        { x: 1485, y: 365, frame: 'gold_stone_2', s: 1.0 },
        { x: 1345, y: 280, frame: 'gold_stone_3', s: 0.95 },
        { x: 1525, y: 295, frame: 'rock_1', s: 1.05 },
        { x: 1445, y: 255, frame: 'rock_3', s: 0.95 },
      ].forEach((st, idx) => {
        layer.add(
          this.add
            .image(st.x, st.y, 'world', st.frame)
            .setScale(st.s)
            .setDepth(10 + idx * 0.1),
        );
        if (st.frame.startsWith('gold_stone') && this.anims.exists('pi_gold_hl')) {
          const hl = this.add
            .sprite(st.x, st.y - 6, 'world', 'gold_hl_0')
            .setScale(0.95)
            .setDepth(12);
          hl.play({ key: 'pi_gold_hl', startFrame: idx * 2 });
          layer.add(hl);
        }
      });

      // 8. Batı Ormanı & Çevre Bitki Örtüsü (sallanan ağaçlar, çalılar, palmiyeler, kütükler)
      const trees: ReadonlyArray<{ x: number; y: number; anim: string; frame: string; s: number }> =
        [
          { x: 390, y: 395, anim: 'pi_tree1', frame: 'tree1_0', s: 0.95 },
          { x: 475, y: 350, anim: 'pi_tree2', frame: 'tree2_0', s: 0.92 },
          { x: 365, y: 525, anim: 'pi_tree3', frame: 'tree3_0', s: 0.96 },
          { x: 445, y: 635, anim: 'pi_tree4', frame: 'tree4_0', s: 0.92 },
          { x: 380, y: 760, anim: 'pi_tree1', frame: 'tree1_0', s: 0.95 },
          { x: 480, y: 865, anim: 'pi_tree2', frame: 'tree2_0', s: 0.88 },
          { x: 640, y: 265, anim: 'pi_tree3', frame: 'tree3_0', s: 0.9 },
          { x: 1215, y: 245, anim: 'pi_tree4', frame: 'tree4_0', s: 0.9 },
          { x: 545, y: 955, anim: 'pi_bush1', frame: 'bush1_0', s: 1.05 },
          { x: 1365, y: 945, anim: 'pi_bush2', frame: 'bush2_0', s: 1.05 },
          { x: 760, y: 280, anim: 'pi_bush1', frame: 'bush1_0', s: 0.95 },
        ];
      trees.forEach((t, idx) => {
        const sp = this.add
          .sprite(t.x, t.y, 'world', t.frame)
          .setScale(t.s)
          .setDepth(11 + t.y * 0.005);
        if (this.anims.exists(t.anim)) {
          sp.play({ key: t.anim, startFrame: idx % 8 });
        }
        layer.add(sp);
      });

      // Tropik Korsan Palmiyeleri, Kütükler ve Deniz Feneri
      layer.add(this.add.image(490, 930, 'pirate', 'decor_palm').setScale(1.9).setDepth(18));
      layer.add(this.add.image(1125, 965, 'pirate', 'decor_palm_lean').setScale(1.85).setDepth(18));
      layer.add(this.add.image(800, 975, 'pirate', 'decor_palm').setScale(1.75).setDepth(18));
      layer.add(this.add.image(505, 510, 'world', 'stump_1').setDepth(10));
      layer.add(this.add.image(485, 725, 'world', 'stump_2').setDepth(10));
      layer.add(this.add.image(1490, 565, 'pirate', 'bld_lighthouse').setScale(2.15).setDepth(19));
      layer.add(this.add.image(830, 445, 'pirate', 'flag_pirate').setScale(0.95).setDepth(18));
      layer.add(this.add.image(1090, 445, 'pirate', 'flag_pirate').setScale(0.95).setDepth(18));

      // 9. Merkez Korsan Konağı (Plato üzerinde büyük, gölgeli, tıklanabilir)
      const govShadow = this.add
        .image(GOVERNOR_POS.x, GOVERNOR_POS.y + 46, 'world', 'shadow')
        .setScale(1.7, 1.0)
        .setAlpha(0.55)
        .setDepth(21);
      this.governorImg = this.add
        .image(GOVERNOR_POS.x, GOVERNOR_POS.y, 'pirate', 'bld_governor')
        .setScale(2.75)
        .setDepth(22)
        .setInteractive({ useHandCursor: true });
      this.governorImg.on('pointerdown', () => {
        this.tweens.add({
          targets: this.governorImg,
          scaleX: (this.governorImg?.scaleX ?? 2.75) * 1.05,
          scaleY: (this.governorImg?.scaleY ?? 2.75) * 1.05,
          duration: 90,
          yoyo: true,
        });
        callbacks.onTapGovernor();
      });

      this.governorLabel = this.createPillLabel(
        GOVERNOR_POS.x,
        GOVERNOR_POS.y + 78,
        'Korsan Konağı Sv.1',
        0xfbbf24,
        '#FEF3C7',
        34,
      );
      this.governorArrow = this.createUpgradeArrow(GOVERNOR_POS.x + 68, GOVERNOR_POS.y - 54);

      this.govProgBg = this.add.graphics().setDepth(35).setVisible(false);
      this.govProgFill = this.add
        .rectangle(GOVERNOR_POS.x - 52, GOVERNOR_POS.y - 84, 0, 10, 0x22c55e, 1)
        .setOrigin(0, 0.5)
        .setDepth(36)
        .setVisible(false);
      this.govProgText = this.add
        .text(GOVERNOR_POS.x, GOVERNOR_POS.y - 102, '', {
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#BBF7D0',
          stroke: '#020617',
          strokeThickness: 3,
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(37)
        .setVisible(false);
      this.govDust = this.add
        .sprite(GOVERNOR_POS.x, GOVERNOR_POS.y + 20, 'world', 'dust_0')
        .setScale(1.7)
        .setDepth(38)
        .setVisible(false);

      layer.add([
        govShadow,
        this.governorImg,
        this.governorLabel.container,
        this.governorArrow,
        this.govProgBg,
        this.govProgFill,
        this.govProgText,
        this.govDust,
      ]);

      // 10. 4 Stratejik İnşa Arsası (temiz temel çerçevesi + gölge + bina + yükseltme oku)
      this.plotVisuals = PLOT_COORDS.map((coord, idx) => {
        // Arsa taban zemini
        for (let dc = -1; dc <= 1; dc += 1) {
          layer.add(
            this.add
              .image(coord.x + dc * 48, coord.y + 18, 'world', 'dirt_c1_r1')
              .setScale(0.95)
              .setDepth(8),
          );
        }

        const emptyFrame = this.add.graphics().setDepth(14);
        emptyFrame.fillStyle(0xfbbf24, 0.12);
        emptyFrame.fillRoundedRect(coord.x - 66, coord.y - 44, 132, 96, 16);
        emptyFrame.lineStyle(3, 0xfbbf24, 0.85);
        emptyFrame.strokeRoundedRect(coord.x - 66, coord.y - 44, 132, 96, 16);

        const emptyPill = this.createPillLabel(
          coord.x,
          coord.y + 4,
          '+ Bina Kur',
          0xfbbf24,
          '#FDE68A',
          26,
        );

        const hitZone = this.add
          .zone(coord.x, coord.y, 175, 155)
          .setDepth(30)
          .setInteractive({ useHandCursor: true });
        hitZone.on('pointerdown', () => {
          const bId = this.privState?.plots[idx] ?? null;
          callbacks.onTapPlot(idx, bId);
        });

        const shadow = this.add
          .image(coord.x, coord.y + 42, 'world', 'shadow')
          .setScale(1.45, 0.88)
          .setAlpha(0.52)
          .setDepth(21)
          .setVisible(false);
        const buildingImg = this.add
          .image(coord.x, coord.y, 'pirate', 'bld_lumber')
          .setScale(2.6)
          .setDepth(22 + coord.y * 0.005)
          .setVisible(false);
        const label = this.createPillLabel(coord.x, coord.y + 74, '', 0x38bdf8, '#F8FAFC', 34);
        label.container.setVisible(false);
        const upgradeArrow = this.createUpgradeArrow(coord.x + 62, coord.y - 50);

        const progBg = this.add.graphics().setDepth(35).setVisible(false);
        const progFill = this.add
          .rectangle(coord.x - 48, coord.y - 76, 0, 10, 0x22c55e, 1)
          .setOrigin(0, 0.5)
          .setDepth(36)
          .setVisible(false);
        const progText = this.add
          .text(coord.x, coord.y - 94, '', {
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#BBF7D0',
            stroke: '#020617',
            strokeThickness: 3,
            resolution: 2,
          })
          .setOrigin(0.5)
          .setDepth(37)
          .setVisible(false);
        const dust = this.add
          .sprite(coord.x, coord.y + 18, 'world', 'dust_0')
          .setScale(1.55)
          .setDepth(38)
          .setVisible(false);

        layer.add([
          emptyFrame,
          emptyPill.container,
          hitZone,
          shadow,
          buildingImg,
          label.container,
          upgradeArrow,
          progBg,
          progFill,
          progText,
          dust,
        ]);

        return {
          plotIndex: idx,
          x: coord.x,
          y: coord.y,
          emptyFrame,
          emptyPill,
          shadow,
          buildingImg,
          label,
          upgradeArrow,
          progBg,
          progFill,
          progText,
          dust,
        };
      });

      // 11. Doğu Liman İskelesi & Küçük Sefer Teknesi
      layer.add(
        this.add.image(DOCK_POS.x, DOCK_POS.y, 'pirate', 'island_dock').setScale(2.35).setDepth(18),
      );
      this.expBoatShadow = this.add
        .image(DOCK_POS.x + 98, DOCK_POS.y + 38, 'world', 'shadow')
        .setScale(1.25, 0.72)
        .setAlpha(0.45)
        .setDepth(19);
      this.expBoat = this.add
        .image(DOCK_POS.x + 98, DOCK_POS.y + 8, 'pirate', 'hull_fast')
        .setScale(2.35)
        .setDepth(24)
        .setInteractive({ useHandCursor: true });
      this.expBoat.on('pointerdown', () => callbacks.onTapExpeditionBoat());
      this.expBoatLabel = this.createPillLabel(
        DOCK_POS.x + 98,
        DOCK_POS.y + 66,
        'Sefer Teknesi',
        0x38bdf8,
        '#BAE6FD',
        34,
      );
      layer.add([this.expBoatShadow, this.expBoat, this.expBoatLabel.container]);

      // 12. Dinamik Olay Nesneleri (Tüccar Gemisi, Hazine Sandığı, Fırtına Yağmuru)
      this.merchantShipSprite = this.add
        .image(MERCHANT_POS.x, MERCHANT_POS.y, 'pirate', 'hull_balanced')
        .setScale(2.8)
        .setTint(0xfde68a)
        .setDepth(27)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.merchantShipSprite.on('pointerdown', () => callbacks.onTapEventObject());
      this.merchantLabel = this.createPillLabel(
        MERCHANT_POS.x,
        MERCHANT_POS.y + 72,
        'Tüccar! Dokun',
        0xfbbf24,
        '#FEF3C7',
        36,
      );
      this.merchantLabel.container.setVisible(false);

      this.treasureGlow = this.add
        .sprite(TREASURE_POS.x, TREASURE_POS.y, 'world', 'gold_hl_0')
        .setScale(2.1)
        .setDepth(24)
        .setVisible(false);
      if (this.anims.exists('pi_gold_hl')) this.treasureGlow.play('pi_gold_hl');

      this.treasureChestSprite = this.add
        .image(TREASURE_POS.x, TREASURE_POS.y, 'pirate', 'treasure_chest')
        .setScale(2.25)
        .setDepth(26)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.treasureChestSprite.on('pointerdown', () => callbacks.onTapEventObject());
      this.treasureLabel = this.createPillLabel(
        TREASURE_POS.x,
        TREASURE_POS.y + 56,
        'Hazine! Dokun',
        0xfbbf24,
        '#FEF08A',
        36,
      );
      this.treasureLabel.container.setVisible(false);

      this.stormOverlay = this.add
        .rectangle(ISLAND_W / 2, ISLAND_H / 2, ISLAND_W, ISLAND_H, 0x071324, 0.36)
        .setDepth(85)
        .setVisible(false);
      this.stormRainGfx = this.add.graphics().setDepth(86).setVisible(false);

      layer.add([
        this.merchantShipSprite,
        this.merchantLabel.container,
        this.treasureGlow,
        this.treasureChestSprite,
        this.treasureLabel.container,
        this.stormOverlay,
        this.stormRainGfx,
      ]);

      this.buildClouds(ISLAND_W, ISLAND_H, 5);

      // Kingdom War kamera kaydırma + kıstırma yakınlaştırma desteği
      const cam = this.cameras.main;
      const canvas = this.game.canvas;
      if (canvas) {
        this.detachGestures = attachCanvasCameraGestures({
          canvas,
          getScaleSize: () => ({ width: this.scale.width, height: this.scale.height }),
          camera: cam,
          getMinZoom: () =>
            computeCoverMinZoom(
              this.scale.width,
              this.scale.height,
              ISLAND_W,
              ISLAND_H,
              ISLAND_MIN_ZOOM,
            ),
          maxZoom: ISLAND_MAX_ZOOM,
          onTap: () => {},
        });
      }
    }

    // ==================== FAZ 2: KIYI TERSANESİ DİORAMASI ====================
    private buildShipyardPhase(): void {
      this.waterTile = this.add
        .tileSprite(0, 0, SHIPYARD_W, SHIPYARD_H, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      const layer = this.add.container(0, 0).setDepth(5);
      this.shipyardLayer = layer;

      // Sol kıyıda gerçek Tiny Swords çimen/uçurum tersane limanı (col 0..6, row 1..10)
      for (let r = 1; r <= 10; r += 1) {
        for (let c = 0; c <= 6; c += 1) {
          if (c === 6 && (r <= 2 || r >= 9)) continue;
          const isEdgeRight = c === 6 || (c === 5 && (r <= 2 || r >= 9));
          if (isEdgeRight || r === 1 || r === 10) {
            const foam = this.add
              .sprite(c * TILE + TILE / 2, r * TILE + TILE / 2, 'world', 'water_foam_0')
              .setAlpha(0.9)
              .setDepth(3);
            if (this.anims.exists('pi_water_foam')) {
              foam.play({ key: 'pi_water_foam', startFrame: (r * 3 + c) % 16 });
            }
            layer.add(foam);
          }
          const tc = c === 0 ? 1 : isEdgeRight ? 2 : 1;
          const tr = r === 1 ? 0 : r === 10 ? 2 : 1;
          layer.add(
            this.add
              .image(c * TILE, r * TILE, 'world', `tile_c${tc}_r${tr}`)
              .setOrigin(0, 0)
              .setDepth(5),
          );
        }
      }

      // Kıyı ağaçları, deniz feneri, tersane vinci ve iskele
      [
        { x: 115, y: 185, anim: 'pi_tree1', frame: 'tree1_0', s: 0.9 },
        { x: 240, y: 150, anim: 'pi_tree2', frame: 'tree2_0', s: 0.85 },
        { x: 135, y: 540, anim: 'pi_tree3', frame: 'tree3_0', s: 0.9 },
      ].forEach((t, idx) => {
        const sp = this.add.sprite(t.x, t.y, 'world', t.frame).setScale(t.s).setDepth(10);
        if (this.anims.exists(t.anim)) sp.play({ key: t.anim, startFrame: idx * 2 });
        layer.add(sp);
      });

      layer.add(this.add.image(330, 190, 'pirate', 'bld_lighthouse').setScale(2.15).setDepth(11));
      layer.add(this.add.image(285, 345, 'pirate', 'bld_shipyard').setScale(2.55).setDepth(12));
      layer.add(this.add.image(445, 365, 'pirate', 'island_dock').setScale(2.5).setDepth(11));
      layer.add(this.add.image(205, 470, 'pirate', 'decor_palm').setScale(1.8).setDepth(12));

      // İskelede çalışan 2 tersane ustası
      if (this.textures.exists('faction_blue')) {
        [
          { x: 355, y: 395, anim: 'pi_pawn_chop' },
          { x: 395, y: 340, anim: 'pi_pawn_idle' },
        ].forEach((w) => {
          const p = this.add.sprite(w.x, w.y, 'faction_blue', 'pawn_idle_0').setDepth(14);
          if (this.anims.exists(w.anim)) p.play(w.anim);
          layer.add(p);
        });
      }

      // Sağ açık denizde animasyonlu resif kayaları
      [
        { x: 1190, y: 180 },
        { x: 1255, y: 475 },
        { x: 960, y: 145 },
      ].forEach((pos, idx) => {
        const wr = this.add.sprite(pos.x, pos.y, 'world', 'water_rock_0').setScale(1.3).setDepth(4);
        if (this.anims.exists('pi_water_rock')) {
          wr.play({ key: 'pi_water_rock', startFrame: (idx * 5) % 16 });
        }
        layer.add(wr);
      });

      // Merkezde büyük, gölgeli gemi (tersane önizleme odağı — alt çekmecenin üstünde net görünür)
      const cx = SHIPYARD_W * 0.56;
      const cy = SHIPYARD_H * 0.34;

      this.shipyardHullShadow = this.add
        .image(cx, cy + 78, 'world', 'shadow')
        .setScale(2.9, 1.35)
        .setAlpha(0.55)
        .setDepth(12);
      this.shipyardHullImg = this.add
        .image(cx, cy, 'pirate', 'hull_fast')
        .setScale(4.0)
        .setDepth(16);

      layer.add([this.shipyardHullShadow, this.shipyardHullImg]);
      this.buildClouds(SHIPYARD_W, SHIPYARD_H, 4);
    }

    // ==================== FAZ 3: TAKTİKSEL DENİZ SAVAŞI ARENASI ====================
    private buildBattlePhase(): void {
      this.waterTile = this.add
        .tileSprite(
          0,
          0,
          PIRATE_ISLANDS_ARENA_WIDTH,
          PIRATE_ISLANDS_ARENA_HEIGHT,
          'world',
          'water_bg',
        )
        .setOrigin(0, 0)
        .setDepth(0);

      const layer = this.add.container(0, 0).setDepth(4);
      this.battleLayer = layer;
      this.battleGfx = this.add.graphics().setDepth(14);
      this.battleOverlayGfx = this.add.graphics().setDepth(60);
      layer.add([this.battleGfx, this.battleOverlayGfx]);

      // Gerçekçi Tiny Swords köpüklü adalar, uçurumlar ve kafatası kayalıkları
      for (const obs of this.pubState.obstacles) {
        const foam = this.add
          .sprite(obs.x, obs.y + 10, 'world', 'water_foam_0')
          .setScale((obs.radius * 2.55) / 192)
          .setAlpha(0.92)
          .setDepth(5);
        if (this.anims.exists('pi_water_foam')) foam.play('pi_water_foam');

        const shadow = this.add
          .image(obs.x, obs.y + obs.radius * 0.35, 'world', 'shadow')
          .setScale((obs.radius * 2.1) / 128, (obs.radius * 1.15) / 128)
          .setAlpha(0.42)
          .setDepth(6);

        const sprKey =
          obs.kind === 'island'
            ? 'sea_island'
            : obs.kind === 'skull_rock'
              ? 'sea_skull_rock'
              : obs.kind === 'cliff'
                ? 'sea_cliff'
                : 'sea_rock';
        const img = this.add
          .image(obs.x, obs.y, 'pirate', sprKey)
          .setScale((obs.radius * 2.3) / 64)
          .setDepth(8);
        layer.add([foam, shadow, img]);

        // Büyük adaların üzerine sallanan ağaç / palmiye detayı ekle
        if (obs.kind === 'island' && obs.radius >= 80) {
          const palm = this.add
            .image(obs.x - obs.radius * 0.25, obs.y - obs.radius * 0.2, 'pirate', 'decor_palm')
            .setScale(1.45)
            .setDepth(10);
          layer.add(palm);
        }
      }

      this.buildClouds(PIRATE_ISLANDS_ARENA_WIDTH, PIRATE_ISLANDS_ARENA_HEIGHT, 6);
    }

    private fitCamera(): void {
      const cam = this.cameras?.main;
      if (!cam) return;
      const vw = this.scale.width;
      const vh = this.scale.height;

      if (this.pubState.phase === 'ISLAND') {
        cam.setBounds(0, 0, ISLAND_W, ISLAND_H);
        const cover = computeCoverMinZoom(vw, vh, ISLAND_W, ISLAND_H, ISLAND_MIN_ZOOM);
        const ideal = Math.max(cover, Math.min(vw / 1480, vh / 860));
        cam.setZoom(Phaser.Math.Clamp(ideal, ISLAND_MIN_ZOOM, ISLAND_MAX_ZOOM));
        cam.centerOn(980, 625);
      } else if (this.pubState.phase === 'SHIPYARD') {
        cam.setBounds(0, 0, SHIPYARD_W, SHIPYARD_H);
        const zoom = Math.max(vw / SHIPYARD_W, vh / SHIPYARD_H);
        cam.setZoom(zoom);
        cam.centerOn(SHIPYARD_W / 2, SHIPYARD_H / 2);
      } else {
        cam.setBounds(0, 0, PIRATE_ISLANDS_ARENA_WIDTH, PIRATE_ISLANDS_ARENA_HEIGHT);
        const zoom = Phaser.Math.Clamp(Math.min(vw / 1060, vh / 600), 0.52, 0.96);
        cam.setZoom(zoom);
      }
    }

    private canAffordUpgrade(
      priv: PirateIslandsPrivateState,
      buildingId: PirateBuildingId,
    ): boolean {
      if (priv.activeUpgrade) return false;
      const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[this.pubState.durationMode];
      const lv = priv.buildings[buildingId];
      if (lv <= 0 || lv >= modeSpec.maxBuildingLevel) return false;
      if (buildingId !== 'governor' && lv >= priv.buildings.governor) return false;
      const cost = getPirateBuildingUpgradeCost(buildingId, lv + 1, this.pubState.durationMode);
      return (
        priv.resources.gold >= cost.gold &&
        priv.resources.wood >= cost.wood &&
        priv.resources.iron >= cost.iron
      );
    }

    private syncIslandWorkers(priv: PirateIslandsPrivateState): void {
      if (!this.islandLayer || !this.textures.exists('faction_blue')) return;
      const sig = `${priv.workers.total}:${priv.workers.lumber}:${priv.workers.forge}:${priv.workers.market}:${priv.plots.join(',')}`;
      if (sig === this.workerSignature) return;
      this.workerSignature = sig;

      // Mevcut işçileri temizle ve güncel atamalara göre yeniden oluştur
      for (const ag of this.workerAgents) {
        ag.sprite.destroy();
        ag.shadow.destroy();
      }
      this.workerAgents = [];

      const findPlotCoord = (bId: PiratePlotBuildingId): { x: number; y: number } => {
        const idx = priv.plots.indexOf(bId);
        return idx >= 0 ? PLOT_COORDS[idx]! : { x: GOVERNOR_POS.x, y: GOVERNOR_POS.y + 80 };
      };

      const roles: WorkerRole[] = [];
      for (let i = 0; i < priv.workers.lumber; i += 1) roles.push('lumber');
      for (let i = 0; i < priv.workers.forge; i += 1) roles.push('forge');
      for (let i = 0; i < priv.workers.market; i += 1) roles.push('market');
      while (roles.length < priv.workers.total) roles.push('idle');

      // Çok kalabalık olmaması için en fazla 12 canlı köylü göster
      const visibleRoles = roles.slice(0, 12);
      visibleRoles.forEach((role, i) => {
        let homeX = GOVERNOR_POS.x + ((i % 4) - 1.5) * 48;
        let homeY = GOVERNOR_POS.y + 148 + Math.floor(i / 4) * 28;
        let workX = homeX;
        let workY = homeY;

        if (role === 'lumber') {
          const b = findPlotCoord('lumber');
          const spot = FOREST_WORK_SPOTS[i % FOREST_WORK_SPOTS.length]!;
          homeX = b.x - 10;
          homeY = b.y + 42;
          workX = spot.x;
          workY = spot.y;
        } else if (role === 'forge') {
          const b = findPlotCoord('forge');
          const spot = QUARRY_WORK_SPOTS[i % QUARRY_WORK_SPOTS.length]!;
          homeX = b.x + 10;
          homeY = b.y + 42;
          workX = spot.x;
          workY = spot.y;
        } else if (role === 'market') {
          const b = findPlotCoord('market');
          const spot = MARKET_WORK_SPOTS[i % MARKET_WORK_SPOTS.length]!;
          homeX = b.x;
          homeY = b.y + 44;
          workX = spot.x;
          workY = spot.y;
        }

        const startX = role === 'idle' ? homeX : (homeX + workX) / 2 + ((i % 3) - 1) * 26;
        const startY = role === 'idle' ? homeY : (homeY + workY) / 2 + ((i % 2) - 0.5) * 22;

        const shadow = this.add
          .image(startX, startY + 18, 'world', 'shadow')
          .setScale(0.45, 0.28)
          .setAlpha(0.42)
          .setDepth(21);
        const sprite = this.add
          .sprite(startX, startY, 'faction_blue', 'pawn_idle_0')
          .setScale(0.88)
          .setDepth(23 + startY * 0.005);
        if (this.anims.exists('pi_pawn_idle')) sprite.play('pi_pawn_idle');

        this.islandLayer!.add([shadow, sprite]);
        this.workerAgents.push({
          sprite,
          shadow,
          role,
          homeX,
          homeY,
          workX,
          workY,
          state: role === 'idle' ? 'idle_wander' : i % 2 === 0 ? 'to_work' : 'to_home',
          stateTimer: 1 + (i % 3) * 0.7,
          speed: 74 + (i % 4) * 9,
          currentAnim: 'pi_pawn_idle',
        });
      });
    }

    private drawProgressBar(
      bg: PhaserType.GameObjects.Graphics,
      fill: PhaserType.GameObjects.Rectangle,
      text: PhaserType.GameObjects.Text,
      cx: number,
      cy: number,
      width: number,
      remainingMs: number,
      totalMs: number,
    ): void {
      const pct = Phaser.Math.Clamp(1 - remainingMs / Math.max(1, totalMs), 0.04, 1);
      bg.setVisible(true).clear();
      bg.fillStyle(0x020617, 0.9);
      bg.fillRoundedRect(cx - width / 2 - 2, cy - 7, width + 4, 14, 6);
      bg.lineStyle(2, 0xfbbf24, 0.95);
      bg.strokeRoundedRect(cx - width / 2 - 2, cy - 7, width + 4, 14, 6);

      fill.setVisible(true).setSize(Math.round(width * pct), 10);
      text.setVisible(true).setText(`${Math.ceil(remainingMs / 1000)}s`);
    }

    private syncVisuals(): void {
      const priv = this.privState;
      const pub = this.pubState;

      if (pub.phase === 'ISLAND' && priv) {
        this.syncIslandWorkers(priv);

        // Konak görünümü (seviyeyle büyür + yükseltme oku)
        if (this.governorImg && this.governorLabel) {
          const gLv = priv.buildings.governor;
          const spriteKey = gLv >= 3 ? 'bld_governor_grand' : 'bld_governor';
          this.governorImg.setTexture('pirate', spriteKey);
          this.governorImg.setScale(2.65 + (gLv - 1) * 0.22);
          this.redrawPillLabel(this.governorLabel, `Korsan Konağı Sv.${gLv}`, 0xfbbf24);
        }
        this.governorArrow?.setVisible(this.canAffordUpgrade(priv, 'governor'));

        const govUpgrading = priv.activeUpgrade?.buildingId === 'governor';
        if (this.govProgBg && this.govProgFill && this.govProgText && this.govDust) {
          if (govUpgrading && priv.activeUpgrade) {
            this.drawProgressBar(
              this.govProgBg,
              this.govProgFill,
              this.govProgText,
              GOVERNOR_POS.x,
              GOVERNOR_POS.y - 84,
              104,
              priv.activeUpgrade.remainingMs,
              priv.activeUpgrade.totalMs,
            );
            this.govDust.setVisible(true);
            if (this.anims.exists('pi_dust') && !this.govDust.anims.isPlaying) {
              this.govDust.play({ key: 'pi_dust', repeat: -1 });
            }
          } else {
            this.govProgBg.setVisible(false);
            this.govProgFill.setVisible(false);
            this.govProgText.setVisible(false);
            this.govDust.setVisible(false);
          }
        }

        // 4 Arsa
        this.plotVisuals.forEach((pv, idx) => {
          const bId = priv.plots[idx];
          const isUpgrading =
            priv.activeUpgrade?.plotIndex === idx ||
            (bId !== null && priv.activeUpgrade?.buildingId === bId);

          if (!bId) {
            pv.emptyFrame.setVisible(true);
            pv.emptyPill.container.setVisible(true);
            pv.shadow.setVisible(false);
            pv.buildingImg.setVisible(false);
            pv.label.container.setVisible(false);
            pv.upgradeArrow.setVisible(false);
            pv.progBg.setVisible(false);
            pv.progFill.setVisible(false);
            pv.progText.setVisible(false);
            pv.dust.setVisible(false);
          } else {
            const lv = Math.max(1, priv.buildings[bId]);
            const scale = 2.55 + (lv - 1) * 0.22;
            pv.emptyFrame.setVisible(false);
            pv.emptyPill.container.setVisible(false);
            pv.shadow.setVisible(true);
            pv.buildingImg
              .setVisible(true)
              .setTexture('pirate', BUILDING_SPRITE[bId])
              .setScale(scale);

            const workerCount =
              bId === 'lumber'
                ? priv.workers.lumber
                : bId === 'forge'
                  ? priv.workers.forge
                  : bId === 'market'
                    ? priv.workers.market
                    : null;
            const wrkSuffix = workerCount !== null ? ` · 👷${workerCount}` : '';
            const borderHex =
              bId === 'lumber'
                ? 0x34d399
                : bId === 'forge'
                  ? 0x94a3b8
                  : bId === 'market'
                    ? 0xfbbf24
                    : bId === 'shipyard'
                      ? 0x38bdf8
                      : 0xf472b6;
            pv.label.container.setVisible(true);
            this.redrawPillLabel(
              pv.label,
              `${BUILDING_LABEL[bId]} Sv.${lv}${wrkSuffix}`,
              borderHex,
            );
            pv.upgradeArrow.setVisible(this.canAffordUpgrade(priv, bId));

            if (isUpgrading && priv.activeUpgrade) {
              this.drawProgressBar(
                pv.progBg,
                pv.progFill,
                pv.progText,
                pv.x,
                pv.y - 76,
                96,
                priv.activeUpgrade.remainingMs,
                priv.activeUpgrade.totalMs,
              );
              pv.dust.setVisible(true);
              if (this.anims.exists('pi_dust') && !pv.dust.anims.isPlaying) {
                pv.dust.play({ key: 'pi_dust', repeat: -1 });
              }
            } else {
              pv.progBg.setVisible(false);
              pv.progFill.setVisible(false);
              pv.progText.setVisible(false);
              pv.dust.setVisible(false);
            }
          }
        });

        // Sefer teknesi etiketi
        if (this.expBoatLabel) {
          if (priv.activeExpedition) {
            const sec = Math.ceil(priv.activeExpedition.remainingMs / 1000);
            this.redrawPillLabel(this.expBoatLabel, `Seferde (${sec}s)`, 0xfbbf24);
          } else {
            this.redrawPillLabel(this.expBoatLabel, 'Sefer Teknesi', 0x38bdf8);
          }
        }

        // Ada Olayları
        const ev = pub.activeEvent;
        const isStorm = ev?.kind === 'storm';
        this.stormOverlay?.setVisible(isStorm);
        this.stormRainGfx?.setVisible(isStorm);
        const showMerchant = ev?.kind === 'merchant_ship' && !priv.eventClaimed;
        this.merchantShipSprite?.setVisible(showMerchant);
        this.merchantLabel?.container.setVisible(showMerchant);
        const showTreasure = ev?.kind === 'treasure_map' && !priv.eventClaimed;
        this.treasureChestSprite?.setVisible(showTreasure);
        this.treasureGlow?.setVisible(showTreasure);
        this.treasureLabel?.container.setVisible(showTreasure);
      }

      if (pub.phase === 'SHIPYARD' && priv && this.shipyardLayer && this.shipyardHullImg) {
        const hullKey =
          priv.hullId === 'heavy'
            ? 'hull_heavy'
            : priv.hullId === 'balanced'
              ? 'hull_balanced'
              : 'hull_fast';
        this.shipyardHullImg.setTexture('pirate', hullKey);
        const hullScale = priv.hullId === 'heavy' ? 4.25 : priv.hullId === 'balanced' ? 4.0 : 3.75;
        this.shipyardHullImg.setScale(hullScale);

        // Temiz dairesel donanım soketleri (geminin etrafında düzenli, okunaklı)
        this.shipyardSockets.forEach((s) => s.destroy(true));
        this.shipyardSockets = [];
        const cx = SHIPYARD_W * 0.56;
        const cy = SHIPYARD_H * 0.34;

        priv.modules.forEach((modId, idx) => {
          const offset = SHIPYARD_SOCKET_OFFSETS[idx % SHIPYARD_SOCKET_OFFSETS.length]!;
          const sock = this.add.container(cx + offset.dx, cy + offset.dy).setDepth(24);
          const ring = this.add.graphics();
          ring.fillStyle(0x0b172a, 0.88);
          ring.fillCircle(0, 0, 26);
          ring.lineStyle(2.5, 0xfbbf24, 0.95);
          ring.strokeCircle(0, 0, 26);
          const icon = this.add.image(0, 0, 'pirate', MODULE_SPRITE[modId]).setScale(0.72);
          sock.add([ring, icon]);
          this.shipyardLayer!.add(sock);
          this.shipyardSockets.push(sock);
        });

        if (priv.modules.length > this.lastShipyardModCount && this.anims.exists('pi_dust')) {
          const d = this.add.sprite(cx, cy, 'world', 'dust_0').setScale(2.3).setDepth(30);
          d.play('pi_dust');
          d.once('animationcomplete', () => d.destroy());
        }
        this.lastShipyardModCount = priv.modules.length;
      }

      if (pub.phase === 'BATTLE' || pub.phase === 'FINISHED') {
        this.syncBattleEntities();
      }
    }

    private syncBattleEntities(): void {
      if (!this.battleLayer) return;
      const pub = this.pubState;

      for (const s of pub.ships) {
        let vis = this.shipVisuals.get(s.playerId);
        const hullKey =
          s.hullId === 'heavy'
            ? 'hull_heavy'
            : s.hullId === 'balanced'
              ? 'hull_balanced'
              : 'hull_fast';
        const isSelf = s.playerId === callbacks.currentPlayerId;

        if (!vis) {
          const container = this.add.container(s.x, s.y).setDepth(24);
          const shadow = this.add
            .image(0, 28, 'world', 'shadow')
            .setScale(1.7, 0.95)
            .setAlpha(0.48);
          const hull = this.add.image(0, 0, 'pirate', hullKey).setScale(2.55);
          const hpBg = this.add
            .rectangle(0, -72, 82, 11, 0x020617, 0.92)
            .setStrokeStyle(1.5, isSelf ? 0xfacc15 : 0xffffff, 0.55);
          const hpFill = this.add.rectangle(-39, -72, 78, 7, 0x22c55e, 1).setOrigin(0, 0.5);
          const namePill = this.add
            .text(0, -88, s.nickname, {
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: '14px',
              fontStyle: 'bold',
              color: isSelf ? '#FDE047' : '#F8FAFC',
              stroke: '#020617',
              strokeThickness: 4,
              resolution: 2,
            })
            .setOrigin(0.5);
          container.add([shadow, hull, hpBg, hpFill, namePill]);
          this.battleLayer.add(container);
          vis = {
            container,
            shadow,
            hull,
            hpBg,
            hpFill,
            namePill,
            lastPortFireAt: s.lastPortFireAt,
            lastStarboardFireAt: s.lastStarboardFireAt,
            recoilX: 0,
            recoilY: 0,
            wasAlive: s.alive,
          };
          this.shipVisuals.set(s.playerId, vis);
        }

        vis.container.setPosition(s.x + vis.recoilX, s.y + vis.recoilY);
        if (!s.alive) {
          vis.hull.setTexture('pirate', 'shipwreck').setRotation(0.14).setScale(2.25);
          vis.hpBg.setVisible(false);
          vis.hpFill.setVisible(false);
          if (vis.wasAlive && this.anims.exists('pi_fire')) {
            const boom = this.add.sprite(s.x, s.y, 'world', 'fire_0').setScale(2.8).setDepth(48);
            boom.play({ key: 'pi_fire', repeat: 1 });
            boom.once('animationcomplete', () => boom.destroy());
          }
          vis.wasAlive = false;
        } else {
          const baseScale = s.hullId === 'heavy' ? 2.85 : s.hullId === 'balanced' ? 2.6 : 2.38;
          const goingLeft = Math.cos(s.headingRad) < 0;
          const sway = Math.sin(this.time.now / 400 + s.x * 0.01) * 0.06;
          vis.hull
            .setTexture('pirate', hullKey)
            .setFlipX(goingLeft)
            .setRotation(sway)
            .setScale(baseScale);
          const ratio = s.maxHp > 0 ? Math.max(0, s.hp / s.maxHp) : 0;
          vis.hpFill.setSize(Math.round(78 * ratio), 7);
          vis.hpFill.setFillStyle(ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444);

          // Borda ateşi duman + namlu ateşi + gerçek geri tepme!
          if (
            s.lastPortFireAt > vis.lastPortFireAt ||
            s.lastStarboardFireAt > vis.lastStarboardFireAt
          ) {
            const normal =
              s.lastPortFireAt > vis.lastPortFireAt
                ? s.headingRad - Math.PI / 2
                : s.headingRad + Math.PI / 2;
            vis.recoilX = -Math.cos(normal) * 10;
            vis.recoilY = -Math.sin(normal) * 10;
            if (this.anims.exists('pi_dust')) {
              const puff = this.add
                .sprite(s.x + Math.cos(normal) * 38, s.y + Math.sin(normal) * 38, 'world', 'dust_0')
                .setScale(1.65)
                .setDepth(36);
              puff.play('pi_dust');
              puff.once('animationcomplete', () => puff.destroy());
            }
            if (this.anims.exists('pi_fire')) {
              const flash = this.add
                .sprite(s.x + Math.cos(normal) * 30, s.y + Math.sin(normal) * 30, 'world', 'fire_0')
                .setScale(0.95)
                .setDepth(37);
              flash.play({ key: 'pi_fire', repeat: 0 });
              flash.once('animationcomplete', () => flash.destroy());
            }
            vis.lastPortFireAt = s.lastPortFireAt;
            vis.lastStarboardFireAt = s.lastStarboardFireAt;
          }
        }
      }

      // Mermiler
      const activeIds = new Set<string>();
      for (const pr of pub.projectiles) {
        activeIds.add(pr.id);
        let entry = this.projSprites.get(pr.id);
        if (!entry) {
          const shadow = this.add.ellipse(pr.x, pr.y + 12, 16, 8, 0x020617, 0.45).setDepth(24);
          const img = this.add
            .image(pr.x, pr.y, 'pirate', pr.kind === 'mortar' ? 'proj_mortar' : 'proj_cannonball')
            .setScale(pr.kind === 'mortar' ? 0.92 : 0.72)
            .setDepth(40);
          this.battleLayer.add([shadow, img]);
          entry = { img, shadow };
          this.projSprites.set(pr.id, entry);
        }
        const p = Phaser.Math.Clamp(pr.progress, 0, 1);
        const arcLift = pr.kind === 'mortar' ? 4 * 120 * p * (1 - p) : Math.sin(p * Math.PI) * 20;
        entry.shadow.setPosition(pr.x, pr.y + 12);
        entry.img.setPosition(pr.x, pr.y - arcLift);
      }
      for (const [id, entry] of this.projSprites.entries()) {
        if (!activeIds.has(id)) {
          entry.img.destroy();
          entry.shadow.destroy();
          this.projSprites.delete(id);
        }
      }

      // Savaş olayları (patlama + ARKADAN! x1.6)
      for (const ev of pub.combatEvents) {
        if (this.seenCombatEvents.has(ev.id)) continue;
        this.seenCombatEvents.add(ev.id);
        if (this.seenCombatEvents.size > 150) this.seenCombatEvents.clear();

        if (ev.kind === 'hit' || ev.kind === 'rear_hit') {
          if (this.anims.exists('pi_fire')) {
            const exp = this.add
              .sprite(ev.x, ev.y, 'world', 'fire_0')
              .setScale(ev.kind === 'rear_hit' ? 1.8 : 1.45)
              .setDepth(46);
            exp.play({ key: 'pi_fire', repeat: 0 });
            exp.once('animationcomplete', () => exp.destroy());
          }
          const txt = this.add
            .text(
              ev.x,
              ev.y - 26,
              ev.kind === 'rear_hit' ? `ARKADAN! -${ev.damage ?? 0}` : `-${ev.damage ?? 0}`,
              {
                fontSize: ev.kind === 'rear_hit' ? '22px' : '17px',
                fontStyle: 'bold',
                color: ev.kind === 'rear_hit' ? '#FACC15' : '#F87171',
                stroke: '#020617',
                strokeThickness: 4,
                resolution: 2,
              },
            )
            .setOrigin(0.5)
            .setDepth(54);
          this.tweens.add({
            targets: txt,
            y: ev.y - 84,
            alpha: 0,
            duration: 980,
            onComplete: () => txt.destroy(),
          });
        } else if (ev.kind === 'blocked' || ev.kind === 'splash') {
          if (this.anims.exists('pi_dust')) {
            const d = this.add.sprite(ev.x, ev.y, 'world', 'dust_0').setScale(1.4).setDepth(42);
            d.play('pi_dust');
            d.once('animationcomplete', () => d.destroy());
          }
        }
      }
    }

    private spawnFloatingResource(
      x: number,
      y: number,
      label: string,
      color: string,
      iconFrame?: string,
    ): void {
      const c = this.add.container(x, y - 48).setDepth(65);
      if (iconFrame && this.textures.get('world').has(iconFrame)) {
        const ic = this.add.image(-34, 0, 'world', iconFrame).setScale(0.42);
        c.add(ic);
      }
      const txt = this.add
        .text(iconFrame ? 6 : 0, 0, label, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color,
          stroke: '#020617',
          strokeThickness: 3,
          resolution: 2,
        })
        .setOrigin(0.5);
      c.add(txt);
      this.tweens.add({
        targets: c,
        y: y - 102,
        alpha: 0,
        duration: 1250,
        ease: 'Cubic.easeOut',
        onComplete: () => c.destroy(true),
      });
    }

    private playWorkerAnim(ag: IslandWorkerAgent, animKey: string): void {
      if (ag.currentAnim === animKey) return;
      if (this.anims.exists(animKey)) {
        ag.sprite.play(animKey);
        ag.currentAnim = animKey;
      }
    }

    private updateIslandWorkers(dt: number): void {
      for (const ag of this.workerAgents) {
        if (ag.role === 'idle') {
          ag.stateTimer -= dt;
          if (ag.stateTimer <= 0) {
            ag.stateTimer = 2.4 + Math.random() * 2;
            ag.sprite.setFlipX(!ag.sprite.flipX);
          }
          this.playWorkerAnim(ag, 'pi_pawn_idle');
          continue;
        }

        if (ag.state === 'working') {
          ag.stateTimer -= dt;
          const workAnim =
            ag.role === 'lumber'
              ? 'pi_pawn_chop'
              : ag.role === 'forge'
                ? 'pi_pawn_mine'
                : 'pi_pawn_idle';
          this.playWorkerAnim(ag, workAnim);
          if (ag.stateTimer <= 0) {
            ag.state = 'to_home';
          }
          continue;
        }

        const tx = ag.state === 'to_work' ? ag.workX : ag.homeX;
        const ty = ag.state === 'to_work' ? ag.workY : ag.homeY;
        const dx = tx - ag.sprite.x;
        const dy = ty - ag.sprite.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= 10) {
          if (ag.state === 'to_work') {
            ag.state = 'working';
            ag.stateTimer = 2.1;
          } else {
            ag.state = 'to_work';
          }
          continue;
        }

        const step = Math.min(dist, ag.speed * dt);
        ag.sprite.x += (dx / dist) * step;
        ag.sprite.y += (dy / dist) * step;
        ag.sprite.setFlipX(dx < 0);
        ag.sprite.setDepth(23 + ag.sprite.y * 0.005);
        ag.shadow.setPosition(ag.sprite.x, ag.sprite.y + 18);

        if (ag.state === 'to_work') {
          const goAnim =
            ag.role === 'lumber'
              ? 'pi_pawn_run_axe'
              : ag.role === 'forge'
                ? 'pi_pawn_run_pickaxe'
                : 'pi_pawn_run';
          this.playWorkerAnim(ag, goAnim);
        } else {
          const backAnim =
            ag.role === 'lumber'
              ? 'pi_pawn_run_wood'
              : ag.role === 'forge'
                ? 'pi_pawn_run_gold'
                : 'pi_pawn_run_gold';
          this.playWorkerAnim(ag, backAnim);
        }
      }
    }

    override update(time: number, delta: number): void {
      const dt = Math.min(0.05, delta / 1000);
      const t = time / 1000;

      if (this.waterTile) {
        this.waterPhase += dt * 15;
        this.waterTile.tilePositionX = Math.sin(t * 0.65) * 16;
        this.waterTile.tilePositionY = this.waterPhase % 64;
      }
      const maxW =
        this.pubState.phase === 'BATTLE'
          ? PIRATE_ISLANDS_ARENA_WIDTH
          : this.pubState.phase === 'SHIPYARD'
            ? SHIPYARD_W
            : ISLAND_W;
      for (const c of this.clouds) {
        c.sprite.x += c.speed * dt;
        if (c.sprite.x > maxW + 200) c.sprite.x = -200;
      }

      if (this.pubState.phase === 'ISLAND' && this.privState) {
        this.updateIslandWorkers(dt);

        // Sefer teknesi animasyonu
        if (this.expBoat && this.expBoatShadow) {
          const exp = this.privState.activeExpedition;
          if (exp) {
            const p = 1 - exp.remainingMs / Math.max(1, exp.totalMs);
            const sailOut = Math.sin(p * Math.PI) * 195;
            const bx = DOCK_POS.x + 98 + sailOut;
            const by = DOCK_POS.y + 8 + Math.sin(t * 4) * 9;
            this.expBoat.setPosition(bx, by).setRotation(Math.sin(t * 3) * 0.1);
            this.expBoatShadow.setPosition(bx, by + 30);
            this.expBoatLabel?.container.setPosition(bx, by + 58);
          } else {
            const by = DOCK_POS.y + 8 + Math.sin(t * 2.4) * 4;
            this.expBoat.setPosition(DOCK_POS.x + 98, by).setRotation(Math.sin(t * 2) * 0.05);
            this.expBoatShadow.setPosition(DOCK_POS.x + 98, DOCK_POS.y + 38);
            this.expBoatLabel?.container.setPosition(DOCK_POS.x + 98, DOCK_POS.y + 66);
          }
        }

        if (this.merchantShipSprite?.visible) {
          const my = MERCHANT_POS.y + Math.sin(t * 2.3) * 6;
          this.merchantShipSprite.y = my;
          this.merchantLabel?.container.setPosition(MERCHANT_POS.x, my + 72);
        }

        // Fırtına yağmur çizgileri
        if (this.stormRainGfx?.visible) {
          this.rainOffset = (this.rainOffset + dt * 520) % 160;
          const rg = this.stormRainGfx;
          rg.clear();
          rg.lineStyle(2, 0xbae6fd, 0.35);
          for (let rx = -120; rx < ISLAND_W + 120; rx += 95) {
            for (let ry = -160; ry < ISLAND_H + 160; ry += 160) {
              const x0 = rx + ((ry * 13) % 45);
              const y0 = ry + this.rainOffset;
              rg.lineBetween(x0, y0, x0 - 18, y0 + 36);
            }
          }
        }

        // Üretimde binadan yükselen ikonlar (+Altın, +Kereste, +Demir)
        this.floatTimer += dt;
        if (this.floatTimer >= 2.8) {
          this.floatTimer = 0;
          const rates = this.privState.ratesPerSec;
          this.spawnFloatingResource(
            GOVERNOR_POS.x,
            GOVERNOR_POS.y,
            `+${Math.max(1, Math.round(rates.gold * 2.8))}`,
            '#FDE047',
            'icon_gold',
          );
          this.privState.plots.forEach((bId, idx) => {
            if (!bId || this.privState!.buildings[bId] < 1) return;
            const coord = PLOT_COORDS[idx]!;
            if (bId === 'lumber') {
              this.spawnFloatingResource(
                coord.x,
                coord.y,
                `+${Math.max(1, Math.round(rates.wood * 2.8))}`,
                '#86EFAC',
                'icon_wood',
              );
            } else if (bId === 'forge') {
              this.spawnFloatingResource(
                coord.x,
                coord.y,
                `+${Math.max(1, Math.round(rates.iron * 2.8))} Demir`,
                '#E2E8F0',
              );
            } else if (bId === 'market') {
              this.spawnFloatingResource(
                coord.x,
                coord.y,
                `+${Math.max(1, Math.round(rates.gold * 2.8))}`,
                '#FBBF24',
                'icon_gold',
              );
            }
          });
        }
      }

      if (this.pubState.phase === 'SHIPYARD' && this.shipyardHullImg) {
        const cx = SHIPYARD_W * 0.56;
        const cy = SHIPYARD_H * 0.34;
        const bob = Math.sin(t * 2.2) * 6;
        const rock = Math.sin(t * 1.6) * 0.045;
        this.shipyardHullImg.setPosition(cx, cy + bob).setRotation(rock);
        this.shipyardSockets.forEach((sock, idx) => {
          const offset = SHIPYARD_SOCKET_OFFSETS[idx % SHIPYARD_SOCKET_OFFSETS.length]!;
          sock.setPosition(cx + offset.dx, cy + offset.dy + bob * 0.75);
        });
      }

      if (this.pubState.phase === 'BATTLE' || this.pubState.phase === 'FINISHED') {
        // Geri tepme sönümleme
        for (const vis of this.shipVisuals.values()) {
          vis.recoilX *= Math.max(0, 1 - dt * 10);
          vis.recoilY *= Math.max(0, 1 - dt * 10);
        }

        const targetId = this.focusShipId ?? callbacks.currentPlayerId;
        const targetShip =
          this.pubState.ships.find((s) => s.playerId === targetId && s.alive) ??
          this.pubState.ships.find((s) => s.alive) ??
          this.pubState.ships[0];
        if (targetShip) {
          this.battleCamX += (targetShip.x - this.battleCamX) * Math.min(1, dt * 6);
          this.battleCamY += (targetShip.y - this.battleCamY) * Math.min(1, dt * 6);
          this.cameras.main.centerOn(this.battleCamX, this.battleCamY);
        }

        if (this.battleGfx && this.battleOverlayGfx) {
          const g = this.battleGfx;
          const og = this.battleOverlayGfx;
          g.clear();
          og.clear();

          // Daralan güvenli alan halkası + dış fırtına tehlike kuşağı
          const sz = this.pubState.safeZone;
          og.lineStyle(44, 0x0f172a, 0.35);
          og.strokeCircle(sz.x, sz.y, sz.radius + 24);
          og.lineStyle(7, 0xef4444, 0.85);
          og.strokeCircle(sz.x, sz.y, sz.radius);
          og.lineStyle(2.5, 0xfbbf24, 0.6);
          og.strokeCircle(sz.x, sz.y, Math.max(20, sz.radius - 10));

          // Havan hedef uyarı halkaları
          for (const pr of this.pubState.projectiles) {
            if (pr.kind === 'mortar') {
              const pulse = 0.75 + Math.sin(t * 14) * 0.2;
              g.lineStyle(4, 0xf97316, pulse);
              g.strokeCircle(pr.targetX, pr.targetY, pr.aoeRadius);
              g.fillStyle(0xef4444, 0.2);
              g.fillCircle(pr.targetX, pr.targetY, pr.aoeRadius);
            }
          }

          // Kendi gemimiz için taktiksel borda menzil yayları & havan menzil halkası
          const myShip = this.pubState.ships.find(
            (s) => s.playerId === callbacks.currentPlayerId && s.alive,
          );
          if (myShip) {
            const broadRange = this.privState?.shipStats.cannonRange ?? 290;
            const drawArc = (centerAngle: number) => {
              g.fillStyle(0x38bdf8, 0.045);
              g.slice(
                myShip.x,
                myShip.y,
                broadRange,
                centerAngle - 0.58,
                centerAngle + 0.58,
                false,
              );
              g.fillPath();
              g.lineStyle(1.5, 0x38bdf8, 0.24);
              g.beginPath();
              g.arc(myShip.x, myShip.y, broadRange, centerAngle - 0.58, centerAngle + 0.58, false);
              g.strokePath();
            };
            drawArc(myShip.headingRad - Math.PI / 2);
            drawArc(myShip.headingRad + Math.PI / 2);

            if (this.mortarAimActive) {
              g.lineStyle(3, 0xf97316, 0.75);
              g.strokeCircle(myShip.x, myShip.y, PIRATE_MORTAR_MAX_RANGE);
              g.lineStyle(2, 0xfbbf24, 0.45);
              g.strokeCircle(myShip.x, myShip.y, PIRATE_MORTAR_MIN_RANGE);
            }
          }

          // Rota çizgisi & V-biçimli dalga izi
          for (const s of this.pubState.ships) {
            if (!s.alive) continue;
            if (s.speed > 16) {
              const backX = s.x - Math.cos(s.headingRad) * 36;
              const backY = s.y - Math.sin(s.headingRad) * 36;
              const len = Math.min(72, s.speed * 0.3);
              g.lineStyle(4.5, 0xe0f2fe, 0.5);
              g.beginPath();
              g.moveTo(backX, backY);
              g.lineTo(
                backX - Math.cos(s.headingRad + 0.42) * len,
                backY - Math.sin(s.headingRad + 0.42) * len,
              );
              g.moveTo(backX, backY);
              g.lineTo(
                backX - Math.cos(s.headingRad - 0.42) * len,
                backY - Math.sin(s.headingRad - 0.42) * len,
              );
              g.strokePath();
            }
            if (
              s.playerId === callbacks.currentPlayerId &&
              s.waypointX !== null &&
              s.waypointY !== null
            ) {
              g.lineStyle(3, 0xfbbf24, 0.75);
              g.lineBetween(s.x, s.y, s.waypointX, s.waypointY);
              g.lineStyle(2.5, 0xfef08a, 0.9);
              g.strokeCircle(s.waypointX, s.waypointY, 10 + Math.sin(t * 8) * 2.5);
              g.fillStyle(0xfbbf24, 0.9);
              g.fillCircle(s.waypointX, s.waypointY, 5);
            }
          }
        }

        // Hasarlı gemi dumanı
        this.wakeTimer += dt;
        if (this.wakeTimer >= 0.45 && this.anims.exists('pi_dust')) {
          this.wakeTimer = 0;
          for (const s of this.pubState.ships) {
            if (!s.alive || s.hp / Math.max(1, s.maxHp) < 0.5) {
              const sm = this.add
                .sprite(s.x, s.y - 18, 'world', 'dust_0')
                .setScale(1.15)
                .setTint(0x64748b)
                .setDepth(34);
              sm.play('pi_dust');
              sm.once('animationcomplete', () => sm.destroy());
            }
          }
        }
      }
    }
  };
}
