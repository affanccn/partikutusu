import {
  KINGDOM_WAR_ARENA_HEIGHT,
  KINGDOM_WAR_ARENA_WIDTH,
  KINGDOM_WAR_TILE_SIZE,
  computeFormationGroupPositions,
  isPointInArenaZone,
  type KingdomWarArenaUnit,
  type KingdomWarArenaZone,
  type KingdomWarFactionColor,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type KingdomWarUnitType,
} from '@parti/shared';
import type PhaserType from 'phaser';
import { getFactionAtlasUrls, getWorldAtlasUrls } from './atlasSpec';

export interface KingdomWarArenaSceneCallbacks {
  factionColor: KingdomWarFactionColor;
  currentPlayerId: string;
  getInitialPublicState: () => KingdomWarPublicState | null;
  getInitialPrivateState: () => KingdomWarPrivateState | null;
  onPlaceGroup: (unitType: KingdomWarUnitType, x: number, y: number) => void;
  onOutOfZoneTap: () => void;
  onReady: () => void;
}

export interface KingdomWarArenaSceneHandle {
  syncState: (pub: KingdomWarPublicState, priv: KingdomWarPrivateState | null) => void;
  setSelectedUnitType: (unitType: KingdomWarUnitType | null) => void;
  centerOnMyZone: () => void;
  adjustZoom: (delta: number) => void;
}

interface ArenaUnitVisual {
  id: string;
  unitType: KingdomWarUnitType;
  sprite: PhaserType.GameObjects.Sprite;
  shadow: PhaserType.GameObjects.Image;
  targetX: number;
  targetY: number;
  facingLeft: boolean;
  currentAnimKey: string;
}

interface ZoneLabelEntry {
  playerId: string;
  container: PhaserType.GameObjects.Container;
  textObj: PhaserType.GameObjects.Text;
}

interface CullableEntry {
  x: number;
  y: number;
  objects: Array<PhaserType.GameObjects.Image | PhaserType.GameObjects.Sprite>;
}

const ARENA_COL_MIN = 2;
const ARENA_COL_MAX = 22;
const ARENA_ROW_MIN = 2;
const ARENA_ROW_MAX = 16;

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.65;
const CULL_MARGIN_PX = 220;

const FACTION_HEX: Record<KingdomWarFactionColor, number> = {
  blue: 0x38bdf8,
  red: 0xfb7185,
  yellow: 0xfbbf24,
  purple: 0xc084fc,
};

const ARENA_EDGE_DECOR: ReadonlyArray<{ x: number; y: number; kind: 'tree' | 'bush' | 'rock' }> = [
  { x: 152, y: 152, kind: 'tree' },
  { x: 1448, y: 152, kind: 'tree' },
  { x: 152, y: 1068, kind: 'tree' },
  { x: 1448, y: 1068, kind: 'tree' },
  { x: 800, y: 152, kind: 'bush' },
  { x: 800, y: 1068, kind: 'bush' },
  { x: 740, y: 608, kind: 'rock' },
  { x: 860, y: 608, kind: 'rock' },
];

function buildAnimFrames(prefix: string, count: number): Array<{ key: string; frame: string }> {
  const frames: Array<{ key: string; frame: string }> = [];
  for (let i = 0; i < count; i += 1) {
    frames.push({ key: '', frame: `${prefix}_${i}` });
  }
  return frames;
}

function getUnitInitialFrame(unitType: KingdomWarUnitType): string {
  if (unitType === 'infantry') return 'warrior_idle_0';
  if (unitType === 'archer') return 'archer_idle_0';
  return 'lancer_idle_0';
}

function getUnitOriginY(unitType: KingdomWarUnitType): number {
  return unitType === 'lancer' ? 0.62 : 0.71;
}

function getUnitAnimKey(unitType: KingdomWarUnitType, moving: boolean, factionKey: string): string {
  const base = unitType === 'infantry' ? 'warrior' : unitType === 'archer' ? 'archer' : 'lancer';
  return `${factionKey}_${base}_${moving ? 'run' : 'idle'}`;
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
    private unitVisuals = new Map<string, ArenaUnitVisual>();
    private zoneGraphics: PhaserType.GameObjects.Graphics | null = null;
    private ownZonePulseGraphics: PhaserType.GameObjects.Graphics | null = null;
    private zoneLabels: ZoneLabelEntry[] = [];
    private ghostPool: PhaserType.GameObjects.Image[] = [];
    private ghostFadeTween: PhaserType.Tweens.Tween | null = null;

    private zonesBuilt = false;
    private latestPublic: KingdomWarPublicState | null = null;
    private latestPrivate: KingdomWarPrivateState | null = null;
    private selectedUnitType: KingdomWarUnitType | null = null;

    // Dokunma / kaydırma / yakınlaştırma ayrımı (parmak hareket ettiyse veya 2 parmaksa yerleşim yapma!)
    private isDragging = false;
    private dragPointerId: number | null = null;
    private dragLastScreen = { x: 0, y: 0 };
    private dragDistancePx = 0;
    private isPinching = false;
    private wasPinchingThisGesture = false;
    private lastPinchDistance = 0;

    constructor() {
      super({ key: 'KingdomWarArenaScene' });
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
      this.buildArenaTerrain();
      this.zoneGraphics = this.add.graphics().setDepth(20);
      this.ownZonePulseGraphics = this.add.graphics().setDepth(22).setAlpha(0);
      this.buildGhostPool();
      this.setupCameraAndInput();

      const pub = this.latestPublic ?? callbacks.getInitialPublicState();
      const priv = this.latestPrivate ?? callbacks.getInitialPrivateState();
      if (pub) {
        this.applyState(pub, priv);
      }

      this.centerCameraImmediate();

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
        centerOnMyZone: () => {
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
      this.anims.create({ key, frames, frameRate, repeat: -1 });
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
      this.ensureAnim('kw_bush1', 'world', 'bush1', 8, 6);
      this.ensureAnim('kw_tree3', 'world', 'tree3', 8, 6);

      this.ensureAnim(`${factionKey}_warrior_idle`, factionKey, 'warrior_idle', 8, 8);
      this.ensureAnim(`${factionKey}_warrior_run`, factionKey, 'warrior_run', 6, 10);
      this.ensureAnim(`${factionKey}_archer_idle`, factionKey, 'archer_idle', 6, 8);
      this.ensureAnim(`${factionKey}_archer_run`, factionKey, 'archer_run', 4, 10);
      this.ensureAnim(`${factionKey}_lancer_idle`, factionKey, 'lancer_idle', 12, 9);
      this.ensureAnim(`${factionKey}_lancer_run`, factionKey, 'lancer_run', 6, 10);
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
        foam.play({ key: 'kw_water_foam', startFrame: foamIdx % 16 });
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

      // Arena merkezine nötr savaş meydanı işareti (Tiny Swords silah & taşlar)
      const cx = KINGDOM_WAR_ARENA_WIDTH / 2;
      const cy = KINGDOM_WAR_ARENA_HEIGHT / 2;
      const centerAxe = this.add
        .image(cx - 10, cy, 'world', 'tool_axe')
        .setScale(0.75)
        .setAngle(-25)
        .setAlpha(0.65)
        .setDepth(15);
      const centerDagger = this.add
        .image(cx + 10, cy, 'world', 'tool_dagger')
        .setScale(0.75)
        .setAngle(25)
        .setAlpha(0.65)
        .setDepth(15);
      this.cullables.push({ x: cx, y: cy, objects: [centerAxe, centerDagger] });

      // Kenar süslemeleri (bölge dışında)
      ARENA_EDGE_DECOR.forEach((d, idx) => {
        const shadow = this.add
          .image(d.x, d.y + 4, 'world', 'shadow')
          .setScale(0.75, 0.36)
          .setAlpha(0.28)
          .setDepth(Math.round(d.y) - 1);
        if (d.kind === 'tree') {
          const tree = this.add
            .sprite(d.x, d.y, 'world', 'tree3_0')
            .setOrigin(0.5, 0.86)
            .setDepth(Math.round(d.y));
          tree.play({ key: 'kw_tree3', startFrame: (idx * 2) % 8 });
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, tree] });
        } else if (d.kind === 'bush') {
          const bush = this.add
            .sprite(d.x, d.y, 'world', 'bush1_0')
            .setOrigin(0.5, 0.72)
            .setDepth(Math.round(d.y));
          bush.play({ key: 'kw_bush1', startFrame: (idx * 3) % 8 });
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, bush] });
        } else {
          const rock = this.add
            .image(d.x, d.y, 'world', 'rock_2')
            .setOrigin(0.5, 0.65)
            .setDepth(Math.round(d.y));
          this.cullables.push({ x: d.x, y: d.y, objects: [shadow, rock] });
        }
      });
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

      for (const z of arena.zones) {
        const isMine = z.playerId === callbacks.currentPlayerId && !priv?.isSpectator;
        const hex = FACTION_HEX[z.factionColor] ?? 0x38bdf8;
        const w = z.maxX - z.minX;
        const h = z.maxY - z.minY;

        if (isMine) {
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
          bg.fillRoundedRect(-92, -13, 184, 26, 9);
          bg.strokeRoundedRect(-92, -13, 184, 26, 9);
          container.add(bg);
          container.add(textObj);

          this.zoneLabels.push({ playerId: z.playerId, container, textObj });
        }
      }

      for (const entry of this.zoneLabels) {
        const player = pub.players.find((p) => p.id === entry.playerId);
        const isMine = entry.playerId === callbacks.currentPlayerId;
        if (!player) continue;
        if (player.isSpectator) {
          entry.textObj.setText(`${player.nickname} · İzleyici`);
        } else if (isMine) {
          entry.textObj.setText(
            player.formationReady ? '★ Senin Bölgen · ✓ Hazır' : '★ Senin Bölgen',
          );
        } else {
          entry.textObj.setText(
            player.formationReady ? `${player.nickname} · ✓ Hazır` : `${player.nickname} · Gizli`,
          );
        }
      }
    }

    private refreshSelectedTint(): void {
      for (const visual of this.unitVisuals.values()) {
        if (this.selectedUnitType && visual.unitType === this.selectedUnitType) {
          visual.sprite.setTint(0xfef9c3);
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

          const idleKey = getUnitAnimKey(u.unitType, false, factionKey);
          const sprite = this.add
            .sprite(u.x, u.y, factionKey, getUnitInitialFrame(u.unitType))
            .setOrigin(0.5, getUnitOriginY(u.unitType))
            .setFlipX(u.facingLeft)
            .setDepth(Math.round(u.y));
          this.safePlay(sprite, idleKey, false);

          visual = {
            id: u.id,
            unitType: u.unitType,
            sprite,
            shadow,
            targetX: u.x,
            targetY: u.y,
            facingLeft: u.facingLeft,
            currentAnimKey: idleKey,
          };
          this.unitVisuals.set(u.id, visual);
        } else {
          visual.targetX = u.x;
          visual.targetY = u.y;
          visual.facingLeft = u.facingLeft;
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

    private applyState(pub: KingdomWarPublicState, priv: KingdomWarPrivateState | null): void {
      this.drawZones(pub, priv);
      this.syncOwnArenaUnits(priv?.arenaUnits ?? []);
    }

    private setupCameraAndInput(): void {
      const cam = this.cameras.main;
      cam.setBounds(0, 0, KINGDOM_WAR_ARENA_WIDTH, KINGDOM_WAR_ARENA_HEIGHT);
      this.input.addPointer(2);

      this.input.on('pointerdown', (pointer: PhaserType.Input.Pointer) => {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;

        if (p1.isDown && p2.isDown) {
          this.isPinching = true;
          this.wasPinchingThisGesture = true;
          this.isDragging = false;
          this.dragPointerId = null;
          this.hideGhosts();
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
            cam.setZoom(Phaser.Math.Clamp(cam.zoom * ratio, MIN_ZOOM, MAX_ZOOM));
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
            this.hideGhosts();
            cam.scrollX -= dx / cam.zoom;
            cam.scrollY -= dy / cam.zoom;
          }
          return;
        }

        // Masaüstünde imleç kendi bölgesinin üstündeyken canlı hayalet önizleme göster
        if (
          !pointer.isDown &&
          !pointer.wasTouch &&
          this.selectedUnitType &&
          this.latestPrivate &&
          !this.latestPrivate.isSpectator &&
          this.latestPrivate.myZone
        ) {
          const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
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
        }
      });

      this.input.on('pointerup', (pointer: PhaserType.Input.Pointer) => {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;

        if (this.isPinching && (!p1.isDown || !p2.isDown)) {
          this.isPinching = false;
          this.lastPinchDistance = 0;
        }

        const wasCleanSingleTap =
          this.dragPointerId === pointer.id &&
          !this.wasPinchingThisGesture &&
          this.dragDistancePx < 10;

        if (this.dragPointerId === pointer.id) {
          this.isDragging = false;
          this.dragPointerId = null;
        }

        if (!p1.isDown && !p2.isDown) {
          this.wasPinchingThisGesture = false;
        }

        if (!wasCleanSingleTap) return;

        const priv = this.latestPrivate;
        if (!priv || priv.isSpectator || !priv.myZone || !this.selectedUnitType) {
          return;
        }
        if ((priv.unitCounts[this.selectedUnitType] ?? 0) <= 0) {
          return;
        }

        const worldPt = cam.getWorldPoint(pointer.x, pointer.y);
        if (!isPointInArenaZone(priv.myZone, worldPt.x, worldPt.y)) {
          this.hideGhosts();
          this.pulseOwnZoneWarning();
          callbacks.onOutOfZoneTap();
          return;
        }

        // Kısa hayalet önizleme göster ve sunucuya grup yerleşim komutu gönder
        this.showGhostPreview(this.selectedUnitType, priv.myZone, worldPt.x, worldPt.y, true);
        callbacks.onPlaceGroup(this.selectedUnitType, Math.round(worldPt.x), Math.round(worldPt.y));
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
        cam.setBounds(0, 0, KINGDOM_WAR_ARENA_WIDTH, KINGDOM_WAR_ARENA_HEIGHT);
      });
    }

    private computeFocusTarget(): { x: number; y: number; zoom: number } {
      const w = this.scale.width || 800;
      const h = this.scale.height || 450;
      const zone = this.latestPrivate?.myZone;
      if (zone && !this.latestPrivate?.isSpectator) {
        const cx = (zone.minX + zone.maxX) / 2;
        const cy = (zone.minY + zone.maxY) / 2;
        const fitW = w / 940;
        const fitH = h / 760;
        return {
          x: cx,
          y: cy,
          zoom: Phaser.Math.Clamp(Math.min(fitW, fitH), 0.65, 1.08),
        };
      }
      const fitW = w / 1500;
      const fitH = h / 1120;
      return {
        x: KINGDOM_WAR_ARENA_WIDTH / 2,
        y: KINGDOM_WAR_ARENA_HEIGHT / 2,
        zoom: Phaser.Math.Clamp(Math.min(fitW, fitH), 0.58, 0.95),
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

      const cam = this.cameras.main;
      const uiScale = Phaser.Math.Clamp(1 / Math.sqrt(cam.zoom), 0.9, 1.38);
      for (const entry of this.zoneLabels) {
        entry.container.setScale(uiScale);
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

      const lerpAlpha = 1 - Math.exp(-delta * 0.014);
      for (const visual of this.unitVisuals.values()) {
        const dx = visual.targetX - visual.sprite.x;
        const dy = visual.targetY - visual.sprite.y;
        const dist = Math.hypot(dx, dy);
        const moving = dist > 5;

        const nx = moving
          ? Phaser.Math.Linear(visual.sprite.x, visual.targetX, lerpAlpha)
          : visual.targetX;
        const ny = moving
          ? Phaser.Math.Linear(visual.sprite.y, visual.targetY, lerpAlpha)
          : visual.targetY;
        const depth = Math.round(ny);

        visual.sprite.setPosition(nx, ny);
        visual.sprite.setFlipX(moving ? dx < 0 : visual.facingLeft);
        visual.sprite.setDepth(depth);

        visual.shadow.setPosition(nx, ny + 3);
        visual.shadow.setDepth(depth - 1);

        const nextAnim = getUnitAnimKey(visual.unitType, moving, factionKey);
        if (visual.currentAnimKey !== nextAnim) {
          visual.currentAnimKey = nextAnim;
          this.safePlay(visual.sprite, nextAnim, true);
        }

        const inView = nx >= left && nx <= right && ny >= top && ny <= bottom;
        visual.sprite.setVisible(inView);
        visual.shadow.setVisible(inView);
      }
    }
  };
}
