/**
 * Krallıkların Savaşı — 4 × N Birim (varsayılan 4 × 100 = 400 birim)
 * Gerçek Tiny Swords atlasları + Phaser 3 ile mobil yatay (844×390, DPR 3)
 * FPS ölçüm betiği (normal + CDP 4× CPU kısma ile orta seviye telefon simülasyonu).
 *
 * Kullanım:
 *   node scripts/benchmarkKingdomWarFps.mjs
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const publicDir = path.join(repoRoot, 'apps', 'web', 'public');
const phaserBundlePath = path.join(
  repoRoot,
  'node_modules',
  '.pnpm',
  'phaser@3.90.0',
  'node_modules',
  'phaser',
  'dist',
  'phaser.min.js',
);

const { chromium } = require(
  path.join(
    repoRoot,
    'node_modules',
    '.pnpm',
    '@playwright+test@1.66.0',
    'node_modules',
    '@playwright',
    'test',
  ),
);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function buildBenchHtml(perPlayer) {
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <style>
    html, body, #game { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #0b2239; }
  </style>
</head>
<body>
  <div id="game"></div>
  <script src="/phaser.min.js"></script>
  <script>
    const PER_PLAYER = ${perPlayer};
    const FACTION_COLORS = ['blue', 'red', 'yellow', 'purple'];
    const FACTION_HEX = { blue: 0x38bdf8, red: 0xfb7185, yellow: 0xfbbf24, purple: 0xc084fc };
    const UNIT_SPECS = [
      { type: 'infantry', frame: 'warrior_idle_0', anim: 'warrior_run', originY: 0.71, barOffset: 36 },
      { type: 'archer', frame: 'archer_idle_0', anim: 'archer_run', originY: 0.71, barOffset: 36 },
      { type: 'lancer', frame: 'lancer_idle_0', anim: 'lancer_run', originY: 0.62, barOffset: 42 },
      { type: 'shieldbearer', frame: 'warrior_guard_0', anim: 'warrior_guard', originY: 0.71, barOffset: 36 },
      { type: 'monk', frame: 'monk_idle_0', anim: 'monk_run', originY: 0.71, barOffset: 36 },
    ];

    window.__BENCH_READY = false;
    window.__BENCH_ERROR = null;
    window.__RENDERER = 'unknown';

    class ArenaBenchScene extends Phaser.Scene {
      constructor() {
        super({ key: 'ArenaBenchScene' });
        this.units = [];
        this.arrows = [];
        this.clouds = [];
        this.waterPhase = 0;
      }

      preload() {
        this.load.on('loaderror', (file) => {
          window.__BENCH_ERROR = 'Atlas yuklenemedi: ' + (file && file.src);
        });
        this.load.atlas('world', '/images/games/kingdom-war/atlas/world-atlas.png', '/images/games/kingdom-war/atlas/world-atlas.json');
        for (const c of FACTION_COLORS) {
          this.load.atlas(
            'faction_' + c,
            '/images/games/kingdom-war/atlas/faction-' + c + '.png',
            '/images/games/kingdom-war/atlas/faction-' + c + '.json',
          );
        }
      }

      create() {
        window.__RENDERER = this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas';
        const makeFrames = (key, prefix, count) => {
          const out = [];
          for (let i = 0; i < count; i += 1) out.push({ key, frame: prefix + '_' + i });
          return out;
        };

        this.anims.create({ key: 'w_tree1', frames: makeFrames('world', 'tree1', 8), frameRate: 6, repeat: -1 });
        this.anims.create({ key: 'w_foam', frames: makeFrames('world', 'water_foam', 16), frameRate: 10, repeat: -1 });
        for (const c of FACTION_COLORS) {
          const fk = 'faction_' + c;
          this.anims.create({ key: fk + '_warrior_run', frames: makeFrames(fk, 'warrior_run', 6), frameRate: 10, repeat: -1 });
          this.anims.create({ key: fk + '_warrior_guard', frames: makeFrames(fk, 'warrior_guard', 6), frameRate: 7, repeat: -1 });
          this.anims.create({ key: fk + '_archer_run', frames: makeFrames(fk, 'archer_run', 4), frameRate: 10, repeat: -1 });
          this.anims.create({ key: fk + '_lancer_run', frames: makeFrames(fk, 'lancer_run', 6), frameRate: 10, repeat: -1 });
          this.anims.create({ key: fk + '_monk_run', frames: makeFrames(fk, 'monk_run', 4), frameRate: 10, repeat: -1 });
        }

        // Su ve temel çimen/toprak arena zemini (1920x1408)
        this.waterBg = this.add.tileSprite(960, 704, 1920, 1408, 'world', 'water_bg').setDepth(-20);
        for (let col = 2; col <= 27; col += 1) {
          for (let row = 2; row <= 19; row += 1) {
            const x = col * 64 + 32;
            const y = row * 64 + 32;
            const isDirt = col >= 10 && col <= 19 && row >= 6 && row <= 15;
            this.add.image(x, y, 'world', isDirt ? 'dirt_c1_r1' : 'tile_c1_r1').setDepth(0);
          }
        }
        // Kenar ağaçları + bulutlar
        for (let i = 0; i < 24; i += 1) {
          const tx = 180 + (i % 12) * 140;
          const ty = i < 12 ? 195 : 1210;
          this.add.sprite(tx, ty, 'world', 'tree1_0').setDepth(ty).play('w_tree1');
        }
        for (let i = 0; i < 4; i += 1) {
          const cl = this.add.image(200 + i * 480, 240 + (i % 2) * 760, 'world', 'cloud_1').setAlpha(0.24).setDepth(4200);
          this.clouds.push({ sprite: cl, speed: 10 + i * 2 });
        }

        this.hpGfx = this.add.graphics().setDepth(3950);

        // 4 x PER_PLAYER animasyonlu Tiny Swords birimi + gölge + hareket
        const centers = [
          { x: 560, y: 490 },
          { x: 1360, y: 490 },
          { x: 560, y: 920 },
          { x: 1360, y: 920 },
        ];
        for (let p = 0; p < 4; p += 1) {
          const c = FACTION_COLORS[p];
          const fk = 'faction_' + c;
          const base = centers[p];
          for (let i = 0; i < PER_PLAYER; i += 1) {
            const spec = UNIT_SPECS[i % UNIT_SPECS.length];
            const col = i % 10;
            const row = Math.floor(i / 10);
            const ux = base.x + (col - 4.5) * 34;
            const uy = base.y + (row - 4.5) * 30;
            const shadow = this.add.image(ux, uy + 3, 'world', 'shadow').setScale(0.46).setAlpha(0.55).setDepth(Math.round(uy) - 1);
            const spr = this.add.sprite(ux, uy, fk, spec.frame).setOrigin(0.5, spec.originY).setDepth(Math.round(uy));
            spr.play(fk + '_' + spec.anim);
            this.units.push({
              sprite: spr,
              shadow,
              baseX: ux,
              baseY: uy,
              phase: (p * 100 + i) * 0.37,
              barOffset: spec.barOffset,
              teamHex: FACTION_HEX[c],
              hpRatio: 0.35 + ((i * 17) % 65) / 100,
              isElite: i % 5 === 0,
            });
          }
        }

        // 16 eşzamanlı uçan ok
        for (let i = 0; i < 16; i += 1) {
          const arrow = this.add.image(600, 700, 'world', 'arrow').setDepth(3980);
          this.arrows.push({
            sprite: arrow,
            fromX: 480 + (i % 4) * 80,
            fromY: 460 + Math.floor(i / 4) * 140,
            toX: 1320 - (i % 4) * 60,
            toY: 500 + Math.floor(i / 4) * 120,
            t: (i * 0.0625) % 1,
          });
        }

        // Arena geneli savaş kamerası (4 takım birden ekranda!)
        const cam = this.cameras.main;
        cam.setBounds(0, 0, 1920, 1408);
        const zoom = Math.min(this.scale.width / 1680, this.scale.height / 1140);
        cam.setZoom(Math.max(0.36, zoom));
        cam.centerOn(960, 704);

        window.__BENCH_READY = true;
      }

      update(_time, delta) {
        const dtSec = Math.min(delta, 100) / 1000;
        this.waterPhase += dtSec;
        if (this.waterBg) {
          this.waterBg.tilePositionX = Math.sin(this.waterPhase * 0.55) * 6;
          this.waterBg.tilePositionY = Math.cos(this.waterPhase * 0.4) * 4;
        }
        for (const c of this.clouds) {
          c.sprite.x += c.speed * dtSec;
          if (c.sprite.x > 2100) c.sprite.x = -180;
        }
        this.hpGfx.clear();
        for (let i = 0; i < this.units.length; i += 1) {
          const u = this.units[i];
          const nx = u.baseX + Math.cos(this.waterPhase * 1.4 + u.phase) * 28;
          const ny = u.baseY + Math.sin(this.waterPhase * 1.2 + u.phase) * 22;
          const depth = Math.round(ny);
          u.sprite.setPosition(nx, ny);
          u.sprite.setDepth(depth);
          u.shadow.setPosition(nx, ny + 3);
          u.shadow.setDepth(depth - 1);

          const barW = 28;
          const barH = 4;
          const bx = nx - barW / 2;
          const by = ny - u.barOffset;
          const fillHex = u.hpRatio > 0.5 ? 0x22c55e : u.hpRatio > 0.25 ? 0xf59e0b : 0xef4444;
          this.hpGfx.fillStyle(0x020617, 0.85);
          this.hpGfx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
          this.hpGfx.fillStyle(fillHex, 0.96);
          this.hpGfx.fillRect(bx, by, Math.max(1, Math.round(barW * u.hpRatio)), barH);
          this.hpGfx.fillStyle(u.teamHex, 1);
          this.hpGfx.fillRect(bx - 3, by - 1, 2, barH + 2);
          if (u.isElite) {
            this.hpGfx.fillStyle(0xfbbf24, 1);
            this.hpGfx.fillRect(bx + barW + 1, by - 1, 3, barH + 2);
          }
        }
        for (let i = 0; i < this.arrows.length; i += 1) {
          const a = this.arrows[i];
          a.t = (a.t + dtSec * 1.4) % 1;
          const x = Phaser.Math.Linear(a.fromX, a.toX, a.t);
          const y = Phaser.Math.Linear(a.fromY, a.toY, a.t) - 4 * 55 * a.t * (1 - a.t);
          a.sprite.setPosition(x, y);
        }
      }
    }

    new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#0b2239',
      pixelArt: true,
      audio: { noAudio: true },
      scene: [ArenaBenchScene],
    });
  </script>
</body>
</html>`;
}

async function measureFps(page, durationMs = 4000) {
  return page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const deltas = [];
        let last = performance.now();
        const start = last;
        function step(now) {
          const dt = now - last;
          last = now;
          if (dt > 0 && dt < 500) deltas.push(dt);
          if (now - start >= ms) {
            const sorted = [...deltas].sort((a, b) => a - b);
            const totalMs = deltas.reduce((s, v) => s + v, 0);
            const avgDt = totalMs / Math.max(1, deltas.length);
            const p95Dt = sorted[Math.floor(sorted.length * 0.95)] ?? avgDt;
            const maxDt = sorted[sorted.length - 1] ?? avgDt;
            resolve({
              renderer: window.__RENDERER,
              frames: deltas.length,
              avgFps: Number((1000 / Math.max(0.1, avgDt)).toFixed(1)),
              p95LowFps: Number((1000 / Math.max(0.1, p95Dt)).toFixed(1)),
              avgFrameMs: Number(avgDt.toFixed(2)),
              p95FrameMs: Number(p95Dt.toFixed(2)),
              maxFrameMs: Number(maxDt.toFixed(2)),
            });
            return;
          }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      }),
    durationMs,
  );
}

async function runScenario(serverUrl, browser, perPlayer) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  await page.goto(`${serverUrl}/bench?perPlayer=${perPlayer}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__BENCH_READY || window.__BENCH_ERROR, {
    timeout: 20_000,
  });
  const err = await page.evaluate(() => window.__BENCH_ERROR);
  if (err) {
    await context.close();
    throw new Error(err);
  }

  // 1 sn ısınma
  await page.waitForTimeout(1_000);
  const normal = await measureFps(page, 4_000);

  // CDP 4x CPU kısma (orta seviye telefon simülasyonu)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.waitForTimeout(800);
  const throttled4x = await measureFps(page, 4_000);

  // CDP 6x CPU kısma (düşük-orta seviye telefon stres testi)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.waitForTimeout(800);
  const throttled6x = await measureFps(page, 4_000);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  await context.close();
  return { perPlayer, totalUnits: perPlayer * 4, normal, throttled4x, throttled6x };
}

async function main() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/bench') {
      const perPlayer = Math.max(
        10,
        Math.min(120, Number(url.searchParams.get('perPlayer') ?? 100)),
      );
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      res.end(buildBenchHtml(perPlayer));
      return;
    }
    if (url.pathname === '/phaser.min.js') {
      res.writeHead(200, { 'Content-Type': MIME['.js'] });
      fs.createReadStream(phaserBundlePath).pipe(res);
      return;
    }
    const safeRel = path.normalize(url.pathname).replace(/^(\.\.(\/|\\|$))+/, '');
    const fullPath = path.join(publicDir, safeRel);
    if (!fullPath.startsWith(publicDir) || !fs.existsSync(fullPath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader-webgl',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    console.log('=== MOBİL YATAY (844×390 · DPR 3) PHASER 3 FPS BENCHMARK ===');
    const scenarios = [100, 80, 60];
    const results = [];
    for (const perPlayer of scenarios) {
      const r = await runScenario(baseUrl, browser, perPlayer);
      results.push(r);
      console.log(`\n[4 × ${r.perPlayer} = ${r.totalUnits} birim] (${r.normal.renderer})`);
      console.log(
        `  Normal        : ort ${r.normal.avgFps} FPS | p95-alt ${r.normal.p95LowFps} FPS | kare ${r.normal.avgFrameMs} ms (p95 ${r.normal.p95FrameMs} ms)`,
      );
      console.log(
        `  4× CPU Kısma  : ort ${r.throttled4x.avgFps} FPS | p95-alt ${r.throttled4x.p95LowFps} FPS | kare ${r.throttled4x.avgFrameMs} ms (p95 ${r.throttled4x.p95FrameMs} ms)`,
      );
      console.log(
        `  6× CPU Kısma  : ort ${r.throttled6x.avgFps} FPS | p95-alt ${r.throttled6x.p95LowFps} FPS | kare ${r.throttled6x.avgFrameMs} ms (p95 ${r.throttled6x.p95FrameMs} ms)`,
      );
    }
    console.log('\nJSON_SUMMARY=' + JSON.stringify(results));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
