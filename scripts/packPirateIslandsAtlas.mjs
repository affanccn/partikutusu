import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const REPO_ROOT = process.cwd();
const PIRATE_ASSETS_ROOT = path.join(
  REPO_ROOT,
  'asset-packs',
  'Pirate_Adventure_Assets_Full',
  'assets',
);
const VILLAGE_ASSETS_ROOT = path.join(
  REPO_ROOT,
  'asset-packs',
  'Medieval_Village_Assets_Full',
  'assets',
);
const OUT_DIR = path.join(
  REPO_ROOT,
  'apps',
  'web',
  'public',
  'images',
  'games',
  'pirate-islands',
  'atlas',
);
const SPEC_HASH_PATH = path.join(
  REPO_ROOT,
  'apps',
  'web',
  'src',
  'components',
  'games',
  'pirateIslands',
  'atlasHash.ts',
);

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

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
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const rawScanlines = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    const outRow = y * (stride + 1);
    rawScanlines[outRow] = 1;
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

const SPRITE_LIST = [
  // Pirate Adventure
  { name: 'hull_fast', root: PIRATE_ASSETS_ROOT, file: '002.png' },
  { name: 'hull_balanced', root: PIRATE_ASSETS_ROOT, file: '005.png' },
  { name: 'hull_heavy', root: PIRATE_ASSETS_ROOT, file: '001.png' },
  { name: 'shipwreck', root: PIRATE_ASSETS_ROOT, file: '009.png' },
  { name: 'mod_cannon', root: PIRATE_ASSETS_ROOT, file: '088.png' },
  { name: 'mod_mortar', root: PIRATE_ASSETS_ROOT, file: '094.png' },
  { name: 'mod_sail', root: PIRATE_ASSETS_ROOT, file: '021.png' },
  { name: 'mod_crew', root: PIRATE_ASSETS_ROOT, file: '142.png' },
  { name: 'proj_cannonball', root: PIRATE_ASSETS_ROOT, file: '091.png' },
  { name: 'proj_mortar', root: PIRATE_ASSETS_ROOT, file: '098.png' },
  { name: 'icon_spyglass', root: PIRATE_ASSETS_ROOT, file: '104.png' },
  { name: 'icon_compass', root: PIRATE_ASSETS_ROOT, file: '103.png' },
  { name: 'flag_pirate', root: PIRATE_ASSETS_ROOT, file: '038.png' },
  { name: 'captain', root: PIRATE_ASSETS_ROOT, file: '134.png' },
  { name: 'treasure_chest', root: PIRATE_ASSETS_ROOT, file: '048.png' },
  { name: 'res_gold', root: PIRATE_ASSETS_ROOT, file: '050.png' },
  { name: 'res_wood', root: PIRATE_ASSETS_ROOT, file: '262.png' },
  { name: 'bld_tavern', root: PIRATE_ASSETS_ROOT, file: '209.png' },
  { name: 'bld_shipyard', root: PIRATE_ASSETS_ROOT, file: '215.png' },
  { name: 'bld_lighthouse', root: PIRATE_ASSETS_ROOT, file: '205.png' },
  { name: 'bld_fort', root: PIRATE_ASSETS_ROOT, file: '208.png' },
  { name: 'island_dock', root: PIRATE_ASSETS_ROOT, file: '204.png' },
  { name: 'sea_island', root: PIRATE_ASSETS_ROOT, file: '195.png' },
  { name: 'sea_rock', root: PIRATE_ASSETS_ROOT, file: '192.png' },
  { name: 'sea_skull_rock', root: PIRATE_ASSETS_ROOT, file: '193.png' },
  { name: 'sea_cliff', root: PIRATE_ASSETS_ROOT, file: '199.png' },
  { name: 'decor_palm', root: PIRATE_ASSETS_ROOT, file: '186.png' },
  { name: 'decor_palm_lean', root: PIRATE_ASSETS_ROOT, file: '187.png' },
  // Medieval Village
  { name: 'bld_governor', root: VILLAGE_ASSETS_ROOT, file: '035.png' },
  { name: 'bld_governor_grand', root: VILLAGE_ASSETS_ROOT, file: '006.png' },
  { name: 'bld_lumber', root: VILLAGE_ASSETS_ROOT, file: '023.png' },
  { name: 'bld_forge', root: VILLAGE_ASSETS_ROOT, file: '016.png' },
  { name: 'bld_market', root: VILLAGE_ASSETS_ROOT, file: '031.png' },
  { name: 'mod_armor', root: VILLAGE_ASSETS_ROOT, file: '271.png' },
  { name: 'res_iron', root: VILLAGE_ASSETS_ROOT, file: '199.png' },
  { name: 'decor_oak', root: VILLAGE_ASSETS_ROOT, file: '214.png' },
  { name: 'decor_boulder', root: VILLAGE_ASSETS_ROOT, file: '226.png' },
  { name: 'decor_cottage', root: VILLAGE_ASSETS_ROOT, file: '001.png' },
];

const PAD = 2;
const COLS = 8;
const CELL_W = 64;
const CELL_H = 64;
const ROWS = Math.ceil(SPRITE_LIST.length / COLS);
const ATLAS_W = PAD + COLS * (CELL_W + PAD);
const ATLAS_H = PAD + ROWS * (CELL_H + PAD);

const atlasPixels = Buffer.alloc(ATLAS_W * ATLAS_H * 4);
const frames = {};

for (let idx = 0; idx < SPRITE_LIST.length; idx += 1) {
  const item = SPRITE_LIST[idx];
  const fullPath = path.join(item.root, item.file);
  const img = decodePngRgba(fullPath);
  if (img.width !== CELL_W || img.height !== CELL_H) {
    throw new Error(`Expected 64x64 sprite for ${item.name}, got ${img.width}x${img.height}`);
  }
  const col = idx % COLS;
  const row = Math.floor(idx / COLS);
  const destX = PAD + col * (CELL_W + PAD);
  const destY = PAD + row * (CELL_H + PAD);

  for (let y = 0; y < CELL_H; y += 1) {
    const srcStart = y * CELL_W * 4;
    const dstStart = ((destY + y) * ATLAS_W + destX) * 4;
    img.data.copy(atlasPixels, dstStart, srcStart, srcStart + CELL_W * 4);
  }

  frames[item.name] = {
    frame: { x: destX, y: destY, w: CELL_W, h: CELL_H },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w: CELL_W, h: CELL_H },
    sourceSize: { w: CELL_W, h: CELL_H },
  };
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const pngBuf = encodePngRgba(ATLAS_W, ATLAS_H, atlasPixels);
const jsonObj = {
  frames,
  meta: {
    app: 'parti-pirate-islands-atlas-packer',
    version: '1.0',
    image: 'pirate-islands-atlas.png',
    format: 'RGBA8888',
    size: { w: ATLAS_W, h: ATLAS_H },
    scale: '1',
  },
};
const jsonRaw = `${JSON.stringify(jsonObj, null, 2)}\n`;

const pngPath = path.join(OUT_DIR, 'pirate-islands-atlas.png');
const jsonPath = path.join(OUT_DIR, 'pirate-islands-atlas.json');
fs.writeFileSync(pngPath, pngBuf);
fs.writeFileSync(jsonPath, jsonRaw, 'utf8');

const hash = crypto.createHash('sha256').update(pngBuf).update(jsonRaw).digest('hex').slice(0, 12);
fs.mkdirSync(path.dirname(SPEC_HASH_PATH), { recursive: true });
fs.writeFileSync(
  SPEC_HASH_PATH,
  `export const PIRATE_ISLANDS_ATLAS_HASH = '${hash}';\n`,
  'utf8',
);

console.log(
  `Packed ${SPRITE_LIST.length} sprites into ${ATLAS_W}x${ATLAS_H} atlas (${pngBuf.length} bytes), hash=${hash}`,
);
