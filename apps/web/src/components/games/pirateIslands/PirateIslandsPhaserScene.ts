import {
  PIRATE_ISLANDS_ARENA_HEIGHT,
  PIRATE_ISLANDS_ARENA_WIDTH,
  type PirateBuildingId,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PirateModuleId,
  type PiratePlotBuildingId,
} from '@parti/shared';
import type PhaserType from 'phaser';
import { getWorldAtlasUrls, REQUIRED_WORLD_ANIMS } from '../kingdomWar/atlasSpec';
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
}

const ISLAND_W = 1408;
const ISLAND_H = 768;
const TILE = 64;

const PLOT_COORDS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 420, y: 290 },
  { x: 960, y: 280 },
  { x: 430, y: 515 },
  { x: 890, y: 525 },
];

const GOVERNOR_POS = { x: 690, y: 365 };
const DOCK_POS = { x: 1125, y: 455 };
const MERCHANT_POS = { x: 1215, y: 255 };
const TREASURE_POS = { x: 690, y: 545 };

const BUILDING_SPRITE: Record<PirateBuildingId, string> = {
  governor: 'bld_governor',
  lumber: 'bld_lumber',
  forge: 'bld_forge',
  market: 'bld_market',
  tavern: 'bld_tavern',
  shipyard: 'bld_shipyard',
};

const BUILDING_LABEL: Record<PirateBuildingId, string> = {
  governor: 'Konak',
  lumber: 'Kereste',
  forge: 'Demirhane',
  market: 'Pazar',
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

const SHIPYARD_MOUNT_OFFSETS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: -92, dy: 14 },
  { dx: 92, dy: 14 },
  { dx: 0, dy: -78 },
  { dx: -68, dy: -46 },
  { dx: 68, dy: -46 },
  { dx: -64, dy: 58 },
  { dx: 64, dy: 58 },
  { dx: 0, dy: 68 },
  { dx: 0, dy: -16 },
  { dx: -115, dy: -18 },
];

interface ShipVisual {
  container: PhaserType.GameObjects.Container;
  shadow: PhaserType.GameObjects.Image;
  hull: PhaserType.GameObjects.Image;
  hpBg: PhaserType.GameObjects.Rectangle;
  hpFill: PhaserType.GameObjects.Rectangle;
  nameText: PhaserType.GameObjects.Text;
  lastPortFireAt: number;
  lastStarboardFireAt: number;
  wasAlive: boolean;
}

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

    // Island objects
    private islandLayer: PhaserType.GameObjects.Container | null = null;
    private governorImg: PhaserType.GameObjects.Image | null = null;
    private governorBadge: PhaserType.GameObjects.Text | null = null;
    private plotVisuals: Array<{
      baseTiles: PhaserType.GameObjects.Image[];
      shadow: PhaserType.GameObjects.Image;
      buildingImg: PhaserType.GameObjects.Image;
      plusText: PhaserType.GameObjects.Text;
      badge: PhaserType.GameObjects.Text;
      progBg: PhaserType.GameObjects.Rectangle;
      progFill: PhaserType.GameObjects.Rectangle;
      dust: PhaserType.GameObjects.Sprite;
    }> = [];
    private govProgBg: PhaserType.GameObjects.Rectangle | null = null;
    private govProgFill: PhaserType.GameObjects.Rectangle | null = null;
    private govDust: PhaserType.GameObjects.Sprite | null = null;
    private expBoat: PhaserType.GameObjects.Image | null = null;
    private expBoatShadow: PhaserType.GameObjects.Image | null = null;
    private stormOverlay: PhaserType.GameObjects.Rectangle | null = null;
    private merchantShipSprite: PhaserType.GameObjects.Image | null = null;
    private treasureChestSprite: PhaserType.GameObjects.Image | null = null;
    private treasureGlow: PhaserType.GameObjects.Sprite | null = null;
    private floatTimer = 0;

    // Shipyard objects
    private shipyardLayer: PhaserType.GameObjects.Container | null = null;
    private shipyardHullImg: PhaserType.GameObjects.Image | null = null;
    private shipyardHullShadow: PhaserType.GameObjects.Image | null = null;
    private shipyardModuleImgs: PhaserType.GameObjects.Image[] = [];
    private lastShipyardModCount = 0;

    // Battle objects
    private battleLayer: PhaserType.GameObjects.Container | null = null;
    private battleGfx: PhaserType.GameObjects.Graphics | null = null;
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
      if (!this.textures.exists('world')) {
        this.load.atlas('world', worldUrls.png, worldUrls.json);
      }
      if (!this.textures.exists('pirate')) {
        this.load.atlas('pirate', pirateUrls.png, pirateUrls.json);
      }
    }

    create(): void {
      this.createWorldAnims();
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
        if (now - this.lastDragSentAt < 150) return;
        this.lastDragSentAt = now;
        this.emitSeaPointer(pointer);
      });
      this.input.on('pointerup', () => {
        this.isDraggingSea = false;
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
      });
    }

    private createWorldAnims(): void {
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
    }

    private emitSeaPointer(pointer: PhaserType.Input.Pointer): void {
      const pt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const wx = Phaser.Math.Clamp(pt.x, 0, PIRATE_ISLANDS_ARENA_WIDTH);
      const wy = Phaser.Math.Clamp(pt.y, 0, PIRATE_ISLANDS_ARENA_HEIGHT);
      callbacks.onSeaTap(wx, wy);
    }

    private clearAllLayers(): void {
      this.waterTile?.destroy();
      this.waterTile = null;
      this.clouds.forEach((c) => c.sprite.destroy());
      this.clouds = [];
      this.islandLayer?.destroy(true);
      this.islandLayer = null;
      this.plotVisuals = [];
      this.shipyardLayer?.destroy(true);
      this.shipyardLayer = null;
      this.shipyardModuleImgs = [];
      this.battleLayer?.destroy(true);
      this.battleLayer = null;
      this.battleGfx = null;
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

    private buildClouds(worldW: number, _worldH: number): void {
      for (let i = 0; i < 4; i += 1) {
        const frame = i % 2 === 0 ? 'cloud_1' : 'cloud_2';
        const sp = this.add
          .image((i * worldW) / 4 + 120, 70 + (i % 2) * 90, 'world', frame)
          .setAlpha(0.32)
          .setScale(1.15)
          .setDepth(90);
        this.clouds.push({ sprite: sp, speed: 12 + i * 4 });
      }
    }

    private buildIslandPhase(): void {
      this.waterTile = this.add
        .tileSprite(0, 0, ISLAND_W, ISLAND_H, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      const layer = this.add.container(0, 0).setDepth(2);
      this.islandLayer = layer;

      // Tiny Swords Ada Tilemap (col 4..17, row 2..9) + köpüklü kıyı
      const cMin = 4;
      const cMax = 17;
      const rMin = 2;
      const rMax = 9;

      let foamIdx = 0;
      const addFoam = (c: number, r: number) => {
        const fx = c * TILE + TILE / 2;
        const fy = r * TILE + TILE / 2;
        const f = this.add.sprite(fx, fy, 'world', 'water_foam_0').setAlpha(0.92).setDepth(3);
        if (this.anims.exists('pi_water_foam')) {
          f.play({ key: 'pi_water_foam', startFrame: foamIdx % 16 });
        }
        foamIdx += 3;
        layer.add(f);
      };
      for (let c = cMin; c <= cMax; c += 1) {
        addFoam(c, rMin);
        addFoam(c, rMax);
      }
      for (let r = rMin + 1; r <= rMax - 1; r += 1) {
        addFoam(cMin, r);
        addFoam(cMax, r);
      }

      for (let r = rMin; r <= rMax; r += 1) {
        for (let c = cMin; c <= cMax; c += 1) {
          const tc = c === cMin ? 0 : c === cMax ? 2 : 1;
          const tr = r === rMin ? 0 : r === rMax ? 2 : 1;
          const tile = this.add
            .image(c * TILE, r * TILE, 'world', `tile_c${tc}_r${tr}`)
            .setOrigin(0, 0)
            .setDepth(5);
          layer.add(tile);
        }
      }

      // Deniz kayaları (animasyonlu)
      [
        { x: 140, y: 190 },
        { x: 165, y: 580 },
        { x: 1270, y: 180 },
        { x: 1280, y: 610 },
      ].forEach((pos, idx) => {
        const wr = this.add
          .sprite(pos.x, pos.y, 'world', 'water_rock_0')
          .setScale(1.25)
          .setDepth(4);
        if (this.anims.exists('pi_water_rock')) {
          wr.play({ key: 'pi_water_rock', startFrame: (idx * 4) % 16 });
        }
        layer.add(wr);
      });

      // Sallanan ağaçlar, çalılar, palmiyeler ve kayalar
      [
        { x: 315, y: 205, anim: 'pi_tree1', frame: 'tree1_0', s: 0.9 },
        { x: 565, y: 195, anim: 'pi_tree2', frame: 'tree2_0', s: 0.85 },
        { x: 825, y: 190, anim: 'pi_tree3', frame: 'tree3_0', s: 0.88 },
        { x: 1065, y: 210, anim: 'pi_tree4', frame: 'tree4_0', s: 0.9 },
        { x: 325, y: 575, anim: 'pi_bush1', frame: 'bush1_0', s: 1.0 },
        { x: 1055, y: 575, anim: 'pi_bush2', frame: 'bush2_0', s: 1.0 },
      ].forEach((t, idx) => {
        const sp = this.add.sprite(t.x, t.y, 'world', t.frame).setScale(t.s).setDepth(12);
        if (this.anims.exists(t.anim)) {
          sp.play({ key: t.anim, startFrame: idx % 8 });
        }
        layer.add(sp);
      });

      layer.add(this.add.image(280, 425, 'pirate', 'decor_palm').setScale(1.75).setDepth(14));
      layer.add(this.add.image(1055, 360, 'pirate', 'decor_palm_lean').setScale(1.75).setDepth(14));
      layer.add(this.add.image(560, 560, 'world', 'rock_1').setScale(1.0).setDepth(10));
      layer.add(this.add.image(790, 225, 'world', 'rock_2').setScale(0.95).setDepth(10));

      // Merkez Korsan Konağı (en az 2.6x büyük, gölgeli, tıklanabilir)
      const govShadow = this.add
        .image(GOVERNOR_POS.x, GOVERNOR_POS.y + 42, 'world', 'shadow')
        .setScale(1.45, 0.9)
        .setAlpha(0.55)
        .setDepth(19);
      this.governorImg = this.add
        .image(GOVERNOR_POS.x, GOVERNOR_POS.y, 'pirate', 'bld_governor')
        .setScale(2.7)
        .setDepth(20)
        .setInteractive({ useHandCursor: true });
      this.governorImg.on('pointerdown', () => callbacks.onTapGovernor());

      this.governorBadge = this.add
        .text(GOVERNOR_POS.x, GOVERNOR_POS.y + 72, 'Konak Sv.1', {
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#FEF3C7',
          backgroundColor: '#0F172AD9',
          padding: { x: 10, y: 4 },
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(28);

      this.govProgBg = this.add
        .rectangle(GOVERNOR_POS.x, GOVERNOR_POS.y - 78, 96, 12, 0x0f172a, 0.85)
        .setStrokeStyle(2, 0xfbbf24)
        .setDepth(29)
        .setVisible(false);
      this.govProgFill = this.add
        .rectangle(GOVERNOR_POS.x - 46, GOVERNOR_POS.y - 78, 0, 8, 0x22c55e, 1)
        .setOrigin(0, 0.5)
        .setDepth(30)
        .setVisible(false);
      this.govDust = this.add
        .sprite(GOVERNOR_POS.x, GOVERNOR_POS.y + 18, 'world', 'dust_0')
        .setScale(1.6)
        .setDepth(31)
        .setVisible(false);

      layer.add([
        govShadow,
        this.governorImg,
        this.governorBadge,
        this.govProgBg,
        this.govProgFill,
        this.govDust,
      ]);

      // 4 Boş İnşa Arsası (Tiny Swords toprak zemin + tıklanabilir bina)
      this.plotVisuals = PLOT_COORDS.map((coord, idx) => {
        const baseTiles = [
          this.add
            .image(coord.x - 28, coord.y + 16, 'world', 'dirt_c1_r1')
            .setScale(1.25)
            .setDepth(8),
          this.add
            .image(coord.x + 28, coord.y + 16, 'world', 'dirt_c1_r1')
            .setScale(1.25)
            .setDepth(8),
        ];
        const hitZone = this.add
          .zone(coord.x, coord.y, 165, 145)
          .setDepth(26)
          .setInteractive({ useHandCursor: true });
        hitZone.on('pointerdown', () => {
          const bId = this.privState?.plots[idx] ?? null;
          callbacks.onTapPlot(idx, bId);
        });

        const shadow = this.add
          .image(coord.x, coord.y + 38, 'world', 'shadow')
          .setScale(1.3, 0.82)
          .setAlpha(0.52)
          .setDepth(19)
          .setVisible(false);
        const buildingImg = this.add
          .image(coord.x, coord.y, 'pirate', 'bld_lumber')
          .setScale(2.55)
          .setDepth(20)
          .setVisible(false);
        const plusText = this.add
          .text(coord.x, coord.y + 8, '+ Arsa Kur', {
            fontSize: '19px',
            fontStyle: 'bold',
            color: '#FDE68A',
            backgroundColor: '#0F172AD9',
            padding: { x: 12, y: 5 },
            resolution: 2,
          })
          .setOrigin(0.5)
          .setDepth(24);
        const badge = this.add
          .text(coord.x, coord.y + 70, '', {
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#F8FAFC',
            backgroundColor: '#0F172AD9',
            padding: { x: 10, y: 4 },
            resolution: 2,
          })
          .setOrigin(0.5)
          .setDepth(28)
          .setVisible(false);
        const progBg = this.add
          .rectangle(coord.x, coord.y - 70, 92, 12, 0x0f172a, 0.85)
          .setStrokeStyle(2, 0xfbbf24)
          .setDepth(29)
          .setVisible(false);
        const progFill = this.add
          .rectangle(coord.x - 44, coord.y - 70, 0, 8, 0x22c55e, 1)
          .setOrigin(0, 0.5)
          .setDepth(30)
          .setVisible(false);
        const dust = this.add
          .sprite(coord.x, coord.y + 18, 'world', 'dust_0')
          .setScale(1.5)
          .setDepth(31)
          .setVisible(false);

        layer.add([
          ...baseTiles,
          hitZone,
          shadow,
          buildingImg,
          plusText,
          badge,
          progBg,
          progFill,
          dust,
        ]);

        return { baseTiles, shadow, buildingImg, plusText, badge, progBg, progFill, dust };
      });

      // İskele + Küçük Sefer Teknesi
      const dockImg = this.add
        .image(DOCK_POS.x, DOCK_POS.y, 'pirate', 'island_dock')
        .setScale(2.1)
        .setDepth(16);
      this.expBoatShadow = this.add
        .image(DOCK_POS.x + 86, DOCK_POS.y + 34, 'world', 'shadow')
        .setScale(1.1, 0.65)
        .setAlpha(0.45)
        .setDepth(17);
      this.expBoat = this.add
        .image(DOCK_POS.x + 86, DOCK_POS.y + 8, 'pirate', 'hull_fast')
        .setScale(2.2)
        .setDepth(22)
        .setInteractive({ useHandCursor: true });
      this.expBoat.on('pointerdown', () => callbacks.onTapExpeditionBoat());
      const boatTag = this.add
        .text(DOCK_POS.x + 86, DOCK_POS.y + 60, 'Sefer Teknesi', {
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#BAE6FD',
          backgroundColor: '#0F172AD9',
          padding: { x: 8, y: 3 },
          resolution: 2,
        })
        .setOrigin(0.5)
        .setDepth(26);
      layer.add([dockImg, this.expBoatShadow, this.expBoat, boatTag]);

      // Olay Görselleri (Tüccar Gemisi, Hazine Sandığı, Fırtına)
      this.merchantShipSprite = this.add
        .image(MERCHANT_POS.x, MERCHANT_POS.y, 'pirate', 'hull_balanced')
        .setScale(2.6)
        .setTint(0xfde68a)
        .setDepth(25)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.merchantShipSprite.on('pointerdown', () => callbacks.onTapEventObject());

      this.treasureGlow = this.add
        .sprite(TREASURE_POS.x, TREASURE_POS.y, 'world', 'gold_hl_0')
        .setScale(1.8)
        .setDepth(24)
        .setVisible(false);
      if (this.anims.exists('pi_gold_hl')) this.treasureGlow.play('pi_gold_hl');

      this.treasureChestSprite = this.add
        .image(TREASURE_POS.x, TREASURE_POS.y, 'pirate', 'treasure_chest')
        .setScale(2.1)
        .setDepth(25)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      this.treasureChestSprite.on('pointerdown', () => callbacks.onTapEventObject());

      this.stormOverlay = this.add
        .rectangle(ISLAND_W / 2, ISLAND_H / 2, ISLAND_W, ISLAND_H, 0x0b1628, 0.34)
        .setDepth(85)
        .setVisible(false);

      layer.add([
        this.merchantShipSprite,
        this.treasureGlow,
        this.treasureChestSprite,
        this.stormOverlay,
      ]);

      this.buildClouds(ISLAND_W, ISLAND_H);
    }

    private buildShipyardPhase(): void {
      this.waterTile = this.add
        .tileSprite(0, 0, ISLAND_W, ISLAND_H, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      const layer = this.add.container(0, 0).setDepth(5);
      this.shipyardLayer = layer;

      const cx = ISLAND_W / 2;
      const cy = ISLAND_H * 0.42;

      // Kıyıda animasyonlu deniz kayaları & ahşap iskele
      [
        { x: 180, y: 210 },
        { x: 1220, y: 240 },
        { x: 1180, y: 490 },
      ].forEach((pos, idx) => {
        const wr = this.add.sprite(pos.x, pos.y, 'world', 'water_rock_0').setScale(1.3).setDepth(4);
        if (this.anims.exists('pi_water_rock')) {
          wr.play({ key: 'pi_water_rock', startFrame: (idx * 5) % 16 });
        }
        layer.add(wr);
      });

      layer.add(
        this.add
          .image(cx - 245, cy + 25, 'pirate', 'island_dock')
          .setScale(2.4)
          .setDepth(6),
      );
      layer.add(
        this.add
          .image(cx - 285, cy - 35, 'pirate', 'bld_shipyard')
          .setScale(2.5)
          .setDepth(7),
      );

      this.shipyardHullShadow = this.add
        .image(cx, cy + 68, 'world', 'shadow')
        .setScale(2.6, 1.2)
        .setAlpha(0.55)
        .setDepth(10);
      this.shipyardHullImg = this.add
        .image(cx, cy, 'pirate', 'hull_fast')
        .setScale(3.6)
        .setDepth(15);

      layer.add([this.shipyardHullShadow, this.shipyardHullImg]);
      this.buildClouds(ISLAND_W, ISLAND_H);
    }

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
      this.battleGfx = this.add.graphics().setDepth(12);
      layer.add(this.battleGfx);

      // Ada ve kayalık siperler (Tiny Swords köpük + Korsan adaları/kayaları)
      for (const obs of this.pubState.obstacles) {
        const foam = this.add
          .sprite(obs.x, obs.y + 8, 'world', 'water_foam_0')
          .setScale((obs.radius * 2.4) / 192)
          .setAlpha(0.88)
          .setDepth(5);
        if (this.anims.exists('pi_water_foam')) foam.play('pi_water_foam');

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
          .setScale((obs.radius * 2.25) / 64)
          .setDepth(8);
        layer.add([foam, img]);
      }

      this.buildClouds(PIRATE_ISLANDS_ARENA_WIDTH, PIRATE_ISLANDS_ARENA_HEIGHT);
    }

    private fitCamera(): void {
      const cam = this.cameras?.main;
      if (!cam) return;
      const vw = this.scale.width;
      const vh = this.scale.height;

      if (this.pubState.phase === 'ISLAND' || this.pubState.phase === 'SHIPYARD') {
        cam.setBounds(0, 0, ISLAND_W, ISLAND_H);
        const zoom = Math.max(vw / ISLAND_W, vh / ISLAND_H);
        cam.setZoom(zoom);
        cam.centerOn(ISLAND_W / 2, ISLAND_H / 2);
      } else {
        cam.setBounds(0, 0, PIRATE_ISLANDS_ARENA_WIDTH, PIRATE_ISLANDS_ARENA_HEIGHT);
        const zoom = Phaser.Math.Clamp(Math.min(vw / 1080, vh / 620), 0.48, 0.92);
        cam.setZoom(zoom);
      }
    }

    private syncVisuals(): void {
      const priv = this.privState;
      const pub = this.pubState;

      if (pub.phase === 'ISLAND' && priv) {
        // Konak görünümü (yükseldikçe büyür!)
        if (this.governorImg && this.governorBadge) {
          const gLv = priv.buildings.governor;
          const spriteKey = gLv >= 3 ? 'bld_governor_grand' : 'bld_governor';
          this.governorImg.setTexture('pirate', spriteKey);
          this.governorImg.setScale(2.55 + (gLv - 1) * 0.22);
          this.governorBadge.setText(`Konak Sv.${gLv}`);
        }
        const govUpgrading = priv.activeUpgrade?.buildingId === 'governor';
        if (this.govProgBg && this.govProgFill && this.govDust) {
          this.govProgBg.setVisible(govUpgrading);
          this.govProgFill.setVisible(govUpgrading);
          this.govDust.setVisible(govUpgrading);
          if (govUpgrading && priv.activeUpgrade) {
            const pct =
              1 - priv.activeUpgrade.remainingMs / Math.max(1, priv.activeUpgrade.totalMs);
            this.govProgFill.setSize(Math.round(92 * pct), 8);
            if (this.anims.exists('pi_dust') && !this.govDust.anims.isPlaying) {
              this.govDust.play({ key: 'pi_dust', repeat: -1 });
            }
          }
        }

        // 4 Arsa
        this.plotVisuals.forEach((pv, idx) => {
          const bId = priv.plots[idx];
          const isUpgrading =
            priv.activeUpgrade?.plotIndex === idx ||
            (bId !== null && priv.activeUpgrade?.buildingId === bId);
          if (!bId) {
            pv.shadow.setVisible(false);
            pv.buildingImg.setVisible(false);
            pv.badge.setVisible(false);
            pv.plusText.setVisible(true);
            pv.progBg.setVisible(false);
            pv.progFill.setVisible(false);
            pv.dust.setVisible(false);
          } else {
            const lv = Math.max(1, priv.buildings[bId]);
            const scale = 2.5 + (lv - 1) * 0.2;
            pv.plusText.setVisible(false);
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
            pv.badge.setVisible(true).setText(`${BUILDING_LABEL[bId]} Sv.${lv}${wrkSuffix}`);
            pv.progBg.setVisible(isUpgrading);
            pv.progFill.setVisible(isUpgrading);
            pv.dust.setVisible(isUpgrading);
            if (isUpgrading && priv.activeUpgrade) {
              const pct =
                1 - priv.activeUpgrade.remainingMs / Math.max(1, priv.activeUpgrade.totalMs);
              pv.progFill.setSize(Math.round(88 * pct), 8);
              if (this.anims.exists('pi_dust') && !pv.dust.anims.isPlaying) {
                pv.dust.play({ key: 'pi_dust', repeat: -1 });
              }
            }
          }
        });

        // Aktif Ada Olayı görselleri
        const ev = pub.activeEvent;
        this.stormOverlay?.setVisible(ev?.kind === 'storm');
        this.merchantShipSprite?.setVisible(ev?.kind === 'merchant_ship' && !priv.eventClaimed);
        const showTreasure = ev?.kind === 'treasure_map' && !priv.eventClaimed;
        this.treasureChestSprite?.setVisible(showTreasure);
        this.treasureGlow?.setVisible(showTreasure);
      }

      if (pub.phase === 'SHIPYARD' && priv && this.shipyardLayer && this.shipyardHullImg) {
        const hullKey =
          priv.hullId === 'heavy'
            ? 'hull_heavy'
            : priv.hullId === 'balanced'
              ? 'hull_balanced'
              : 'hull_fast';
        this.shipyardHullImg.setTexture('pirate', hullKey);

        // Modülleri geminin üzerine yerleştir
        this.shipyardModuleImgs.forEach((m) => m.destroy());
        this.shipyardModuleImgs = [];
        const cx = ISLAND_W / 2;
        const cy = ISLAND_H * 0.42;

        priv.modules.forEach((modId, idx) => {
          const offset = SHIPYARD_MOUNT_OFFSETS[idx % SHIPYARD_MOUNT_OFFSETS.length]!;
          const sp = this.add
            .image(cx + offset.dx, cy + offset.dy, 'pirate', MODULE_SPRITE[modId])
            .setScale(1.45)
            .setDepth(22);
          this.shipyardLayer!.add(sp);
          this.shipyardModuleImgs.push(sp);
        });

        if (priv.modules.length > this.lastShipyardModCount && this.anims.exists('pi_dust')) {
          const d = this.add.sprite(cx, cy, 'world', 'dust_0').setScale(2.2).setDepth(30);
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

      // Gemiler
      for (const s of pub.ships) {
        let vis = this.shipVisuals.get(s.playerId);
        const hullKey =
          s.hullId === 'heavy'
            ? 'hull_heavy'
            : s.hullId === 'balanced'
              ? 'hull_balanced'
              : 'hull_fast';

        if (!vis) {
          const container = this.add.container(s.x, s.y).setDepth(20);
          const shadow = this.add.image(0, 26, 'world', 'shadow').setScale(1.6, 0.9).setAlpha(0.45);
          const hull = this.add.image(0, 0, 'pirate', hullKey).setScale(2.45);
          const hpBg = this.add
            .rectangle(0, -68, 76, 10, 0x0f172a, 0.9)
            .setStrokeStyle(1, 0xffffff, 0.35);
          const hpFill = this.add.rectangle(-36, -68, 72, 6, 0x22c55e, 1).setOrigin(0, 0.5);
          const nameText = this.add
            .text(0, -82, s.nickname, {
              fontSize: '14px',
              fontStyle: 'bold',
              color: s.playerId === callbacks.currentPlayerId ? '#FDE047' : '#F8FAFC',
              stroke: '#020617',
              strokeThickness: 4,
            })
            .setOrigin(0.5);
          container.add([shadow, hull, hpBg, hpFill, nameText]);
          this.battleLayer.add(container);
          vis = {
            container,
            shadow,
            hull,
            hpBg,
            hpFill,
            nameText,
            lastPortFireAt: s.lastPortFireAt,
            lastStarboardFireAt: s.lastStarboardFireAt,
            wasAlive: s.alive,
          };
          this.shipVisuals.set(s.playerId, vis);
        }

        vis.container.setPosition(s.x, s.y);
        if (!s.alive) {
          vis.hull.setTexture('pirate', 'shipwreck').setRotation(0.15).setScale(2.2);
          vis.hpBg.setVisible(false);
          vis.hpFill.setVisible(false);
          if (vis.wasAlive && this.anims.exists('pi_fire')) {
            const boom = this.add.sprite(s.x, s.y, 'world', 'fire_0').setScale(2.4).setDepth(45);
            boom.play({ key: 'pi_fire', repeat: 1 });
            boom.once('animationcomplete', () => boom.destroy());
          }
          vis.wasAlive = false;
        } else {
          const baseScale = s.hullId === 'heavy' ? 2.75 : s.hullId === 'balanced' ? 2.5 : 2.3;
          const goingLeft = Math.cos(s.headingRad) < 0;
          const sway = Math.sin(this.time.now / 420 + s.x * 0.01) * 0.06;
          vis.hull
            .setTexture('pirate', hullKey)
            .setFlipX(goingLeft)
            .setRotation(sway)
            .setScale(baseScale);
          const ratio = s.maxHp > 0 ? Math.max(0, s.hp / s.maxHp) : 0;
          vis.hpFill.setSize(Math.round(72 * ratio), 6);
          vis.hpFill.setFillStyle(ratio > 0.5 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444);

          // Borda ateşi duman + geri tepme
          if (
            s.lastPortFireAt > vis.lastPortFireAt ||
            s.lastStarboardFireAt > vis.lastStarboardFireAt
          ) {
            const normal =
              s.lastPortFireAt > vis.lastPortFireAt
                ? s.headingRad - Math.PI / 2
                : s.headingRad + Math.PI / 2;
            if (this.anims.exists('pi_dust')) {
              const puff = this.add
                .sprite(s.x + Math.cos(normal) * 34, s.y + Math.sin(normal) * 34, 'world', 'dust_0')
                .setScale(1.5)
                .setDepth(35);
              puff.play('pi_dust');
              puff.once('animationcomplete', () => puff.destroy());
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
          const shadow = this.add.ellipse(pr.x, pr.y + 10, 14, 7, 0x020617, 0.45).setDepth(24);
          const img = this.add
            .image(pr.x, pr.y, 'pirate', pr.kind === 'mortar' ? 'proj_mortar' : 'proj_cannonball')
            .setScale(pr.kind === 'mortar' ? 0.85 : 0.65)
            .setDepth(38);
          this.battleLayer.add([shadow, img]);
          entry = { img, shadow };
          this.projSprites.set(pr.id, entry);
        }
        const p = Phaser.Math.Clamp(pr.progress, 0, 1);
        const arcLift = pr.kind === 'mortar' ? 4 * 105 * p * (1 - p) : Math.sin(p * Math.PI) * 18;
        entry.shadow.setPosition(pr.x, pr.y + 10);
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
            const exp = this.add.sprite(ev.x, ev.y, 'world', 'fire_0').setScale(1.4).setDepth(44);
            exp.play({ key: 'pi_fire', repeat: 0 });
            exp.once('animationcomplete', () => exp.destroy());
          }
          const txt = this.add
            .text(
              ev.x,
              ev.y - 24,
              ev.kind === 'rear_hit' ? `ARKADAN! -${ev.damage ?? 0}` : `-${ev.damage ?? 0}`,
              {
                fontSize: ev.kind === 'rear_hit' ? '20px' : '16px',
                fontStyle: 'bold',
                color: ev.kind === 'rear_hit' ? '#FACC15' : '#F87171',
                stroke: '#020617',
                strokeThickness: 4,
              },
            )
            .setOrigin(0.5)
            .setDepth(50);
          this.tweens.add({
            targets: txt,
            y: ev.y - 78,
            alpha: 0,
            duration: 950,
            onComplete: () => txt.destroy(),
          });
        } else if (ev.kind === 'blocked' || ev.kind === 'splash') {
          if (this.anims.exists('pi_dust')) {
            const d = this.add.sprite(ev.x, ev.y, 'world', 'dust_0').setScale(1.3).setDepth(42);
            d.play('pi_dust');
            d.once('animationcomplete', () => d.destroy());
          }
        }
      }
    }

    private spawnFloatingResource(x: number, y: number, label: string, color: string): void {
      const txt = this.add
        .text(x, y - 48, label, {
          fontSize: '15px',
          fontStyle: 'bold',
          color,
          stroke: '#020617',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(60);
      this.tweens.add({
        targets: txt,
        y: y - 96,
        alpha: 0,
        duration: 1200,
        onComplete: () => txt.destroy(),
      });
    }

    override update(time: number, delta: number): void {
      const dt = Math.min(0.05, delta / 1000);
      const t = time / 1000;

      // Su & bulut hareketi
      if (this.waterTile) {
        this.waterPhase += dt * 14;
        this.waterTile.tilePositionX = Math.sin(t * 0.7) * 14;
        this.waterTile.tilePositionY = this.waterPhase % 64;
      }
      const maxW = this.pubState.phase === 'BATTLE' ? PIRATE_ISLANDS_ARENA_WIDTH : ISLAND_W;
      for (const c of this.clouds) {
        c.sprite.x += c.speed * dt;
        if (c.sprite.x > maxW + 180) c.sprite.x = -180;
      }

      if (this.pubState.phase === 'ISLAND' && this.privState) {
        // Sefer teknesi animasyonu
        if (this.expBoat && this.expBoatShadow) {
          const exp = this.privState.activeExpedition;
          if (exp) {
            const p = 1 - exp.remainingMs / Math.max(1, exp.totalMs);
            const sailOut = Math.sin(p * Math.PI) * 180;
            const bx = DOCK_POS.x + 86 + sailOut;
            const by = DOCK_POS.y + 8 + Math.sin(t * 4) * 8;
            this.expBoat.setPosition(bx, by).setRotation(Math.sin(t * 3) * 0.1);
            this.expBoatShadow.setPosition(bx, by + 26);
          } else {
            const by = DOCK_POS.y + 8 + Math.sin(t * 2.5) * 4;
            this.expBoat.setPosition(DOCK_POS.x + 86, by).setRotation(Math.sin(t * 2) * 0.06);
            this.expBoatShadow.setPosition(DOCK_POS.x + 86, DOCK_POS.y + 34);
          }
        }

        if (this.merchantShipSprite?.visible) {
          this.merchantShipSprite.y = MERCHANT_POS.y + Math.sin(t * 2.4) * 5;
        }

        // Üretimde binadan yükselen ikonlar (+Altın, +Kereste, +Demir)
        this.floatTimer += dt;
        if (this.floatTimer >= 2.6) {
          this.floatTimer = 0;
          const rates = this.privState.ratesPerSec;
          this.spawnFloatingResource(
            GOVERNOR_POS.x,
            GOVERNOR_POS.y,
            `+${Math.round(rates.gold * 2.6)} Altın`,
            '#FDE047',
          );
          this.privState.plots.forEach((bId, idx) => {
            if (!bId || this.privState!.buildings[bId] < 1) return;
            const coord = PLOT_COORDS[idx]!;
            if (bId === 'lumber') {
              this.spawnFloatingResource(
                coord.x,
                coord.y,
                `+${Math.round(rates.wood * 2.6)} Kereste`,
                '#86EFAC',
              );
            } else if (bId === 'forge') {
              this.spawnFloatingResource(
                coord.x,
                coord.y,
                `+${Math.round(rates.iron * 2.6)} Demir`,
                '#E2E8F0',
              );
            } else if (bId === 'market') {
              this.spawnFloatingResource(
                coord.x,
                coord.y,
                `+${Math.round(rates.gold * 2.6)} Altın`,
                '#FBBF24',
              );
            }
          });
        }
      }

      if (this.pubState.phase === 'SHIPYARD' && this.shipyardHullImg) {
        const cx = ISLAND_W / 2;
        const cy = ISLAND_H * 0.42;
        const bob = Math.sin(t * 2.3) * 6;
        const rock = Math.sin(t * 1.7) * 0.05;
        this.shipyardHullImg.setPosition(cx, cy + bob).setRotation(rock);
        this.shipyardModuleImgs.forEach((sp, idx) => {
          const offset = SHIPYARD_MOUNT_OFFSETS[idx % SHIPYARD_MOUNT_OFFSETS.length]!;
          sp.setPosition(cx + offset.dx, cy + offset.dy + bob * 0.85);
        });
      }

      if (this.pubState.phase === 'BATTLE' || this.pubState.phase === 'FINISHED') {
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

        // Dalga izleri (wake), rota çizgisi, havan hedef halkası ve daralan güvenli alan
        if (this.battleGfx) {
          const g = this.battleGfx;
          g.clear();

          // Daralan güvenli alan halkası
          const sz = this.pubState.safeZone;
          g.lineStyle(8, 0xef4444, 0.72);
          g.strokeCircle(sz.x, sz.y, sz.radius);
          g.lineStyle(3, 0xfbbf24, 0.5);
          g.strokeCircle(sz.x, sz.y, Math.max(20, sz.radius - 10));

          // Havan hedef uyarı halkaları
          for (const pr of this.pubState.projectiles) {
            if (pr.kind === 'mortar') {
              g.lineStyle(4, 0xf97316, 0.85);
              g.strokeCircle(pr.targetX, pr.targetY, pr.aoeRadius);
              g.fillStyle(0xef4444, 0.18);
              g.fillCircle(pr.targetX, pr.targetY, pr.aoeRadius);
            }
          }

          // Rota & V-biçimli dalga izi
          for (const s of this.pubState.ships) {
            if (!s.alive) continue;
            if (s.speed > 18) {
              const backX = s.x - Math.cos(s.headingRad) * 34;
              const backY = s.y - Math.sin(s.headingRad) * 34;
              const len = Math.min(62, s.speed * 0.28);
              g.lineStyle(4, 0xe0f2fe, 0.45);
              g.beginPath();
              g.moveTo(backX, backY);
              g.lineTo(
                backX - Math.cos(s.headingRad + 0.44) * len,
                backY - Math.sin(s.headingRad + 0.44) * len,
              );
              g.moveTo(backX, backY);
              g.lineTo(
                backX - Math.cos(s.headingRad - 0.44) * len,
                backY - Math.sin(s.headingRad - 0.44) * len,
              );
              g.strokePath();
            }
            if (
              s.playerId === callbacks.currentPlayerId &&
              s.waypointX !== null &&
              s.waypointY !== null
            ) {
              g.lineStyle(3, 0xfbbf24, 0.65);
              g.lineBetween(s.x, s.y, s.waypointX, s.waypointY);
              g.fillStyle(0xfbbf24, 0.9);
              g.fillCircle(s.waypointX, s.waypointY, 7);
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
                .sprite(s.x, s.y - 16, 'world', 'dust_0')
                .setScale(1.1)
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
