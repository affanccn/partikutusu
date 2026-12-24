import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const REPO_ROOT = process.cwd();
const ASSETS_ROOT = path.join(
  REPO_ROOT,
  'apps',
  'web',
  'public',
  'images',
  'games',
  'kingdom-war',
  'assets',
  'Tiny Swords (Free Pack)',
);
const OUT_DIR = path.join(
  REPO_ROOT,
  'apps',
  'web',
  'public',
  'images',
  'games',
  'kingdom-war',
  'atlas',
);

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// CRC32 table for PNG chunk checksums
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngRgba(filePath) {
  const raw = fs.readFileSync(filePath);
  if (!raw.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error(`Invalid PNG signature: ${filePath}`);
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString('ascii');
    const data = raw.subarray(offset + 8, offset + 8 + len);
    offset += 12 + len;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || colorType !== 6) {
        throw new Error(`Unsupported PNG format (bd=${bitDepth}, ct=${colorType}) in ${filePath}`);
      }
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = 4;
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const val = inflated[inPos++];
      const a = x >= bpp ? out[rowStart + x - bpp] : 0;
      const b = y > 0 ? out[rowStart - stride + x] : 0;
      const c = y > 0 && x >= bpp ? out[rowStart - stride + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;
      out[rowStart + x] = recon;
    }
  }

  return { width, height, data: out };
}

function makeChunk(typeStr, data) {
  const type = Buffer.from(typeStr, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([type, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, type, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const rawScanlines = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    const outRow = y * (stride + 1);
    rawScanlines[outRow] = 1; // Sub filter compresses pixel art tightly
    const srcRow = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const left = x >= 4 ? rgba[srcRow + x - 4] : 0;
      rawScanlines[outRow + 1 + x] = (rgba[srcRow + x] - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(rawScanlines, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function cropRegion(img, rx, ry, rw, rh, trimAlpha = true) {
  let minX = rw;
  let minY = rh;
  let maxX = -1;
  let maxY = -1;

  if (trimAlpha) {
    for (let y = 0; y < rh; y += 1) {
      for (let x = 0; x < rw; x += 1) {
        const idx = ((ry + y) * img.width + (rx + x)) * 4;
        if (img.data[idx + 3] > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (!trimAlpha || maxX < minX || maxY < minY) {
    minX = 0;
    minY = 0;
    maxX = trimAlpha ? 0 : rw - 1;
    maxY = trimAlpha ? 0 : rh - 1;
  }

  const tw = maxX - minX + 1;
  const th = maxY - minY + 1;
  const pixels = Buffer.alloc(tw * th * 4);
  for (let y = 0; y < th; y += 1) {
    const srcStart = ((ry + minY + y) * img.width + (rx + minX)) * 4;
    img.data.copy(pixels, y * tw * 4, srcStart, srcStart + tw * 4);
  }

  return {
    pixels,
    w: tw,
    h: th,
    trimX: minX,
    trimY: minY,
    sourceW: rw,
    sourceH: rh,
    trimmed: trimAlpha && (tw !== rw || th !== rh),
  };
}

function addStripFrames(items, keyPrefix, relPath, frameW, frameH, trimAlpha = true) {
  const fullPath = path.join(ASSETS_ROOT, relPath);
  const img = decodePngRgba(fullPath);
  const cols = Math.floor(img.width / frameW);
  const rows = Math.floor(img.height / frameH);
  let idx = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const name = cols === 1 && rows === 1 ? keyPrefix : `${keyPrefix}_${idx}`;
      items.push({
        name,
        ...cropRegion(img, c * frameW, r * frameH, frameW, frameH, trimAlpha),
      });
      idx += 1;
    }
  }
}

function addTilemapFrames(items, relPath, tileSize = 64) {
  const fullPath = path.join(ASSETS_ROOT, relPath);
  const img = decodePngRgba(fullPath);
  const cols = Math.floor(img.width / tileSize);
  const rows = Math.floor(img.height / tileSize);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      // Skip completely empty transparent tiles
      let hasOpaque = false;
      for (let y = 0; y < tileSize && !hasOpaque; y += 1) {
        for (let x = 0; x < tileSize; x += 1) {
          const idx = ((r * tileSize + y) * img.width + (c * tileSize + x)) * 4;
          if (img.data[idx + 3] > 0) {
            hasOpaque = true;
            break;
          }
        }
      }
      if (!hasOpaque) continue;
      items.push({
        name: `tile_c${c}_r${r}`,
        ...cropRegion(img, c * tileSize, r * tileSize, tileSize, tileSize, false),
      });
    }
  }
}

function addTilemapRegionFrames(
  items,
  prefix,
  relPath,
  colStart,
  colEnd,
  rowStart,
  rowEnd,
  tileSize = 64,
) {
  const fullPath = path.join(ASSETS_ROOT, relPath);
  const img = decodePngRgba(fullPath);
  for (let r = rowStart; r <= rowEnd; r += 1) {
    for (let c = colStart; c <= colEnd; c += 1) {
      items.push({
        name: `${prefix}_c${c - colStart}_r${r - rowStart}`,
        ...cropRegion(img, c * tileSize, r * tileSize, tileSize, tileSize, false),
      });
    }
  }
}

function nextPow2(v) {
  let p = 64;
  while (p < v) p *= 2;
  return p;
}

function packAtlas(atlasName, items, maxWidth = 2048) {
  const pad = 2;
  const sorted = [...items].sort((a, b) => b.h - a.h || b.w - a.w);

  // Pick narrowest power-of-2 width <= maxWidth that keeps height <= 2048
  let chosenW = maxWidth;
  for (const candidateW of [512, 1024, 2048]) {
    if (candidateW > maxWidth) continue;
    let cx = pad;
    let cy = pad;
    let rowH = 0;
    let ok = true;
    for (const item of sorted) {
      if (item.w + pad * 2 > candidateW) {
        ok = false;
        break;
      }
      if (cx + item.w + pad > candidateW) {
        cx = pad;
        cy += rowH + pad;
        rowH = 0;
      }
      cx += item.w + pad;
      if (item.h > rowH) rowH = item.h;
    }
    const totalH = cy + rowH + pad;
    if (ok && totalH <= 2048) {
      chosenW = candidateW;
      break;
    }
  }

  let curX = pad;
  let curY = pad;
  let rowHeight = 0;
  const placements = [];

  for (const item of sorted) {
    if (curX + item.w + pad > chosenW) {
      curX = pad;
      curY += rowHeight + pad;
      rowHeight = 0;
    }
    placements.push({ item, x: curX, y: curY });
    curX += item.w + pad;
    if (item.h > rowHeight) rowHeight = item.h;
  }

  const finalH = nextPow2(curY + rowHeight + pad);
  if (finalH > 2048 || chosenW > 2048) {
    throw new Error(`Atlas ${atlasName} exceeded 2048x2048 (${chosenW}x${finalH})`);
  }

  const atlasPixels = Buffer.alloc(chosenW * finalH * 4);
  const framesJson = {};

  for (const { item, x, y } of placements) {
    for (let row = 0; row < item.h; row += 1) {
      const dstOffset = ((y + row) * chosenW + x) * 4;
      const srcOffset = row * item.w * 4;
      item.pixels.copy(atlasPixels, dstOffset, srcOffset, srcOffset + item.w * 4);
    }

    // Extrude 1px edge for untrimmed tiles to avoid seam bleeding under linear/zoom
    if (!item.trimmed && item.w >= 2 && item.h >= 2) {
      // Top & bottom 1px edge copy
      for (let col = 0; col < item.w; col += 1) {
        const topSrc = (y * chosenW + (x + col)) * 4;
        const topDst = ((y - 1) * chosenW + (x + col)) * 4;
        atlasPixels.copy(atlasPixels, topDst, topSrc, topSrc + 4);

        const botSrc = ((y + item.h - 1) * chosenW + (x + col)) * 4;
        const botDst = ((y + item.h) * chosenW + (x + col)) * 4;
        atlasPixels.copy(atlasPixels, botDst, botSrc, botSrc + 4);
      }
      // Left & right 1px edge copy
      for (let row = -1; row <= item.h; row += 1) {
        const rY = y + row;
        const leftSrc = (rY * chosenW + x) * 4;
        const leftDst = (rY * chosenW + (x - 1)) * 4;
        atlasPixels.copy(atlasPixels, leftDst, leftSrc, leftSrc + 4);

        const rightSrc = (rY * chosenW + (x + item.w - 1)) * 4;
        const rightDst = (rY * chosenW + (x + item.w)) * 4;
        atlasPixels.copy(atlasPixels, rightDst, rightSrc, rightSrc + 4);
      }
    }

    framesJson[item.name] = {
      frame: { x, y, w: item.w, h: item.h },
      rotated: false,
      trimmed: item.trimmed,
      spriteSourceSize: { x: item.trimX, y: item.trimY, w: item.w, h: item.h },
      sourceSize: { w: item.sourceW, h: item.sourceH },
    };
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const pngPath = path.join(OUT_DIR, `${atlasName}.png`);
  const jsonPath = path.join(OUT_DIR, `${atlasName}.json`);
  const pngBuf = encodePngRgba(chosenW, finalH, atlasPixels);
  fs.writeFileSync(pngPath, pngBuf);

  const manifest = {
    frames: framesJson,
    meta: {
      app: 'parti-kingdom-war-packer',
      version: '1.0',
      image: `${atlasName}.png`,
      format: 'RGBA8888',
      size: { w: chosenW, h: finalH },
      scale: '1',
    },
  };
  const jsonText = JSON.stringify(manifest);
  fs.writeFileSync(jsonPath, jsonText);
  const hash = crypto
    .createHash('sha256')
    .update(pngBuf)
    .update(jsonText)
    .digest('hex')
    .slice(0, 12);
  console.log(
    `[atlas] ${atlasName}: ${placements.length} frames -> ${chosenW}x${finalH} (${(pngBuf.length / 1024).toFixed(1)} KB, v=${hash})`,
  );
  return hash;
}

// 1. World Atlas (terrain, water, trees, gold stones, sheep, shadows, clouds, FX, icons, arena battlefield props)
const worldItems = [];
addTilemapFrames(worldItems, 'Terrain/Tileset/Tilemap_color1.png', 64);
// Savaş arenası merkez toprak/bozkır meydanı (Tilemap_color4 düz 9-slice)
addTilemapRegionFrames(worldItems, 'dirt', 'Terrain/Tileset/Tilemap_color4.png', 0, 2, 0, 2, 64);
// Savaş arenası yavaşlatan sık orman zemini (Tilemap_color3 koyu orman 9-slice)
addTilemapRegionFrames(
  worldItems,
  'forest_floor',
  'Terrain/Tileset/Tilemap_color3.png',
  0,
  2,
  0,
  2,
  64,
);
// Savaş arenası taş engebe / yükseltilmiş kayalık plato (Tilemap_color5 cols 5..7, rows 0..3)
addTilemapRegionFrames(worldItems, 'cliff', 'Terrain/Tileset/Tilemap_color5.png', 5, 7, 0, 3, 64);
// Savaş arenası yüksek çayır / sonbahar yamacı (Tilemap_color2 cols 0..2, rows 0..2)
addTilemapRegionFrames(
  worldItems,
  'highland',
  'Terrain/Tileset/Tilemap_color2.png',
  0,
  2,
  0,
  2,
  64,
);
addStripFrames(worldItems, 'water_bg', 'Terrain/Tileset/Water Background color.png', 64, 64, false);
addStripFrames(worldItems, 'shadow', 'Terrain/Tileset/Shadow.png', 192, 192, true);
addStripFrames(worldItems, 'water_foam', 'Terrain/Tileset/Water Foam.png', 192, 192, true);
addStripFrames(
  worldItems,
  'water_rock',
  'Terrain/Decorations/Rocks in the Water/Water Rocks_01.png',
  64,
  64,
  true,
);
addStripFrames(
  worldItems,
  'water_rock2',
  'Terrain/Decorations/Rocks in the Water/Water Rocks_02.png',
  64,
  64,
  true,
);
addStripFrames(
  worldItems,
  'water_rock3',
  'Terrain/Decorations/Rocks in the Water/Water Rocks_03.png',
  64,
  64,
  true,
);
addStripFrames(
  worldItems,
  'rubber_duck',
  'Terrain/Decorations/Rubber Duck/Rubber duck.png',
  32,
  32,
  true,
);
addStripFrames(worldItems, 'tree1', 'Terrain/Resources/Wood/Trees/Tree1.png', 192, 256, true);
addStripFrames(worldItems, 'tree2', 'Terrain/Resources/Wood/Trees/Tree2.png', 192, 256, true);
addStripFrames(worldItems, 'tree3', 'Terrain/Resources/Wood/Trees/Tree3.png', 192, 192, true);
addStripFrames(worldItems, 'tree4', 'Terrain/Resources/Wood/Trees/Tree4.png', 192, 192, true);
addStripFrames(worldItems, 'stump_1', 'Terrain/Resources/Wood/Trees/Stump 1.png', 192, 256, true);
addStripFrames(worldItems, 'stump_2', 'Terrain/Resources/Wood/Trees/Stump 2.png', 192, 256, true);
addStripFrames(worldItems, 'stump_3', 'Terrain/Resources/Wood/Trees/Stump 3.png', 192, 256, true);
addStripFrames(worldItems, 'stump_4', 'Terrain/Resources/Wood/Trees/Stump 4.png', 192, 256, true);
addStripFrames(worldItems, 'bush1', 'Terrain/Decorations/Bushes/Bushe1.png', 128, 128, true);
addStripFrames(worldItems, 'bush2', 'Terrain/Decorations/Bushes/Bushe2.png', 128, 128, true);
addStripFrames(worldItems, 'bush3', 'Terrain/Decorations/Bushes/Bushe3.png', 128, 128, true);
addStripFrames(worldItems, 'bush4', 'Terrain/Decorations/Bushes/Bushe4.png', 128, 128, true);
addStripFrames(worldItems, 'rock_1', 'Terrain/Decorations/Rocks/Rock1.png', 64, 64, true);
addStripFrames(worldItems, 'rock_2', 'Terrain/Decorations/Rocks/Rock2.png', 64, 64, true);
addStripFrames(worldItems, 'rock_3', 'Terrain/Decorations/Rocks/Rock3.png', 64, 64, true);
addStripFrames(worldItems, 'rock_4', 'Terrain/Decorations/Rocks/Rock4.png', 64, 64, true);
addStripFrames(worldItems, 'cloud_1', 'Terrain/Decorations/Clouds/Clouds_01.png', 576, 256, true);
addStripFrames(worldItems, 'cloud_2', 'Terrain/Decorations/Clouds/Clouds_02.png', 576, 256, true);
addStripFrames(worldItems, 'cloud_3', 'Terrain/Decorations/Clouds/Clouds_03.png', 576, 256, true);
addStripFrames(worldItems, 'cloud_4', 'Terrain/Decorations/Clouds/Clouds_04.png', 576, 256, true);
addStripFrames(worldItems, 'fire', 'Particle FX/Fire_01.png', 64, 64, true);
addStripFrames(worldItems, 'fire2', 'Particle FX/Fire_02.png', 64, 64, true);
// Yıkık/eski savaş alanı kalıntı yapıları (Black Buildings)
addStripFrames(worldItems, 'ruin_castle', 'Buildings/Black Buildings/Castle.png', 320, 256, true);
addStripFrames(
  worldItems,
  'ruin_barracks',
  'Buildings/Black Buildings/Barracks.png',
  192,
  256,
  true,
);
addStripFrames(worldItems, 'ruin_archery', 'Buildings/Black Buildings/Archery.png', 192, 256, true);
addStripFrames(
  worldItems,
  'ruin_monastery',
  'Buildings/Black Buildings/Monastery.png',
  192,
  320,
  true,
);
addStripFrames(worldItems, 'ruin_tower', 'Buildings/Black Buildings/Tower.png', 128, 256, true);
addStripFrames(worldItems, 'ruin_house_1', 'Buildings/Black Buildings/House1.png', 128, 192, true);
addStripFrames(worldItems, 'ruin_house_2', 'Buildings/Black Buildings/House2.png', 128, 192, true);
addStripFrames(worldItems, 'ruin_house_3', 'Buildings/Black Buildings/House3.png', 128, 192, true);
// Ortak arenadaki tüm takımların renkli kamp yapıları ve bayrakları
for (const tc of [
  { id: 'blue', folder: 'Blue' },
  { id: 'red', folder: 'Red' },
  { id: 'yellow', folder: 'Yellow' },
  { id: 'purple', folder: 'Purple' },
]) {
  addStripFrames(
    worldItems,
    `camp_${tc.id}`,
    `Buildings/${tc.folder} Buildings/House1.png`,
    128,
    192,
    true,
  );
  const ribbonImg = decodePngRgba(
    path.join(
      ASSETS_ROOT,
      `UI Elements/UI Banners from the store page/Ribbons/Ribbon_${tc.folder}.png`,
    ),
  );
  worldItems.push({
    name: `flag_${tc.id}`,
    ...cropRegion(ribbonImg, 0, 384, 192, 192, true),
  });
}
addStripFrames(
  worldItems,
  'gold_stone_1',
  'Terrain/Resources/Gold/Gold Stones/Gold Stone 1.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'gold_stone_2',
  'Terrain/Resources/Gold/Gold Stones/Gold Stone 2.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'gold_stone_3',
  'Terrain/Resources/Gold/Gold Stones/Gold Stone 3.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'gold_hl',
  'Terrain/Resources/Gold/Gold Stones/Gold Stone 1_Highlight.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'sheep_idle',
  'Terrain/Resources/Meat/Sheep/Sheep_Idle.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'sheep_grass',
  'Terrain/Resources/Meat/Sheep/Sheep_Grass.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'sheep_move',
  'Terrain/Resources/Meat/Sheep/Sheep_Move.png',
  128,
  128,
  true,
);
addStripFrames(worldItems, 'dust', 'Particle FX/Dust_01.png', 64, 64, true);
addStripFrames(
  worldItems,
  'icon_wood',
  'Terrain/Resources/Wood/Wood Resource/Wood Resource.png',
  64,
  64,
  true,
);
addStripFrames(
  worldItems,
  'icon_gold',
  'Terrain/Resources/Gold/Gold Resource/Gold_Resource.png',
  128,
  128,
  true,
);
addStripFrames(
  worldItems,
  'icon_meat',
  'Terrain/Resources/Meat/Meat Resource/Meat Resource.png',
  64,
  64,
  true,
);
addStripFrames(worldItems, 'arrow', 'Units/Blue Units/Archer/Arrow.png', 64, 64, true);
addStripFrames(worldItems, 'tool_axe', 'Terrain/Resources/Tools/Tool_02.png', 64, 64, true);
addStripFrames(worldItems, 'tool_dagger', 'Terrain/Resources/Tools/Tool_03.png', 64, 64, true);
const atlasHashes = {};
atlasHashes.world = packAtlas('world-atlas', worldItems);

// 2. Per-faction atlases (Blue, Red, Yellow, Purple)
const FACTIONS = [
  { id: 'blue', folder: 'Blue' },
  { id: 'red', folder: 'Red' },
  { id: 'yellow', folder: 'Yellow' },
  { id: 'purple', folder: 'Purple' },
];

for (const faction of FACTIONS) {
  const fItems = [];
  addStripFrames(
    fItems,
    'castle',
    `Buildings/${faction.folder} Buildings/Castle.png`,
    320,
    256,
    true,
  );
  addStripFrames(
    fItems,
    'barracks',
    `Buildings/${faction.folder} Buildings/Barracks.png`,
    192,
    256,
    true,
  );
  addStripFrames(
    fItems,
    'archery',
    `Buildings/${faction.folder} Buildings/Archery.png`,
    192,
    256,
    true,
  );
  // Ekonomi ve keşif binaları: Çiftlik (House1), Depo (House2), Demirci (House3), Gözcü Kulesi (Tower), Manastır (Monastery)
  addStripFrames(
    fItems,
    'house_farm',
    `Buildings/${faction.folder} Buildings/House1.png`,
    128,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'house_warehouse',
    `Buildings/${faction.folder} Buildings/House2.png`,
    128,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'house_blacksmith',
    `Buildings/${faction.folder} Buildings/House3.png`,
    128,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'watchtower',
    `Buildings/${faction.folder} Buildings/Tower.png`,
    128,
    256,
    true,
  );
  addStripFrames(
    fItems,
    'monastery',
    `Buildings/${faction.folder} Buildings/Monastery.png`,
    192,
    320,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_idle',
    `Units/${faction.folder} Units/Pawn/Pawn_Idle.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run',
    `Units/${faction.folder} Units/Pawn/Pawn_Run.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run_axe',
    `Units/${faction.folder} Units/Pawn/Pawn_Run Axe.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run_pickaxe',
    `Units/${faction.folder} Units/Pawn/Pawn_Run Pickaxe.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run_knife',
    `Units/${faction.folder} Units/Pawn/Pawn_Run Knife.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run_wood',
    `Units/${faction.folder} Units/Pawn/Pawn_Run Wood.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run_gold',
    `Units/${faction.folder} Units/Pawn/Pawn_Run Gold.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_run_meat',
    `Units/${faction.folder} Units/Pawn/Pawn_Run Meat.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_chop',
    `Units/${faction.folder} Units/Pawn/Pawn_Interact Axe.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_mine',
    `Units/${faction.folder} Units/Pawn/Pawn_Interact Pickaxe.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'pawn_harvest',
    `Units/${faction.folder} Units/Pawn/Pawn_Interact Knife.png`,
    192,
    192,
    true,
  );
  // Asker birimleri: Piyade (Warrior), Okçu (Archer), Mızraklı (Lancer)
  addStripFrames(
    fItems,
    'warrior_idle',
    `Units/${faction.folder} Units/Warrior/Warrior_Idle.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'warrior_run',
    `Units/${faction.folder} Units/Warrior/Warrior_Run.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'archer_idle',
    `Units/${faction.folder} Units/Archer/Archer_Idle.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'archer_run',
    `Units/${faction.folder} Units/Archer/Archer_Run.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'lancer_idle',
    `Units/${faction.folder} Units/Lancer/Lancer_Idle.png`,
    320,
    320,
    true,
  );
  addStripFrames(
    fItems,
    'lancer_run',
    `Units/${faction.folder} Units/Lancer/Lancer_Run.png`,
    320,
    320,
    true,
  );
  // Talim alanı saldırı/atış animasyonları
  addStripFrames(
    fItems,
    'warrior_attack',
    `Units/${faction.folder} Units/Warrior/Warrior_Attack1.png`,
    192,
    192,
    true,
  );
  // Kalkanlı (Warrior_Guard + Attack2) ve Elit Piyade saldırı animasyonları
  addStripFrames(
    fItems,
    'warrior_guard',
    `Units/${faction.folder} Units/Warrior/Warrior_Guard.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'warrior_attack2',
    `Units/${faction.folder} Units/Warrior/Warrior_Attack2.png`,
    192,
    192,
    true,
  );
  // Keşiş (Monk) animasyonları ve iyileştirme efekti
  addStripFrames(
    fItems,
    'monk_idle',
    `Units/${faction.folder} Units/Monk/Idle.png`,
    192,
    192,
    true,
  );
  addStripFrames(fItems, 'monk_run', `Units/${faction.folder} Units/Monk/Run.png`, 192, 192, true);
  addStripFrames(
    fItems,
    'monk_heal',
    `Units/${faction.folder} Units/Monk/Heal.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'monk_heal_fx',
    `Units/${faction.folder} Units/Monk/Heal_Effect.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'archer_shoot',
    `Units/${faction.folder} Units/Archer/Archer_Shoot.png`,
    192,
    192,
    true,
  );
  addStripFrames(
    fItems,
    'lancer_attack',
    `Units/${faction.folder} Units/Lancer/Lancer_Right_Attack.png`,
    320,
    320,
    true,
  );
  // Takım renginde dikey flama (Ribbon_{Color}.png sol-alt parça)
  const ribbonImg = decodePngRgba(
    path.join(
      ASSETS_ROOT,
      `UI Elements/UI Banners from the store page/Ribbons/Ribbon_${faction.folder}.png`,
    ),
  );
  fItems.push({
    name: 'faction_flag',
    ...cropRegion(ribbonImg, 0, 384, 192, 192, true),
  });
  atlasHashes[faction.id] = packAtlas(`faction-${faction.id}`, fItems);
}

const hashesOutPath = path.join(
  REPO_ROOT,
  'apps',
  'web',
  'src',
  'components',
  'games',
  'kingdomWar',
  'atlasHashes.ts',
);
const hashesSource = `// Otomatik üretildi: scripts/packKingdomWarAtlas.mjs
// Cache-Control: immutable nedeniyle atlas değiştiğinde URL sürümü otomatik yenilenir.
export const KINGDOM_WAR_ATLAS_HASHES = {
  world: '${atlasHashes.world}',
  blue: '${atlasHashes.blue}',
  red: '${atlasHashes.red}',
  yellow: '${atlasHashes.yellow}',
  purple: '${atlasHashes.purple}',
} as const;
`;
fs.writeFileSync(hashesOutPath, hashesSource);
console.log(`[atlas] atlasHashes.ts güncellendi`);

// 3. Nasıl Oynanır kartı için gerçek Tiny Swords sahne önizlemesi (480x208)
function blitRgba(dst, dstW, dstH, src, sx, sy, sw, sh, dx, dy, scale = 1, alphaMul = 1) {
  const outW = Math.round(sw * scale);
  const outH = Math.round(sh * scale);
  for (let y = 0; y < outH; y += 1) {
    const ty = dy + y;
    if (ty < 0 || ty >= dstH) continue;
    const srcY = sy + Math.min(sh - 1, Math.floor(y / scale));
    for (let x = 0; x < outW; x += 1) {
      const tx = dx + x;
      if (tx < 0 || tx >= dstW) continue;
      const srcX = sx + Math.min(sw - 1, Math.floor(x / scale));
      const sIdx = (srcY * src.width + srcX) * 4;
      const sa = (src.data[sIdx + 3] / 255) * alphaMul;
      if (sa <= 0.001) continue;
      const dIdx = (ty * dstW + tx) * 4;
      const da = dst[dIdx + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;
      dst[dIdx] = Math.round((src.data[sIdx] * sa + dst[dIdx] * da * (1 - sa)) / outA);
      dst[dIdx + 1] = Math.round((src.data[sIdx + 1] * sa + dst[dIdx + 1] * da * (1 - sa)) / outA);
      dst[dIdx + 2] = Math.round((src.data[sIdx + 2] * sa + dst[dIdx + 2] * da * (1 - sa)) / outA);
      dst[dIdx + 3] = Math.round(outA * 255);
    }
  }
}

function generateGuideScene() {
  const W = 480;
  const H = 208;
  const buf = Buffer.alloc(W * H * 4);
  const load = (rel) => decodePngRgba(path.join(ASSETS_ROOT, rel));

  const water = load('Terrain/Tileset/Water Background color.png');
  const tilemap = load('Terrain/Tileset/Tilemap_color1.png');
  const foam = load('Terrain/Tileset/Water Foam.png');
  const shadow = load('Terrain/Tileset/Shadow.png');
  const castle = load('Buildings/Blue Buildings/Castle.png');
  const barracks = load('Buildings/Blue Buildings/Barracks.png');
  const tree1 = load('Terrain/Resources/Wood/Trees/Tree1.png');
  const goldStone = load('Terrain/Resources/Gold/Gold Stones/Gold Stone 1.png');
  const sheep = load('Terrain/Resources/Meat/Sheep/Sheep_Idle.png');
  const pawn = load('Units/Blue Units/Pawn/Pawn_Interact Axe.png');
  const warrior = load('Units/Blue Units/Warrior/Warrior_Idle.png');
  const archer = load('Units/Blue Units/Archer/Archer_Idle.png');
  const lancer = load('Units/Blue Units/Lancer/Lancer_Idle.png');

  // Deniz tabanı
  for (let y = 0; y < H; y += 64) {
    for (let x = 0; x < W; x += 64) {
      blitRgba(buf, W, H, water, 0, 0, 64, 64, x, y, 1);
    }
  }

  // Kıyı köpüğü (ada kenarına bitişik yumuşak dalga halkası)
  for (let c = 0; c < 13; c += 1) {
    blitRgba(buf, W, H, foam, 192 * ((c * 3) % 16), 0, 192, 192, 32 + c * 32 - 34, -22, 0.52, 0.72);
    blitRgba(
      buf,
      W,
      H,
      foam,
      192 * ((c * 3 + 6) % 16),
      0,
      192,
      192,
      32 + c * 32 - 34,
      130,
      0.52,
      0.72,
    );
  }

  // Ada çim karoları (32px ölçekte 13x5 karo)
  const tileScale = 0.5;
  const startX = 32;
  const startY = 24;
  const cols = 13;
  const rows = 5;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const tc = c === 0 ? 0 : c === cols - 1 ? 2 : 1;
      const tr = r === 0 ? 0 : r === rows - 1 ? 2 : 1;
      blitRgba(
        buf,
        W,
        H,
        tilemap,
        tc * 64,
        tr * 64,
        64,
        64,
        startX + c * 32,
        startY + r * 32,
        tileScale,
      );
    }
  }

  // Gölgeler
  blitRgba(buf, W, H, shadow, 0, 0, 192, 192, 134, 56, 0.72, 0.32);
  blitRgba(buf, W, H, shadow, 0, 0, 192, 192, 294, 62, 0.52, 0.32);

  // Ağaçlar (sol orman) & altın kayası (sağ üst)
  blitRgba(buf, W, H, tree1, 0, 0, 192, 256, 16, -4, 0.56);
  blitRgba(buf, W, H, tree1, 192 * 2, 0, 192, 256, 62, 22, 0.54);
  blitRgba(buf, W, H, goldStone, 0, 0, 128, 128, 386, 26, 0.65);
  blitRgba(buf, W, H, goldStone, 0, 0, 128, 128, 404, 58, 0.6);

  // Binalar: Kale (Yönetim Binası) + Kışla
  blitRgba(buf, W, H, castle, 0, 0, 320, 256, 114, 16, 0.52);
  blitRgba(buf, W, H, barracks, 0, 0, 192, 256, 286, 28, 0.5);

  // Köylü (odun kesen) + koyunlar + askerler (Piyade, Okçu, Mızraklı)
  blitRgba(buf, W, H, pawn, 192 * 2, 0, 192, 192, 72, 86, 0.52);
  blitRgba(buf, W, H, sheep, 0, 0, 128, 128, 152, 120, 0.58);
  blitRgba(buf, W, H, sheep, 128 * 2, 0, 128, 128, 194, 126, 0.58);
  blitRgba(buf, W, H, warrior, 0, 0, 192, 192, 276, 102, 0.54);
  blitRgba(buf, W, H, lancer, 0, 0, 320, 320, 306, 70, 0.44);
  blitRgba(buf, W, H, archer, 0, 0, 192, 192, 356, 104, 0.54);

  const outPath = path.join(
    REPO_ROOT,
    'apps',
    'web',
    'public',
    'images',
    'games',
    'kingdom-war',
    'guide-scene.png',
  );
  const png = encodePngRgba(W, H, buf);
  fs.writeFileSync(outPath, png);
  console.log(`[guide] guide-scene.png: ${W}x${H} (${(png.length / 1024).toFixed(1)} KB)`);
}

generateGuideScene();
