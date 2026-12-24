'use client';

import {
  squareToAlgebraic,
  type ChessPieceKind,
  type ChessPromotionKind,
  type TinySwordsChessMoveRecord,
  type TinySwordsChessPrivateState,
  type TinySwordsChessPublicState,
} from '@parti/shared';
import { Clock, Crown, Flag, RotateCcw, ScrollText, Swords } from 'lucide-react';
import type PhaserType from 'phaser';
import { useEffect, useRef, useState } from 'react';
import { getFactionAtlasUrls, getWorldAtlasUrls } from './kingdomWar/atlasSpec';
import { formatClock } from './partyGameUi';

interface TinySwordsChessViewProps {
  publicState: TinySwordsChessPublicState;
  privateState: TinySwordsChessPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
  onPlayAgain?: () => Promise<void>;
}

const PIECE_NAMES: Record<ChessPieceKind, string> = {
  p: 'Piyon',
  n: 'At',
  b: 'Fil',
  r: 'Kale',
  q: 'Vezir',
  k: 'Kral',
};

const PIECE_UNICODE: Record<ChessPieceKind, string> = {
  p: '♟',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
  k: '♚',
};

const PIECE_VALUE: Record<ChessPieceKind, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function formatMoveNotation(m: TinySwordsChessMoveRecord): string {
  if (m.isCastle === 'king') return 'O-O';
  if (m.isCastle === 'queen') return 'O-O-O';
  const sym = m.piece === 'p' ? '' : PIECE_UNICODE[m.piece];
  const sep = m.captured ? '×' : '→';
  const promo = m.promotedTo ? `=${PIECE_UNICODE[m.promotedTo]}` : '';
  const suffix = m.isCheckmate ? '#' : m.isCheck ? '+' : '';
  return `${sym}${squareToAlgebraic(m.from)}${sep}${squareToAlgebraic(m.to)}${promo}${suffix}`;
}

interface ChessSceneHandle {
  sync: (
    pub: TinySwordsChessPublicState,
    priv: TinySwordsChessPrivateState | null,
    selectedSq: number | null,
  ) => void;
}

const WORLD_SIZE = 768;
const BOARD_ORIGIN = 96;
const SQ_SIZE = 72;

// Mavi krallık PNG'sinden (atli_*, kral_*) yalnızca mavi kumaş/kalkan/mızrak piksellerini kırmızıya çevirip
// atı kahverengi, tacı altın, zırhı gümüş bırakan temiz kırmızı takım dokusu üretir.
function createRedRecoloredTexture(scene: PhaserType.Scene, srcKey: string, dstKey: string): void {
  if (scene.textures.exists(dstKey) || !scene.textures.exists(srcKey)) return;
  const srcTex = scene.textures.get(srcKey);
  const srcImg = srcTex.getSourceImage() as HTMLImageElement | HTMLCanvasElement | undefined;
  if (!srcImg) return;
  const w = srcImg.width;
  const h = srcImg.height;
  if (!w || !h) return;
  const canvasTex = scene.textures.createCanvas(dstKey, w, h);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();
  ctx.drawImage(srcImg, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    if (a < 20) continue;
    const r = d[i]!;
    const g = d[i + 1]!;
    const b = d[i + 2]!;
    // Mavi ton baskın pikselleri kırmızı krallık tonuna çevir
    if (b > r + 18 && b >= g - 10) {
      d[i] = Math.min(255, Math.round(b * 1.08 + 18));
      d[i + 1] = Math.round(g * 0.42);
      d[i + 2] = Math.round(r * 0.55);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  canvasTex.refresh();
}

function createTinySwordsChessScene(
  Phaser: typeof PhaserType,
  getInitial: () => {
    pub: TinySwordsChessPublicState;
    priv: TinySwordsChessPrivateState | null;
    selectedSq: number | null;
  },
  onSquareTap: (sq: number) => void,
  onHandleReady: (handle: ChessSceneHandle) => void,
) {
  return class TinySwordsChessScene extends Phaser.Scene {
    private pub: TinySwordsChessPublicState = getInitial().pub;
    private priv: TinySwordsChessPrivateState | null = getInitial().priv;
    private selectedSq: number | null = getInitial().selectedSq;
    private waterBg: PhaserType.GameObjects.TileSprite | null = null;
    private waterPhase = 0;
    private highlightGfx: PhaserType.GameObjects.Graphics | null = null;
    private coordLayer: PhaserType.GameObjects.Container | null = null;
    private pieceLayer: PhaserType.GameObjects.Container | null = null;
    private lastAnimatedMoveSeq = 0;
    private lastFlipped: boolean | null = null;

    constructor() {
      super({ key: 'TinySwordsChessScene' });
    }

    preload(): void {
      const worldUrls = getWorldAtlasUrls();
      const blueUrls = getFactionAtlasUrls('blue');
      const redUrls = getFactionAtlasUrls('red');
      if (!this.textures.exists('world')) this.load.atlas('world', worldUrls.png, worldUrls.json);
      if (!this.textures.exists('faction_blue')) {
        this.load.atlas('faction_blue', blueUrls.png, blueUrls.json);
      }
      if (!this.textures.exists('faction_red')) {
        this.load.atlas('faction_red', redUrls.png, redUrls.json);
      }
      // Kullanıcının yüklediği gerçek Tiny Swords Atlı (atli_1..3) ve Kral (kral_1..3) sprite'ları
      for (const i of [1, 2, 3] as const) {
        if (!this.textures.exists(`ch_atli_blue_${i}`)) {
          this.load.image(`ch_atli_blue_${i}`, `/images/games/tiny-swords-chess/atli_${i}.png`);
        }
        if (!this.textures.exists(`ch_kral_blue_${i}`)) {
          this.load.image(`ch_kral_blue_${i}`, `/images/games/tiny-swords-chess/kral_${i}.png`);
        }
      }
    }

    create(): void {
      for (const i of [1, 2, 3] as const) {
        createRedRecoloredTexture(this, `ch_atli_blue_${i}`, `ch_atli_red_${i}`);
        createRedRecoloredTexture(this, `ch_kral_blue_${i}`, `ch_kral_red_${i}`);
      }
      this.createAnims();
      this.buildIslandBoard();
      this.coordLayer = this.add.container(0, 0).setDepth(16);
      this.highlightGfx = this.add.graphics().setDepth(18);
      this.pieceLayer = this.add.container(0, 0).setDepth(24);

      this.input.on('pointerdown', (pointer: PhaserType.Input.Pointer) => {
        const pt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const col = Math.floor((pt.x - BOARD_ORIGIN) / SQ_SIZE);
        const row = Math.floor((pt.y - BOARD_ORIGIN) / SQ_SIZE);
        if (col < 0 || col > 7 || row < 0 || row > 7) return;
        const flipped = this.priv?.mySeat === 1;
        const boardRow = flipped ? 7 - row : row;
        const boardCol = flipped ? 7 - col : col;
        onSquareTap(boardRow * 8 + boardCol);
      });

      this.renderBoardState();

      onHandleReady({
        sync: (pub, priv, selectedSq) => {
          this.pub = pub;
          this.priv = priv;
          this.selectedSq = selectedSq;
          if (!this.scene || !this.scene.isActive()) return;
          this.renderBoardState();
        },
      });
    }

    private ensureAnim(
      key: string,
      atlas: string,
      prefix: string,
      count: number,
      rate: number,
      repeat = -1,
    ): void {
      if (this.anims.exists(key) || !this.textures.exists(atlas)) return;
      const tex = this.textures.get(atlas);
      const frames: Array<{ key: string; frame: string }> = [];
      for (let i = 0; i < count; i += 1) {
        const f = `${prefix}_${i}`;
        if (!tex.has(f)) return;
        frames.push({ key: atlas, frame: f });
      }
      this.anims.create({ key, frames, frameRate: rate, repeat });
    }

    private createAnims(): void {
      this.ensureAnim('ch_water_foam', 'world', 'water_foam', 16, 10);
      this.ensureAnim('ch_tree1', 'world', 'tree1', 8, 6);
      this.ensureAnim('ch_tree2', 'world', 'tree2', 8, 6);
      this.ensureAnim('ch_fire', 'world', 'fire', 8, 12, 0);
      this.ensureAnim('ch_dust', 'world', 'dust', 8, 14, 0);
      for (const color of ['blue', 'red'] as const) {
        const fk = `faction_${color}`;
        this.ensureAnim(`${fk}_ch_pawn`, fk, 'pawn_idle', 8, 8);
        this.ensureAnim(`${fk}_ch_archer`, fk, 'archer_idle', 6, 8);
        this.ensureAnim(`${fk}_ch_monk`, fk, 'monk_idle', 6, 7);

        const knightKey = `ch_knight_anim_${color}`;
        if (!this.anims.exists(knightKey) && this.textures.exists(`ch_atli_${color}_1`)) {
          this.anims.create({
            key: knightKey,
            frames: [
              { key: `ch_atli_${color}_1` },
              { key: `ch_atli_${color}_2` },
              { key: `ch_atli_${color}_3` },
              { key: `ch_atli_${color}_2` },
            ],
            frameRate: 9,
            repeat: -1,
          });
        }
        const kingKey = `ch_king_anim_${color}`;
        if (!this.anims.exists(kingKey) && this.textures.exists(`ch_kral_${color}_1`)) {
          this.anims.create({
            key: kingKey,
            frames: [
              { key: `ch_kral_${color}_1` },
              { key: `ch_kral_${color}_2` },
              { key: `ch_kral_${color}_3` },
              { key: `ch_kral_${color}_2` },
            ],
            frameRate: 8,
            repeat: -1,
          });
        }
      }
    }

    private buildIslandBoard(): void {
      this.waterBg = this.add
        .tileSprite(0, 0, WORLD_SIZE, WORLD_SIZE, 'world', 'water_bg')
        .setOrigin(0, 0)
        .setDepth(0);

      // Gerçek Tiny Swords çimen ada tabanı (cols 1..10, rows 1..10) + doğal kıyı köpüğü
      for (let r = 1; r <= 10; r += 1) {
        for (let c = 1; c <= 10; c += 1) {
          const isEdge = r === 1 || r === 10 || c === 1 || c === 10;
          if (isEdge) {
            const foam = this.add
              .sprite(c * 64 + 32, r * 64 + 32, 'world', 'water_foam_0')
              .setScale(0.75)
              .setAlpha(0.85)
              .setDepth(2);
            if (this.anims.exists('ch_water_foam')) {
              foam.play({ key: 'ch_water_foam', startFrame: ((r + c) * 2) % 16 });
            }
          }
          const tc = c === 1 ? 0 : c === 10 ? 2 : 1;
          const tr = r === 1 ? 0 : r === 10 ? 2 : 1;
          this.add
            .image(c * 64, r * 64, 'world', `tile_c${tc}_r${tr}`)
            .setOrigin(0, 0)
            .setDepth(4);
        }
      }

      // Ahşap/altın satranç çerçevesi ve 8x8 Tiny Swords çim tahta
      const bg = this.add.graphics().setDepth(6);
      bg.fillStyle(0x451a03, 1);
      bg.fillRoundedRect(
        BOARD_ORIGIN - 26,
        BOARD_ORIGIN - 26,
        SQ_SIZE * 8 + 52,
        SQ_SIZE * 8 + 52,
        16,
      );
      bg.lineStyle(4, 0xf59e0b, 0.9);
      bg.strokeRoundedRect(
        BOARD_ORIGIN - 24,
        BOARD_ORIGIN - 24,
        SQ_SIZE * 8 + 48,
        SQ_SIZE * 8 + 48,
        14,
      );

      for (let r = 0; r < 8; r += 1) {
        for (let c = 0; c < 8; c += 1) {
          const isLight = (r + c) % 2 === 0;
          bg.fillStyle(isLight ? 0x90d466 : 0x518c3d, 1);
          bg.fillRect(BOARD_ORIGIN + c * SQ_SIZE, BOARD_ORIGIN + r * SQ_SIZE, SQ_SIZE, SQ_SIZE);
          if (!isLight) {
            bg.fillStyle(0x3f752f, 0.35);
            bg.fillRect(
              BOARD_ORIGIN + c * SQ_SIZE + 4,
              BOARD_ORIGIN + r * SQ_SIZE + 4,
              SQ_SIZE - 8,
              SQ_SIZE - 8,
            );
          }
        }
      }

      // Köşelerde sallanan Tiny Swords ağaçları
      [
        { x: 46, y: 54, anim: 'ch_tree1', frame: 'tree1_0' },
        { x: 722, y: 56, anim: 'ch_tree2', frame: 'tree2_0' },
        { x: 46, y: 714, anim: 'ch_tree2', frame: 'tree2_0' },
        { x: 722, y: 714, anim: 'ch_tree1', frame: 'tree1_0' },
      ].forEach((t, idx) => {
        const sp = this.add.sprite(t.x, t.y, 'world', t.frame).setScale(0.55).setDepth(10);
        if (this.anims.exists(t.anim)) sp.play({ key: t.anim, startFrame: idx * 2 });
      });
    }

    private renderCoordinates(flipped: boolean): void {
      if (!this.coordLayer || this.lastFlipped === flipped) return;
      this.lastFlipped = flipped;
      this.coordLayer.removeAll(true);

      const style: PhaserType.Types.GameObjects.Text.TextStyle = {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#FDE68A',
        resolution: 2,
      };

      for (let i = 0; i < 8; i += 1) {
        const fileChar = String.fromCharCode(97 + (flipped ? 7 - i : i));
        const rankStr = String(flipped ? i + 1 : 8 - i);
        const cx = BOARD_ORIGIN + i * SQ_SIZE + SQ_SIZE / 2;
        const cy = BOARD_ORIGIN + i * SQ_SIZE + SQ_SIZE / 2;

        this.coordLayer.add(
          this.add.text(cx, BOARD_ORIGIN + SQ_SIZE * 8 + 13, fileChar, style).setOrigin(0.5),
        );
        this.coordLayer.add(this.add.text(cx, BOARD_ORIGIN - 13, fileChar, style).setOrigin(0.5));
        this.coordLayer.add(this.add.text(BOARD_ORIGIN - 13, cy, rankStr, style).setOrigin(0.5));
        this.coordLayer.add(
          this.add.text(BOARD_ORIGIN + SQ_SIZE * 8 + 13, cy, rankStr, style).setOrigin(0.5),
        );
      }
    }

    private sqToCenter(sq: number): { x: number; y: number } {
      const flipped = this.priv?.mySeat === 1;
      const r = Math.floor(sq / 8);
      const c = sq % 8;
      const vr = flipped ? 7 - r : r;
      const vc = flipped ? 7 - c : c;
      return {
        x: BOARD_ORIGIN + vc * SQ_SIZE + SQ_SIZE / 2,
        y: BOARD_ORIGIN + vr * SQ_SIZE + SQ_SIZE / 2,
      };
    }

    private renderBoardState(): void {
      if (!this.highlightGfx || !this.pieceLayer) return;
      this.renderCoordinates(this.priv?.mySeat === 1);

      const g = this.highlightGfx;
      g.clear();

      const isFreshMove = Boolean(
        this.pub.lastMove && this.pub.lastMove.seq > this.lastAnimatedMoveSeq,
      );
      if (this.pub.lastMove) {
        for (const sq of [this.pub.lastMove.from, this.pub.lastMove.to]) {
          const pt = this.sqToCenter(sq);
          g.fillStyle(0xfacc15, 0.34);
          g.fillRect(pt.x - SQ_SIZE / 2, pt.y - SQ_SIZE / 2, SQ_SIZE, SQ_SIZE);
        }
        if (isFreshMove && this.pub.lastMove.captured) {
          const capPt = this.sqToCenter(this.pub.lastMove.to);
          if (this.anims.exists('ch_fire')) {
            const fx = this.add
              .sprite(capPt.x, capPt.y, 'world', 'fire_0')
              .setScale(1.35)
              .setDepth(45);
            fx.play('ch_fire');
            fx.once('animationcomplete', () => fx.destroy());
          }
          if (this.anims.exists('ch_dust')) {
            const ds = this.add
              .sprite(capPt.x, capPt.y + 8, 'world', 'dust_0')
              .setScale(1.25)
              .setDepth(44);
            ds.play('ch_dust');
            ds.once('animationcomplete', () => ds.destroy());
          }
        }
        this.lastAnimatedMoveSeq = this.pub.lastMove.seq;
      }

      if (this.pub.inCheckSeat !== null) {
        const kSq = this.pub.board.findIndex(
          (p) => p && p.kind === 'k' && p.seat === this.pub.inCheckSeat,
        );
        if (kSq >= 0) {
          const pt = this.sqToCenter(kSq);
          g.fillStyle(0xef4444, 0.5);
          g.fillRect(pt.x - SQ_SIZE / 2, pt.y - SQ_SIZE / 2, SQ_SIZE, SQ_SIZE);
        }
      }

      if (this.selectedSq !== null) {
        const selPt = this.sqToCenter(this.selectedSq);
        g.lineStyle(4, 0xfef08a, 0.95);
        g.strokeRect(
          selPt.x - SQ_SIZE / 2 + 2,
          selPt.y - SQ_SIZE / 2 + 2,
          SQ_SIZE - 4,
          SQ_SIZE - 4,
        );

        const moves = (this.priv?.legalMoves ?? []).filter((m) => m.from === this.selectedSq);
        for (const m of moves) {
          const pt = this.sqToCenter(m.to);
          if (m.isCapture) {
            g.lineStyle(4, 0xfb7185, 0.95);
            g.strokeCircle(pt.x, pt.y, 26);
          } else {
            g.fillStyle(0xfef08a, 0.85);
            g.fillCircle(pt.x, pt.y, 10);
          }
        }
      }

      this.pieceLayer.removeAll(true);
      for (let sq = 0; sq < 64; sq += 1) {
        const piece = this.pub.board[sq];
        if (!piece) continue;
        const pt = this.sqToCenter(sq);
        const color = piece.seat === 0 ? 'blue' : 'red';
        const fKey = `faction_${color}`;

        const shadow = this.add
          .image(pt.x, pt.y + 20, 'world', 'shadow')
          .setScale(0.55, 0.3)
          .setAlpha(0.48);
        this.pieceLayer.add(shadow);

        if (piece.kind === 'r') {
          const tower = this.add
            .image(pt.x, pt.y + 18, fKey, 'watchtower')
            .setOrigin(0.5, 0.86)
            .setScale(0.34);
          this.pieceLayer.add(tower);
        } else if (piece.kind === 'n') {
          // Dururken sabit (atli_1), yalnızca ilerlerken 3 kareli koşu animasyonu oynar
          const isMovingNow = isFreshMove && this.pub.lastMove?.to === sq;
          const startPt =
            isMovingNow && this.pub.lastMove ? this.sqToCenter(this.pub.lastMove.from) : pt;
          const knight = this.add
            .sprite(startPt.x, startPt.y + 4, `ch_atli_${color}_1`)
            .setOrigin(0.5, 0.62)
            .setScale(0.86)
            .setFlipX(piece.seat === 1);
          if (isMovingNow) {
            shadow.setPosition(startPt.x, startPt.y + 20);
            if (this.anims.exists(`ch_knight_anim_${color}`)) {
              knight.play(`ch_knight_anim_${color}`);
            }
            this.tweens.add({
              targets: knight,
              x: pt.x,
              y: pt.y + 4,
              duration: 380,
              ease: 'Sine.easeInOut',
              onComplete: () => {
                if (knight.scene) {
                  knight.stop();
                  knight.setTexture(`ch_atli_${color}_1`);
                }
              },
            });
            this.tweens.add({
              targets: shadow,
              x: pt.x,
              y: pt.y + 20,
              duration: 380,
              ease: 'Sine.easeInOut',
            });
          }
          this.pieceLayer.add(knight);
        } else if (piece.kind === 'k') {
          // Dururken sabit (kral_1), yalnızca ilerlerken 3 kareli yürüyüş animasyonu oynar
          const isMovingNow = isFreshMove && this.pub.lastMove?.to === sq;
          const startPt =
            isMovingNow && this.pub.lastMove ? this.sqToCenter(this.pub.lastMove.from) : pt;
          const king = this.add
            .sprite(startPt.x, startPt.y + 6, `ch_kral_${color}_1`)
            .setOrigin(0.5, 0.65)
            .setScale(1.12);
          if (isMovingNow) {
            shadow.setPosition(startPt.x, startPt.y + 20);
            if (this.anims.exists(`ch_king_anim_${color}`)) {
              king.play(`ch_king_anim_${color}`);
            }
            this.tweens.add({
              targets: king,
              x: pt.x,
              y: pt.y + 6,
              duration: 360,
              ease: 'Sine.easeInOut',
              onComplete: () => {
                if (king.scene) {
                  king.stop();
                  king.setTexture(`ch_kral_${color}_1`);
                }
              },
            });
            this.tweens.add({
              targets: shadow,
              x: pt.x,
              y: pt.y + 20,
              duration: 360,
              ease: 'Sine.easeInOut',
            });
          }
          this.pieceLayer.add(king);
        } else if (piece.kind === 'q') {
          // Vezirler için Tiny Swords Keşiş (monk_idle)
          const queen = this.add
            .sprite(pt.x, pt.y + 10, fKey, 'monk_idle_0')
            .setOrigin(0.5, 0.72)
            .setScale(0.92)
            .setFlipX(piece.seat === 1);
          if (this.anims.exists(`${fKey}_ch_monk`)) queen.play(`${fKey}_ch_monk`);
          this.pieceLayer.add(queen);
        } else if (piece.kind === 'b') {
          // Filler için Tiny Swords Okçuları (archer_idle)
          const bishop = this.add
            .sprite(pt.x, pt.y + 10, fKey, 'archer_idle_0')
            .setOrigin(0.5, 0.72)
            .setScale(0.84)
            .setFlipX(piece.seat === 1);
          if (this.anims.exists(`${fKey}_ch_archer`)) bishop.play(`${fKey}_ch_archer`);
          this.pieceLayer.add(bishop);
        } else {
          const pawn = this.add
            .sprite(pt.x, pt.y + 10, fKey, 'pawn_idle_0')
            .setOrigin(0.5, 0.72)
            .setScale(0.78)
            .setFlipX(piece.seat === 1);
          if (this.anims.exists(`${fKey}_ch_pawn`)) pawn.play(`${fKey}_ch_pawn`);
          this.pieceLayer.add(pawn);
        }
      }
    }

    override update(_time: number, delta: number): void {
      const dt = Math.min(0.05, delta / 1000);
      if (this.waterBg) {
        this.waterPhase += dt * 12;
        this.waterBg.tilePositionY = this.waterPhase % 64;
      }
    }
  };
}

export function TinySwordsChessView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onReturnToLobby,
  onPlayAgain,
}: TinySwordsChessViewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<ChessSceneHandle | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const [selectedSq, setSelectedSq] = useState<number | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: number; to: number } | null>(null);

  const latestRef = useRef({
    publicState,
    privateState,
    selectedSq,
    isActionPending,
    onAction,
    onClearError,
  });
  latestRef.current = {
    publicState,
    privateState,
    selectedSq,
    isActionPending,
    onAction,
    onClearError,
  };

  const mySeat = privateState?.mySeat ?? 0;
  const isMyTurn = publicState.phase === 'PLAYING' && publicState.currentSeat === mySeat;
  const topPlayer = publicState.players[mySeat === 0 ? 1 : 0];
  const bottomPlayer = publicState.players[mySeat];

  const bluePlayer = publicState.players[0];
  const redPlayer = publicState.players[1];
  const blueCapturedVal = bluePlayer.capturedPieces.reduce((s, k) => s + PIECE_VALUE[k], 0);
  const redCapturedVal = redPlayer.capturedPieces.reduce((s, k) => s + PIECE_VALUE[k], 0);
  const materialDiff = blueCapturedVal - redCapturedVal;

  // Hamleleri çiftler halinde (1. Beyaz / Siyah) grupla
  const moveRows: Array<{
    turn: number;
    blue: TinySwordsChessMoveRecord;
    red?: TinySwordsChessMoveRecord;
  }> = [];
  const history = publicState.moveHistory ?? [];
  for (let i = 0; i < history.length; i += 2) {
    moveRows.push({
      turn: Math.floor(i / 2) + 1,
      blue: history[i]!,
      red: history[i + 1],
    });
  }

  useEffect(() => {
    setSelectedSq(null);
    setPendingPromo(null);
  }, [publicState.moveCount, publicState.phase]);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [history.length]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let destroyed = false;
    let game: PhaserType.Game | null = null;

    void import('phaser').then((mod) => {
      if (destroyed || !host) return;
      const Phaser = mod.default;
      const SceneClass = createTinySwordsChessScene(
        Phaser,
        () => ({
          pub: latestRef.current.publicState,
          priv: latestRef.current.privateState,
          selectedSq: latestRef.current.selectedSq,
        }),
        (sq) => {
          const cur = latestRef.current;
          if (cur.publicState.phase !== 'PLAYING' || cur.isActionPending || !cur.privateState)
            return;
          if (cur.publicState.currentSeat !== cur.privateState.mySeat) return;

          if (cur.selectedSq !== null) {
            const found = cur.privateState.legalMoves.find(
              (m) => m.from === cur.selectedSq && m.to === sq,
            );
            if (found) {
              if (found.needsPromotion) {
                setPendingPromo({ from: found.from, to: found.to });
              } else {
                cur.onClearError?.();
                setSelectedSq(null);
                void cur.onAction({ type: 'MAKE_MOVE', from: found.from, to: found.to });
              }
              return;
            }
          }

          const piece = cur.publicState.board[sq];
          if (piece && piece.seat === cur.privateState.mySeat) {
            setSelectedSq((prev) => (prev === sq ? null : sq));
          } else {
            setSelectedSq(null);
          }
        },
        (handle) => {
          handleRef.current = handle;
          handle.sync(
            latestRef.current.publicState,
            latestRef.current.privateState,
            latestRef.current.selectedSq,
          );
        },
      );

      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        width: WORLD_SIZE,
        height: WORLD_SIZE,
        backgroundColor: '#0B4A6B',
        pixelArt: true,
        antialias: false,
        audio: { noAudio: true },
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        scene: [SceneClass],
      });
    });

    return () => {
      destroyed = true;
      handleRef.current = null;
      game?.destroy(true);
    };
  }, []);

  useEffect(() => {
    handleRef.current?.sync(publicState, privateState, selectedSq);
  }, [publicState, privateState, selectedSq]);

  const submitPromotion = (promo: ChessPromotionKind) => {
    if (!pendingPromo) return;
    onClearError?.();
    void onAction({
      type: 'MAKE_MOVE',
      from: pendingPromo.from,
      to: pendingPromo.to,
      promotion: promo,
    });
    setPendingPromo(null);
    setSelectedSq(null);
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-3 px-2 py-2 text-white lg:grid-cols-[minmax(0,1fr)_280px]">
      {/* SOL SÜTUN: Oyuncu Çubukları + Satranç Adası */}
      <div className="flex flex-col gap-2">
        {/* Üst Oyuncu (Rakip) */}
        <div
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(35,22,13,0.92), rgba(20,13,9,0.96)), url(/images/games/kingdom-war/ui/wood-table.png)',
          }}
          className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 shadow-lg ${
            publicState.currentSeat === topPlayer.seat && publicState.phase === 'PLAYING'
              ? 'border-amber-400'
              : 'border-amber-500/30'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <img
              src={`/images/games/kingdom-war/ui/avatar-${topPlayer.factionColor}.png`}
              alt=""
              className="h-9 w-9 rounded-lg border border-amber-300/60 bg-slate-900 object-cover [image-rendering:pixelated]"
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-black">{topPlayer.nickname}</div>
              <div className="text-xs text-amber-200/80">
                {topPlayer.seat === 0 ? 'Mavi Krallık' : 'Kırmızı Krallık'}
              </div>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1 font-mono text-sm font-black tabular-nums">
            <Clock className="h-4 w-4 text-sky-300" />
            {formatClock(topPlayer.remainingMs)}
          </div>
        </div>

        {/* Durum / Hata Şeridi */}
        {publicState.statusMessage || actionError ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/35 bg-slate-950/85 px-3 py-1.5 text-center text-xs font-extrabold text-amber-200">
            <Swords className="h-3.5 w-3.5 text-amber-300" />
            <span>{actionError ?? publicState.statusMessage}</span>
          </div>
        ) : null}

        {/* Phaser Tiny Swords Satranç Adası */}
        <div className="relative mx-auto aspect-square w-full max-w-[580px] overflow-hidden rounded-3xl border-2 border-amber-500/45 bg-[#0B4A6B] shadow-2xl">
          <div ref={hostRef} className="h-full w-full touch-none select-none" />

          {pendingPromo ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
              <div className="w-full max-w-xs rounded-2xl border-2 border-amber-400/70 bg-slate-900 p-4 text-center shadow-2xl">
                <h3 className="mb-3 text-sm font-black text-amber-300">Piyon Terfisi Seç</h3>
                <div className="grid grid-cols-2 gap-2">
                  {(['q', 'r', 'b', 'n'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => submitPromotion(k)}
                      className="flex flex-col items-center gap-1 rounded-xl border border-amber-300/40 bg-amber-500/15 p-2.5 text-xs font-black text-white hover:bg-amber-400/30"
                    >
                      <span className="text-2xl">{PIECE_UNICODE[k]}</span>
                      <span>{PIECE_NAMES[k]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {publicState.phase === 'GAME_OVER' ? (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
              <div className="w-full max-w-sm rounded-3xl border-2 border-amber-400/60 bg-slate-950/95 p-5 text-center shadow-2xl">
                <Crown className="mx-auto mb-2 h-8 w-8 text-amber-300" />
                <h2 className="text-lg font-black text-white">
                  {publicState.isDraw
                    ? 'Berabere!'
                    : publicState.winnerIds.includes(currentPlayerId)
                      ? 'Zafer Senin!'
                      : 'Mağlubiyet'}
                </h2>
                <p className="mt-1 text-xs text-slate-300">{publicState.statusMessage}</p>
                <div className="mt-4 flex justify-center gap-2">
                  {isHost && onPlayAgain ? (
                    <button
                      type="button"
                      onClick={() => void onPlayAgain()}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-black text-slate-950"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Tekrar Oyna
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void onReturnToLobby()}
                    className="inline-flex h-10 items-center rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-black text-white"
                  >
                    Lobiye Dön
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Alt Oyuncu (Ben) + Çekil */}
        <div
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(35,22,13,0.92), rgba(20,13,9,0.96)), url(/images/games/kingdom-war/ui/wood-table.png)',
          }}
          className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2 shadow-lg ${
            isMyTurn ? 'border-emerald-400' : 'border-amber-500/30'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <img
              src={`/images/games/kingdom-war/ui/avatar-${bottomPlayer.factionColor}.png`}
              alt=""
              className="h-9 w-9 rounded-lg border border-amber-300/60 bg-slate-900 object-cover [image-rendering:pixelated]"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate text-sm font-black">
                <span>{bottomPlayer.nickname}</span>
                {isMyTurn ? (
                  <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    Sıra Sende
                  </span>
                ) : null}
              </div>
              <div className="text-xs text-amber-200/80">
                {bottomPlayer.seat === 0 ? 'Mavi Krallık' : 'Kırmızı Krallık'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1 font-mono text-sm font-black tabular-nums">
              <Clock className="h-4 w-4 text-emerald-300" />
              {formatClock(bottomPlayer.remainingMs)}
            </div>
            {publicState.phase === 'PLAYING' ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => void onAction({ type: 'RESIGN' })}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-400/45 bg-rose-500/20 px-2.5 text-xs font-black text-rose-200 hover:bg-rose-500/30"
                title="Oyundan çekil"
              >
                <Flag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Çekil</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* SAĞ PANEL: Yenen Taşlar (Mavi & Kırmızı) + Hamle Koordinatları Geçmişi */}
      <aside className="flex flex-col gap-2.5">
        {/* Yenen Taşlar Kartı */}
        <section
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(35,22,13,0.92), rgba(20,13,9,0.96)), url(/images/games/kingdom-war/ui/wood-table.png)',
          }}
          className="rounded-2xl border-2 border-amber-500/40 p-3 shadow-xl"
        >
          <div className="mb-2 flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-amber-300">
            <Swords className="h-3.5 w-3.5" />
            <span>Alınan Taşlar</span>
          </div>

          {/* Kırmızı Krallığın Aldığı Mavi Taşlar */}
          <div className="mb-2 rounded-xl border border-rose-400/30 bg-rose-950/40 p-2">
            <div className="mb-1 flex items-center justify-between text-[11px] font-black text-rose-200">
              <span>🔴 {redPlayer.nickname}</span>
              {materialDiff < 0 ? (
                <span className="rounded bg-rose-500/30 px-1.5 text-[10px] text-rose-100">
                  +{Math.abs(materialDiff)}
                </span>
              ) : null}
            </div>
            <div className="flex min-h-7 flex-wrap items-center gap-1 text-lg leading-none text-sky-300">
              {redPlayer.capturedPieces.length > 0 ? (
                redPlayer.capturedPieces.map((k, idx) => (
                  <span key={`${k}-${idx}`} title={PIECE_NAMES[k]}>
                    {PIECE_UNICODE[k]}
                  </span>
                ))
              ) : (
                <span className="text-[11px] font-semibold text-slate-400">Henüz taş almadı</span>
              )}
            </div>
          </div>

          {/* Mavi Krallığın Aldığı Kırmızı Taşlar */}
          <div className="rounded-xl border border-sky-400/30 bg-sky-950/40 p-2">
            <div className="mb-1 flex items-center justify-between text-[11px] font-black text-sky-200">
              <span>🔵 {bluePlayer.nickname}</span>
              {materialDiff > 0 ? (
                <span className="rounded bg-sky-500/30 px-1.5 text-[10px] text-sky-100">
                  +{materialDiff}
                </span>
              ) : null}
            </div>
            <div className="flex min-h-7 flex-wrap items-center gap-1 text-lg leading-none text-rose-300">
              {bluePlayer.capturedPieces.length > 0 ? (
                bluePlayer.capturedPieces.map((k, idx) => (
                  <span key={`${k}-${idx}`} title={PIECE_NAMES[k]}>
                    {PIECE_UNICODE[k]}
                  </span>
                ))
              ) : (
                <span className="text-[11px] font-semibold text-slate-400">Henüz taş almadı</span>
              )}
            </div>
          </div>
        </section>

        {/* Hamle Koordinatları Geçmişi */}
        <section
          style={{
            backgroundImage:
              'linear-gradient(180deg, rgba(35,22,13,0.92), rgba(20,13,9,0.96)), url(/images/games/kingdom-war/ui/wood-table.png)',
          }}
          className="flex min-h-[220px] flex-1 flex-col rounded-2xl border-2 border-amber-500/40 p-3 shadow-xl lg:max-h-[430px]"
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-amber-300">
              <ScrollText className="h-3.5 w-3.5" />
              <span>Hamleler</span>
            </div>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-200">
              {history.length} hamle
            </span>
          </div>

          <div className="mb-1 grid grid-cols-[28px_1fr_1fr] gap-1 border-b border-amber-400/20 pb-1 text-[10px] font-black uppercase text-amber-200/70">
            <span>#</span>
            <span>Mavi</span>
            <span>Kırmızı</span>
          </div>

          <div className="flex-1 space-y-1 overflow-y-auto pr-1 font-mono text-xs">
            {moveRows.length === 0 ? (
              <div className="py-6 text-center font-sans text-xs text-slate-400">
                İlk hamle bekleniyor…
              </div>
            ) : (
              moveRows.map((row, idx) => {
                const isLastRow = idx === moveRows.length - 1;
                return (
                  <div
                    key={row.turn}
                    className={`grid grid-cols-[28px_1fr_1fr] items-center gap-1 rounded-lg px-1.5 py-1 ${
                      isLastRow ? 'bg-amber-400/15 font-black' : 'bg-slate-950/45'
                    }`}
                  >
                    <span className="text-[11px] text-amber-300/80">{row.turn}.</span>
                    <span className="truncate text-sky-200">{formatMoveNotation(row.blue)}</span>
                    <span className="truncate text-rose-200">
                      {row.red ? formatMoveNotation(row.red) : '—'}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={logEndRef} />
          </div>
        </section>
      </aside>
    </div>
  );
}
