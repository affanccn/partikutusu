import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PIRATE_ISLANDS_ATLAS_FRAMES,
  PIRATE_ISLANDS_ATLAS_HASH,
  getPirateIslandsAtlasUrls,
} from '../components/games/pirateIslands/atlasSpec';
import { isPirateIslandsCatalogEnabled } from '../lib/gameCatalog';

interface AtlasManifestJson {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
  meta: { image: string; size: { w: number; h: number } };
}

const ATLAS_DIR = path.resolve(process.cwd(), 'public/images/games/pirate-islands/atlas');

describe('Korsan Adaları — Atlas ve Asset Paketi Doğrulaması', () => {
  it('atlas PNG ve JSON dosyaları geçerlidir ve tüm beklenen kareleri içerir', () => {
    const jsonPath = path.join(ATLAS_DIR, 'pirate-islands-atlas.json');
    const pngPath = path.join(ATLAS_DIR, 'pirate-islands-atlas.png');
    expect(fs.existsSync(jsonPath)).toBe(true);
    expect(fs.existsSync(pngPath)).toBe(true);

    const jsonRaw = fs.readFileSync(jsonPath, 'utf8');
    const json = JSON.parse(jsonRaw) as AtlasManifestJson;
    const pngBuf = fs.readFileSync(pngPath);
    const pngWidth = pngBuf.readUInt32BE(16);
    const pngHeight = pngBuf.readUInt32BE(20);

    expect(json.meta.size).toEqual({ w: pngWidth, h: pngHeight });
    const actualHash = crypto
      .createHash('sha256')
      .update(pngBuf)
      .update(jsonRaw)
      .digest('hex')
      .slice(0, 12);
    expect(PIRATE_ISLANDS_ATLAS_HASH).toBe(actualHash);

    const urls = getPirateIslandsAtlasUrls();
    expect(urls.png).toContain(`?v=${PIRATE_ISLANDS_ATLAS_HASH}`);
    expect(urls.json).toContain(`?v=${PIRATE_ISLANDS_ATLAS_HASH}`);

    for (const frame of PIRATE_ISLANDS_ATLAS_FRAMES) {
      const entry = json.frames[frame];
      expect(entry, `Eksik atlas karesi: ${frame}`).toBeDefined();
      expect(entry!.frame.w).toBe(64);
      expect(entry!.frame.h).toBe(64);
    }
  });

  it('isPirateIslandsCatalogEnabled varsayılan olarak açıktır ve false verildiğinde gizlenir', () => {
    const prevFlag = process.env.NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS;
    try {
      delete process.env.NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS;
      expect(isPirateIslandsCatalogEnabled()).toBe(true);
      process.env.NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS = 'false';
      expect(isPirateIslandsCatalogEnabled()).toBe(false);
    } finally {
      if (prevFlag === undefined) delete process.env.NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS;
      else process.env.NEXT_PUBLIC_ENABLE_PIRATE_ISLANDS = prevFlag;
    }
  });
});
