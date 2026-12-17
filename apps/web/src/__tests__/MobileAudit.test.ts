import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB_SRC = resolve(__dirname, '..');

function collectSourceFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === '__tests__') continue;
      results.push(...collectSourceFiles(full, exts));
    } else if (exts.some((ext) => entry.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Tüm Oyunlar Mobil Optimizasyon Denetimi', () => {
  const allTsxFiles = collectSourceFiles(WEB_SRC, ['.tsx']);
  const gameFiles = collectSourceFiles(join(WEB_SRC, 'components', 'games'), ['.tsx']);

  it('geçersiz Tailwind v3 boyut sınıfı (h-13, w-13 vb.) hiçbir bileşende bulunmaz', () => {
    const bad: string[] = [];
    for (const file of allTsxFiles) {
      const content = readFileSync(file, 'utf8');
      if (/\b(?:min-)?[hw]-(?:13|15|17|18|19|21|22|23)\b/.test(content)) {
        bad.push(file);
      }
    }
    expect(bad).toEqual([]);
  });

  it('oyun bileşenlerinde yalnızca fareye bağlı onMouse* olayı bulunmaz', () => {
    const bad: string[] = [];
    for (const file of gameFiles) {
      const content = readFileSync(file, 'utf8');
      if (/\bonMouse(?:Down|Up|Move|Enter|Leave)\b/.test(content)) {
        bad.push(file);
      }
    }
    expect(bad).toEqual([]);
  });

  it('sayfa düzenlerinde iOS adres çubuğunu kıran 100vh / h-screen / min-h-screen kullanılmaz', () => {
    const appFiles = collectSourceFiles(join(WEB_SRC, 'app'), ['.tsx']);
    const bad: string[] = [];
    for (const file of appFiles) {
      const content = readFileSync(file, 'utf8');
      if (/\b(?:100vh|h-screen|min-h-screen)\b/.test(content)) {
        bad.push(file);
      }
    }
    expect(bad).toEqual([]);
  });

  it('globals.css iOS Safari input zoom engeli, touch-action: manipulation ve overscroll-behavior içerir', () => {
    const css = readFileSync(join(WEB_SRC, 'app', 'globals.css'), 'utf8');
    expect(css).toContain('touch-action: manipulation');
    expect(css).toContain('overscroll-behavior-y: contain');
    expect(css).toContain('font-size: 16px');
    expect(css).toContain('-webkit-slider-thumb');
  });

  it('basılı tutma gerektiren oyunlar (Musluk, Ajan, Mafya, Backrooms, Gökyüzü Parkuru) pointer capture ve contextmenu engeli içerir', () => {
    const holdFiles = [
      join(WEB_SRC, 'components', 'games', 'FaucetGameView.tsx'),
      join(WEB_SRC, 'components', 'games', 'SpyGameView.tsx'),
      join(WEB_SRC, 'components', 'games', 'MafiaGameView.tsx'),
      join(WEB_SRC, 'app', 'backrooms', 'BackroomsGame.tsx'),
      join(WEB_SRC, 'app', 'gokyuzu-parkuru', 'SkyDropGame.tsx'),
    ];
    for (const file of holdFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content, file).toContain('setPointerCapture');
      expect(content, file).toContain('onLostPointerCapture');
      expect(content, file).toContain('onContextMenu');
      expect(content, file).toContain('touch-none');
    }
  });

  it('RoomReactionsLayer dar ekranlarda (320px) taşmamak için 4 sütunlu mobil ızgara kullanır', () => {
    const content = readFileSync(join(WEB_SRC, 'components', 'RoomReactionsLayer.tsx'), 'utf8');
    expect(content).toContain('grid-cols-4');
    expect(content).toContain('max-w-[calc(100vw-2rem)]');
  });
});
