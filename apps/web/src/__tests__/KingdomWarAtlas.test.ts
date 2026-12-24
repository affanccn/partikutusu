import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  KINGDOM_WAR_ARENA_FORESTS,
  KINGDOM_WAR_ARENA_HEIGHT,
  KINGDOM_WAR_ARENA_HILLS,
  KINGDOM_WAR_ARENA_LAKES,
  KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS,
  KINGDOM_WAR_ARENA_WIDTH,
  KINGDOM_WAR_FACTION_COLORS,
  buildArenaZonesForPlayers,
  isPointInArenaZone,
} from '@parti/shared';
import { describe, expect, it } from 'vitest';
import {
  ARENA_CAMP_ANCHORS,
  ARENA_PERIMETER_DECOR,
} from '../components/games/kingdomWar/KingdomWarArenaScene';
import { KINGDOM_WAR_ATLAS_HASHES } from '../components/games/kingdomWar/atlasHashes';
import {
  REQUIRED_FACTION_ANIMS,
  REQUIRED_FACTION_STATIC_FRAMES,
  REQUIRED_WORLD_ANIMS,
  REQUIRED_WORLD_STATIC_FRAMES,
  getFactionAtlasUrls,
  getWorldAtlasUrls,
} from '../components/games/kingdomWar/atlasSpec';

interface AtlasFrameEntry {
  frame: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
}

interface AtlasManifestJson {
  frames: Record<string, AtlasFrameEntry>;
  meta: {
    image: string;
    size: { w: number; h: number };
  };
}

const ATLAS_DIR = path.resolve(process.cwd(), 'public/images/games/kingdom-war/atlas');

function readAtlas(name: string): {
  json: AtlasManifestJson;
  jsonRaw: string;
  pngBuf: Buffer;
  pngWidth: number;
  pngHeight: number;
} {
  const jsonPath = path.join(ATLAS_DIR, `${name}.json`);
  const pngPath = path.join(ATLAS_DIR, `${name}.png`);
  expect(fs.existsSync(jsonPath)).toBe(true);
  expect(fs.existsSync(pngPath)).toBe(true);

  const jsonRaw = fs.readFileSync(jsonPath, 'utf8');
  const json = JSON.parse(jsonRaw) as AtlasManifestJson;
  const pngBuf = fs.readFileSync(pngPath);
  const pngWidth = pngBuf.readUInt32BE(16);
  const pngHeight = pngBuf.readUInt32BE(20);
  return { json, jsonRaw, pngBuf, pngWidth, pngHeight };
}

function sha12(pngBuf: Buffer, jsonRaw: string): string {
  return crypto.createHash('sha256').update(pngBuf).update(jsonRaw).digest('hex').slice(0, 12);
}

describe('Krallıkların Savaşı — Atlas Kare, Animasyon ve Cache-Busting Doğrulaması', () => {
  it('world-atlas tüm statik kareleri, animasyon karelerini ve geçerli PNG sınırlarını içerir', () => {
    const { json, jsonRaw, pngBuf, pngWidth, pngHeight } = readAtlas('world-atlas');
    expect(json.meta.size).toEqual({ w: pngWidth, h: pngHeight });
    expect(KINGDOM_WAR_ATLAS_HASHES.world).toBe(sha12(pngBuf, jsonRaw));

    const urls = getWorldAtlasUrls();
    expect(urls.png).toContain(`?v=${KINGDOM_WAR_ATLAS_HASHES.world}`);
    expect(urls.json).toContain(`?v=${KINGDOM_WAR_ATLAS_HASHES.world}`);

    for (const frameName of REQUIRED_WORLD_STATIC_FRAMES) {
      expect(json.frames[frameName], `world-atlas eksik statik kare: ${frameName}`).toBeDefined();
    }

    for (const anim of REQUIRED_WORLD_ANIMS) {
      for (let i = 0; i < anim.count; i += 1) {
        const frameName = `${anim.prefix}_${i}`;
        expect(
          json.frames[frameName],
          `world-atlas eksik animasyon karesi: ${frameName}`,
        ).toBeDefined();
      }
    }

    for (const [name, entry] of Object.entries(json.frames)) {
      expect(entry.frame.x, `${name}.x`).toBeGreaterThanOrEqual(0);
      expect(entry.frame.y, `${name}.y`).toBeGreaterThanOrEqual(0);
      expect(entry.frame.x + entry.frame.w, `${name}.right`).toBeLessThanOrEqual(pngWidth);
      expect(entry.frame.y + entry.frame.h, `${name}.bottom`).toBeLessThanOrEqual(pngHeight);
    }
  });

  for (const color of KINGDOM_WAR_FACTION_COLORS) {
    it(`faction-${color} tüm bina, köylü ve asker animasyon karelerini eksiksiz içerir ve sürüm hash'i eşleşir`, () => {
      const { json, jsonRaw, pngBuf, pngWidth, pngHeight } = readAtlas(`faction-${color}`);
      expect(json.meta.size).toEqual({ w: pngWidth, h: pngHeight });
      expect(KINGDOM_WAR_ATLAS_HASHES[color]).toBe(sha12(pngBuf, jsonRaw));

      const urls = getFactionAtlasUrls(color);
      expect(urls.png).toContain(`faction-${color}.png?v=${KINGDOM_WAR_ATLAS_HASHES[color]}`);
      expect(urls.json).toContain(`faction-${color}.json?v=${KINGDOM_WAR_ATLAS_HASHES[color]}`);

      for (const frameName of REQUIRED_FACTION_STATIC_FRAMES) {
        expect(
          json.frames[frameName],
          `faction-${color} eksik statik kare: ${frameName}`,
        ).toBeDefined();
      }

      for (const anim of REQUIRED_FACTION_ANIMS) {
        expect(anim.prefix).not.toBe('castle');
        for (let i = 0; i < anim.count; i += 1) {
          const frameName = `${anim.prefix}_${i}`;
          const entry = json.frames[frameName];
          expect(entry, `faction-${color} eksik animasyon karesi: ${frameName}`).toBeDefined();
          // Asker/köylü karesi asla castle boyutunda veya castle koordinatında olamaz
          expect(entry!.frame).not.toEqual(json.frames.castle!.frame);
        }
      }

      for (const [name, entry] of Object.entries(json.frames)) {
        expect(entry.frame.x, `${color}/${name}.x`).toBeGreaterThanOrEqual(0);
        expect(entry.frame.y, `${color}/${name}.y`).toBeGreaterThanOrEqual(0);
        expect(entry.frame.x + entry.frame.w, `${color}/${name}.right`).toBeLessThanOrEqual(
          pngWidth,
        );
        expect(entry.frame.y + entry.frame.h, `${color}/${name}.bottom`).toBeLessThanOrEqual(
          pngHeight,
        );
      }
    });
  }

  it('savaş arenası engelleri (orman, kaya, kütük, kalıntı ve kamplar) hiçbir oyuncu bölgesini veya orta savaş yolunu kapatmaz', () => {
    const four = [
      { playerId: 'p1', nickname: 'A', factionColor: 'blue' as const },
      { playerId: 'p2', nickname: 'B', factionColor: 'red' as const },
      { playerId: 'p3', nickname: 'C', factionColor: 'yellow' as const },
      { playerId: 'p4', nickname: 'D', factionColor: 'purple' as const },
    ];
    const allZones = [
      ...buildArenaZonesForPlayers(four.slice(0, 2)),
      ...buildArenaZonesForPlayers(four.slice(0, 3)),
      ...buildArenaZonesForPlayers(four),
    ];

    // Sunucu oynanabilir savaş alanı (KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS) tamamen açık olmalı
    const bounds = KINGDOM_WAR_ARENA_PLAYABLE_BOUNDS;
    const distPointToSegment = (
      px: number,
      py: number,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ): number => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    };

    const zoneCenters = allZones.map((z) => ({
      x: (z.minX + z.maxX) / 2,
      y: (z.minY + z.maxY) / 2,
    }));
    const arenaCenter = { x: KINGDOM_WAR_ARENA_WIDTH / 2, y: KINGDOM_WAR_ARENA_HEIGHT / 2 };

    for (const d of ARENA_PERIMETER_DECOR) {
      for (const z of allZones) {
        expect(
          isPointInArenaZone(z, d.x, d.y),
          `Dekor (${d.variant} @ ${d.x},${d.y}) ${z.slot} bölgesine giriyor!`,
        ).toBe(false);
      }
      const inPlayableBattlefield =
        d.x >= bounds.minX && d.x <= bounds.maxX && d.y >= bounds.minY && d.y <= bounds.maxY;
      expect(
        inPlayableBattlefield,
        `Dekor (${d.variant} @ ${d.x},${d.y}) oynanabilir savaş alanına giriyor!`,
      ).toBe(false);

      // Hiçbir dekor, herhangi bir oyuncu bölgesi merkezinden arena merkezine giden yürüyüş yoluna yaklaşmamalı
      for (const c of zoneCenters) {
        expect(
          distPointToSegment(d.x, d.y, c.x, c.y, arenaCenter.x, arenaCenter.y),
          `Dekor (${d.variant} @ ${d.x},${d.y}) merkez yürüyüş yolunu kapatıyor!`,
        ).toBeGreaterThanOrEqual(40);
      }
    }

    for (const [slot, camp] of Object.entries(ARENA_CAMP_ANCHORS)) {
      for (const z of allZones) {
        expect(
          isPointInArenaZone(z, camp.x, camp.y),
          `Kamp (${slot} @ ${camp.x},${camp.y}) ${z.slot} bölgesine giriyor!`,
        ).toBe(false);
      }
      const campInsidePlayable =
        camp.x >= bounds.minX &&
        camp.x <= bounds.maxX &&
        camp.y >= bounds.minY &&
        camp.y <= bounds.maxY;
      expect(
        campInsidePlayable,
        `Kamp (${slot} @ ${camp.x},${camp.y}) oynanabilir savaş alanına giriyor!`,
      ).toBe(false);
    }

    // Okçu Tepeleri, Yavaşlatan Ormanlar ve Geçilemez Göller hiçbir oyuncu bölgesine girmemeli ve oynanabilir alanda olmalı
    for (const rect of [
      ...KINGDOM_WAR_ARENA_HILLS,
      ...KINGDOM_WAR_ARENA_FORESTS,
      ...KINGDOM_WAR_ARENA_LAKES,
    ]) {
      expect(rect.minX).toBeGreaterThanOrEqual(bounds.minX);
      expect(rect.maxX).toBeLessThanOrEqual(bounds.maxX);
      expect(rect.minY).toBeGreaterThanOrEqual(bounds.minY);
      expect(rect.maxY).toBeLessThanOrEqual(bounds.maxY);
      for (const z of allZones) {
        const overlaps =
          rect.minX < z.maxX && rect.maxX > z.minX && rect.minY < z.maxY && rect.maxY > z.minY;
        expect(overlaps, `Arazi (${rect.id}) ${z.slot} bölgesine giriyor!`).toBe(false);
      }
    }
  });

  it('tüm renklerdeki 21 Lancer (Mızraklı) karesi 320x320 kaynak boyutunda, atlas içinde çakışmasız ve faction_sword artığı temizlenmiştir', () => {
    const lancerPrefixes = [
      { prefix: 'lancer_idle', count: 12, maxW: 85, maxH: 165 },
      { prefix: 'lancer_run', count: 6, maxW: 85, maxH: 160 },
      { prefix: 'lancer_attack', count: 3, maxW: 180, maxH: 95 },
    ] as const;

    for (const color of KINGDOM_WAR_FACTION_COLORS) {
      const { json } = readAtlas(`faction-${color}`);
      expect(json.frames['faction_sword']).toBeUndefined();

      const allFrames = Object.entries(json.frames);
      // Tüm atlas kareleri birbirleriyle sıfır çakışma göstermeli
      for (let i = 0; i < allFrames.length; i += 1) {
        const [nameA, entryA] = allFrames[i]!;
        const a = entryA.frame;
        for (let j = i + 1; j < allFrames.length; j += 1) {
          const [nameB, entryB] = allFrames[j]!;
          const b = entryB.frame;
          const overlaps = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlaps, `${color}: ${nameA} ile ${nameB} atlas içinde çakışıyor!`).toBe(false);
        }
      }

      for (const spec of lancerPrefixes) {
        for (let idx = 0; idx < spec.count; idx += 1) {
          const key = `${spec.prefix}_${idx}`;
          const entry = json.frames[key];
          expect(entry, `${color}/${key} eksik`).toBeDefined();
          expect(entry!.sourceSize).toEqual({ w: 320, h: 320 });
          expect(entry!.frame.w).toBeGreaterThan(30);
          expect(entry!.frame.w).toBeLessThanOrEqual(spec.maxW);
          expect(entry!.frame.h).toBeGreaterThan(40);
          expect(entry!.frame.h).toBeLessThanOrEqual(spec.maxH);
        }
      }
    }
  });
});
