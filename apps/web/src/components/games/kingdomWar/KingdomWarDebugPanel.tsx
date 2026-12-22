'use client';

import { Bug, Copy, Crosshair, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { DebugConsoleEntry, DebugSceneSnapshot } from './debugTypes';

interface KingdomWarDebugPanelProps {
  snapshot: DebugSceneSnapshot | null;
  consoleEntries: readonly DebugConsoleEntry[];
  inspectOnly: boolean;
  isPseudoFullscreen: boolean;
  isNativeFullscreen: boolean;
  onToggleInspectOnly: () => void;
  onClearConsole: () => void;
}

export function KingdomWarDebugPanel({
  snapshot,
  consoleEntries,
  inspectOnly,
  isPseudoFullscreen,
  isNativeFullscreen,
  onToggleInspectOnly,
  onClearConsole,
}: KingdomWarDebugPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const report = {
      ua: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      url: typeof window !== 'undefined' ? window.location.href : '',
      pseudoFullscreen: isPseudoFullscreen,
      nativeFullscreen: isNativeFullscreen,
      snapshot,
      consoleEntries,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1_600);
    } catch {
      // Kopyalama desteklenmiyorsa sessiz geç
    }
  };

  if (collapsed) {
    return (
      <button
        type="button"
        style={{ left: 'max(0.5rem, env(safe-area-inset-left))' }}
        onClick={() => setCollapsed(false)}
        className="pointer-events-auto absolute top-2 z-40 inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-400/70 bg-slate-950/92 px-2.5 py-1 font-mono text-[11px] font-bold text-fuchsia-200 shadow-lg"
      >
        <Bug className="h-3.5 w-3.5" aria-hidden="true" />
        <span>DEBUG</span>
        {consoleEntries.length > 0 ? (
          <span className="rounded bg-rose-500 px-1 text-[10px] text-white">
            {consoleEntries.length}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <aside
      aria-label="Hata ayıklama paneli"
      style={{ left: 'max(0.5rem, env(safe-area-inset-left))' }}
      className="pointer-events-auto absolute top-2 z-40 flex max-h-[calc(100%-1rem)] w-[min(92vw,360px)] flex-col gap-1.5 overflow-y-auto rounded-xl border border-fuchsia-400/65 bg-slate-950/94 p-2 font-mono text-[10px] leading-snug text-slate-100 shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between gap-1 border-b border-white/15 pb-1">
        <span className="inline-flex items-center gap-1 font-bold text-fuchsia-300">
          <Bug className="h-3.5 w-3.5" aria-hidden="true" />
          KW DEBUG (?debug=1)
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleInspectOnly}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
              inspectOnly
                ? 'bg-amber-400 text-slate-950'
                : 'border border-white/20 bg-white/10 text-slate-200'
            }`}
          >
            <Crosshair className="h-3 w-3" aria-hidden="true" />
            {inspectOnly ? 'Sadece İncele' : 'Normal+İncele'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-0.5 rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-200"
          >
            <Copy className="h-3 w-3" aria-hidden="true" />
            {copied ? 'OK' : 'Kopyala'}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Hata ayıklama panelini küçült"
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-white/15 bg-white/10 text-slate-200"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      {snapshot ? (
        <div className="space-y-0.5 rounded bg-white/5 p-1.5 text-[10px] text-slate-200">
          <div>
            <span className="text-slate-400">Sahne:</span> {snapshot.sceneKey} ·{' '}
            <span className="text-sky-300">{snapshot.renderer}</span> · DPR {snapshot.dpr}
          </div>
          <div>
            <span className="text-slate-400">Win:</span> {snapshot.windowSize} ·{' '}
            <span className="text-slate-400">Scale:</span> {snapshot.scaleSize} ·{' '}
            <span className="text-slate-400">Canvas:</span> {snapshot.canvasSize}
          </div>
          <div>
            <span className="text-slate-400">Cam:</span> vp={snapshot.cameraViewport} · z=
            {snapshot.cameraZoom} · sc={snapshot.cameraScroll}
          </div>
          <div>
            <span className="text-slate-400">FS:</span> pseudo={String(isPseudoFullscreen)} native=
            {String(isNativeFullscreen)}
          </div>
          <div className="truncate text-slate-300" title={snapshot.atlasUrl}>
            <span className="text-slate-400">Atlas:</span> {snapshot.atlasUrl}
          </div>
        </div>
      ) : (
        <div className="text-slate-400">Sahne verisi bekleniyor…</div>
      )}

      <div className="rounded bg-white/5 p-1.5">
        <div className="mb-1 font-bold text-amber-300">
          Dokunulan Nesneler{' '}
          {snapshot?.tapWorld
            ? `(${snapshot.tapWorld.x}, ${snapshot.tapWorld.y})`
            : '(Haritaya dokun)'}
        </div>
        {snapshot && snapshot.hitObjects.length > 0 ? (
          <div className="space-y-1">
            {snapshot.hitObjects.map((obj, idx) => (
              <div
                key={`${obj.tag}-${idx}`}
                className="rounded border border-white/10 bg-slate-900/90 p-1 text-[10px]"
              >
                <div className="font-bold text-emerald-300">
                  #{idx + 1} {obj.tag} ({obj.type})
                </div>
                <div>
                  atlas=<span className="text-sky-200">{obj.atlasKey}</span> ({obj.atlasSize},{' '}
                  {obj.atlasFrameTotal}f)
                </div>
                <div>
                  kare=<span className="text-amber-200">{obj.frameName}</span> [{obj.frameCut}]
                </div>
                <div>
                  anim=<span className="text-fuchsia-200">{obj.animKey ?? 'yok'}</span> (
                  {obj.animPlaying ? 'oynuyor' : 'durgun'}, f={obj.animFrame ?? '-'})
                </div>
                <div>
                  konum=({obj.x},{obj.y}) d={obj.depth} sc={obj.scale} boyut={obj.displaySize}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-slate-400">İncelemek için haritada bir nesneye dokun.</div>
        )}
      </div>

      <div className="rounded bg-white/5 p-1.5">
        <div className="mb-1 flex items-center justify-between font-bold text-rose-300">
          <span>Konsol Hata / Uyarı ({consoleEntries.length})</span>
          {consoleEntries.length > 0 ? (
            <button
              type="button"
              onClick={onClearConsole}
              className="inline-flex items-center gap-0.5 rounded bg-white/10 px-1 py-0.5 text-[9px] text-slate-200"
            >
              <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
              Temizle
            </button>
          ) : null}
        </div>
        {consoleEntries.length > 0 ? (
          <div className="max-h-28 space-y-0.5 overflow-y-auto">
            {consoleEntries.map((entry) => (
              <div
                key={entry.id}
                className={`break-words rounded px-1 py-0.5 ${
                  entry.level === 'error'
                    ? 'bg-rose-950/80 text-rose-200'
                    : 'bg-amber-950/70 text-amber-200'
                }`}
              >
                <span className="opacity-65">[{entry.time}]</span> {entry.message}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-emerald-300/80">Hata veya uyarı yok.</div>
        )}
      </div>
    </aside>
  );
}
