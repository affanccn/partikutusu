'use client';

import {
  TURKEY_MAP_BOUNDS,
  type WhereIsGamePrivateState,
  type WhereIsGamePublicState,
} from '@parti/shared';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  MapPin,
  RotateCcw,
  Star,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatClock, formatScore, PartyGameOverCard, useServerCountdown } from './partyGameUi';

interface WhereIsGameViewProps {
  publicState: WhereIsGamePublicState;
  privateState: WhereIsGamePrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const MAP_W = 1000;
const MAP_H = 460;

function geoToSvg(lat: number, lng: number): { x: number; y: number } {
  const x =
    ((lng - TURKEY_MAP_BOUNDS.lngMin) / (TURKEY_MAP_BOUNDS.lngMax - TURKEY_MAP_BOUNDS.lngMin)) *
    MAP_W;
  const y =
    ((TURKEY_MAP_BOUNDS.latMax - lat) / (TURKEY_MAP_BOUNDS.latMax - TURKEY_MAP_BOUNDS.latMin)) *
    MAP_H;
  return { x, y };
}

function svgToGeo(x: number, y: number): { lat: number; lng: number } {
  const lng =
    TURKEY_MAP_BOUNDS.lngMin + (x / MAP_W) * (TURKEY_MAP_BOUNDS.lngMax - TURKEY_MAP_BOUNDS.lngMin);
  const lat =
    TURKEY_MAP_BOUNDS.latMax - (y / MAP_H) * (TURKEY_MAP_BOUNDS.latMax - TURKEY_MAP_BOUNDS.latMin);
  return {
    lat: Math.min(
      TURKEY_MAP_BOUNDS.latMax,
      Math.max(TURKEY_MAP_BOUNDS.latMin, Number(lat.toFixed(4))),
    ),
    lng: Math.min(
      TURKEY_MAP_BOUNDS.lngMax,
      Math.max(TURKEY_MAP_BOUNDS.lngMin, Number(lng.toFixed(4))),
    ),
  };
}

function toPolygonPoints(coords: ReadonlyArray<readonly [number, number]>): string {
  return coords
    .map(([lat, lng]) => {
      const p = geoToSvg(lat, lng);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');
}

// Gerçek coğrafi koordinatlardan türetilmiş Trakya, Anadolu ve büyük göl poligonları
const ANATOLIA_COORDS: ReadonlyArray<readonly [number, number]> = [
  [41.0, 29.0], // İstanbul Boğazı doğu
  [41.2, 29.8], // Şile / Ağva
  [41.15, 31.4], // Ereğli
  [41.75, 32.38], // Amasra
  [42.02, 33.9], // İnebolu
  [42.03, 35.15], // Sinop
  [41.72, 35.95], // Bafra
  [41.29, 36.33], // Samsun
  [41.0, 37.88], // Ordu
  [40.91, 38.39], // Giresun
  [41.0, 39.72], // Trabzon
  [41.03, 40.52], // Rize
  [41.45, 41.52], // Hopa
  [41.55, 42.65], // Ardahan kuzey
  [41.12, 43.35], // Çıldır
  [40.5, 43.65], // Kars doğu
  [39.95, 44.6], // Iğdır / Aralık
  [39.35, 44.38], // Doğubayazıt
  [38.45, 44.35], // Başkale / İran sınırı
  [37.45, 44.78], // Şemdinli
  [37.15, 43.5], // Çukurca
  [37.2, 42.2], // Cizre
  [37.05, 40.6], // Kızıltepe
  [36.82, 39.0], // Akçakale
  [36.68, 37.95], // Karkamış
  [36.75, 36.65], // Kilis / İslahiye
  [36.15, 36.5], // Reyhanlı
  [35.9, 36.02], // Samandağ
  [36.58, 36.15], // İskenderun
  [36.75, 35.4], // Yumurtalık
  [36.45, 34.15], // Erdemli
  [36.13, 33.42], // Aydıncık
  [36.02, 32.8], // Anamur
  [36.54, 32.0], // Alanya
  [36.88, 30.7], // Antalya
  [36.3, 30.15], // Finike
  [36.19, 29.63], // Kaş
  [36.62, 29.11], // Fethiye
  [36.65, 28.1], // Marmaris
  [36.68, 27.45], // Datça
  [37.03, 27.42], // Bodrum
  [37.36, 27.25], // Didim
  [37.86, 27.26], // Kuşadası
  [38.32, 26.3], // Çeşme
  [38.68, 26.75], // Foça
  [39.32, 26.68], // Ayvalık
  [39.55, 26.1], // Assos
  [40.0, 26.2], // Çanakkale Boğazı
  [40.42, 27.15], // Karabiga
  [40.35, 27.97], // Bandırma
  [40.43, 29.15], // Mudanya
  [40.76, 29.9], // İzmit Körfezi
  [40.82, 29.3], // Gebze
];

const THRACE_COORDS: ReadonlyArray<readonly [number, number]> = [
  [41.98, 28.02], // İğneada
  [41.45, 28.3], // Karadeniz kıyısı
  [41.22, 29.1], // Boğaz kuzey
  [41.0, 28.97], // İstanbul
  [41.0, 28.2], // Silivri
  [40.98, 27.51], // Tekirdağ
  [40.6, 27.1], // Şarköy
  [40.05, 26.2], // Gelibolu ucu
  [40.55, 26.85], // Saros
  [40.72, 26.08], // Enez
  [41.3, 26.6], // Meriç
  [41.72, 26.35], // Edirne batı
  [42.02, 27.1], // Kırklareli kuzey
];

const VAN_LAKE_COORDS: ReadonlyArray<readonly [number, number]> = [
  [38.82, 42.85],
  [38.94, 43.35],
  [38.55, 43.42],
  [38.33, 43.02],
  [38.45, 42.4],
  [38.72, 42.48],
];

const TUZ_LAKE_COORDS: ReadonlyArray<readonly [number, number]> = [
  [39.05, 33.28],
  [38.95, 33.62],
  [38.52, 33.58],
  [38.48, 33.24],
  [38.78, 33.18],
];

const REFERENCE_CITIES: ReadonlyArray<{ name: string; lat: number; lng: number }> = [
  { name: 'İstanbul', lat: 41.01, lng: 28.97 },
  { name: 'Ankara', lat: 39.93, lng: 32.85 },
  { name: 'İzmir', lat: 38.42, lng: 27.14 },
  { name: 'Antalya', lat: 36.89, lng: 30.71 },
  { name: 'Trabzon', lat: 41.0, lng: 39.72 },
  { name: 'Diyarbakır', lat: 37.91, lng: 40.23 },
];

const ANATOLIA_POINTS = toPolygonPoints(ANATOLIA_COORDS);
const THRACE_POINTS = toPolygonPoints(THRACE_COORDS);
const VAN_LAKE_POINTS = toPolygonPoints(VAN_LAKE_COORDS);
const TUZ_LAKE_POINTS = toPolygonPoints(TUZ_LAKE_COORDS);

const PIN_COLORS = [
  '#fb7185',
  '#38bdf8',
  '#34d399',
  '#c084fc',
  '#fbbf24',
  '#f472b6',
  '#22d3ee',
  '#a3e635',
] as const;

export function WhereIsGameView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  onAction,
  onReturnToLobby,
}: WhereIsGameViewProps) {
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const pointerDownPosRef = useRef<{
    x: number;
    y: number;
    moved: boolean;
    panX: number;
    panY: number;
  } | null>(null);
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);

  useEffect(() => {
    setDraftPin(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [publicState.roundIndex]);

  const vbW = MAP_W / zoom;
  const vbH = MAP_H / zoom;
  const maxPanX = Math.max(0, MAP_W - vbW);
  const maxPanY = Math.max(0, MAP_H - vbH);
  const clampedPanX = Math.min(maxPanX, Math.max(0, pan.x));
  const clampedPanY = Math.min(maxPanY, Math.max(0, pan.y));

  const applyZoom = (nextZoomRaw: number) => {
    const nextZoom = Math.min(3, Math.max(1, Number(nextZoomRaw.toFixed(2))));
    const nextVbW = MAP_W / nextZoom;
    const nextVbH = MAP_H / nextZoom;
    const centerX = clampedPanX + vbW / 2;
    const centerY = clampedPanY + vbH / 2;
    setZoom(nextZoom);
    setPan({
      x: Math.min(Math.max(0, MAP_W - nextVbW), Math.max(0, centerX - nextVbW / 2)),
      y: Math.min(Math.max(0, MAP_H - nextVbH), Math.max(0, centerY - nextVbH / 2)),
    });
  };

  if (publicState.phase === 'GAME_OVER') {
    return (
      <PartyGameOverCard
        title="Nerede? Tamamlandı!"
        subtitle={publicState.statusMessage}
        players={publicState.players}
        currentPlayerId={currentPlayerId}
        isHost={isHost}
        isActionPending={isActionPending}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  const updatePinFromClientPoint = (clientX: number, clientY: number) => {
    if (publicState.phase !== 'PINNING' || privateState?.hasPlacedPin || isActionPending) {
      return;
    }
    const svg = svgRef.current;
    if (!svg) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const relX = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const relY = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const x = clampedPanX + relX * vbW;
    const y = clampedPanY + relY * vbH;
    setDraftPin(svgToGeo(x, y));
  };

  const activePin = privateState?.myPin ?? draftPin;
  const activeSvg = activePin ? geoToSvg(activePin.lat, activePin.lng) : null;
  const targetSvg = publicState.reveal
    ? geoToSvg(publicState.reveal.targetLat, publicState.reveal.targetLng)
    : null;

  return (
    <div className="flex flex-col gap-4 pb-8">
      {/* Üst Bilgi */}
      <section className="flex items-center justify-between gap-2 rounded-2xl border border-cyan-400/25 bg-[#081E52]/95 p-3.5 shadow-lg">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-200">
            Tur {publicState.roundIndex + 1}/{publicState.totalRounds}
          </span>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-indigo-100">
            {publicState.locationCategory}
          </span>
        </div>

        {remainingMs !== null ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-[#09071a] px-3 py-1 font-mono text-sm font-bold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatClock(remainingMs)}
          </div>
        ) : null}
      </section>

      {/* Hedef Yer Kartı */}
      <section className="flex flex-col items-center gap-1 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4 text-center shadow-xl">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          <Compass className="h-3.5 w-3.5" />
          Haritada Burayı İşaretle
        </span>
        <h2 className="font-display text-2xl font-black text-white sm:text-3xl">
          {publicState.locationName}
        </h2>
        {publicState.phase === 'REVEAL' && publicState.reveal ? (
          <p className="text-xs font-bold text-emerald-300">Konum: {publicState.reveal.region}</p>
        ) : (
          <p className="text-xs text-indigo-200/75">
            {publicState.submittedCount}/{publicState.totalActiveCount} kişi iğnesini kilitledi
          </p>
        )}
      </section>

      {/* Etkileşimli Türkiye Haritası */}
      <section className="relative overflow-hidden rounded-2xl border border-cyan-400/30 bg-[#0d2a42] shadow-2xl">
        <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-xl border border-white/15 bg-[#020B26]/85 p-1">
          <button
            type="button"
            onClick={() => applyZoom(zoom - 0.5)}
            disabled={zoom <= 1}
            aria-label="Haritayı uzaklaştır"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10 disabled:opacity-35"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[36px] text-center font-mono text-[11px] font-bold text-cyan-200">
            {zoom.toFixed(1)}x
          </span>
          <button
            type="button"
            onClick={() => applyZoom(zoom + 0.5)}
            disabled={zoom >= 3}
            aria-label="Haritayı yakınlaştır"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/10 disabled:opacity-35"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom > 1 ? (
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Yakınlaştırmayı sıfırla"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-amber-300 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <svg
          ref={svgRef}
          viewBox={`${clampedPanX} ${clampedPanY} ${vbW} ${vbH}`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (activePointersRef.current.size === 2) {
              const pts = Array.from(activePointersRef.current.values());
              const dx = pts[0]!.x - pts[1]!.x;
              const dy = pts[0]!.y - pts[1]!.y;
              pinchStartDistRef.current = Math.hypot(dx, dy);
              pinchStartZoomRef.current = zoom;
              pointerDownPosRef.current = null;
            } else {
              pointerDownPosRef.current = {
                x: e.clientX,
                y: e.clientY,
                moved: false,
                panX: clampedPanX,
                panY: clampedPanY,
              };
            }
          }}
          onPointerMove={(e) => {
            if (!activePointersRef.current.has(e.pointerId)) {
              return;
            }
            activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (activePointersRef.current.size === 2 && pinchStartDistRef.current) {
              const pts = Array.from(activePointersRef.current.values());
              const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
              applyZoom(
                pinchStartZoomRef.current * (dist / Math.max(1, pinchStartDistRef.current)),
              );
              return;
            }
            const down = pointerDownPosRef.current;
            const svg = svgRef.current;
            if (!down || !svg) {
              return;
            }
            const dxPx = e.clientX - down.x;
            const dyPx = e.clientY - down.y;
            if (Math.hypot(dxPx, dyPx) > 6) {
              down.moved = true;
              if (zoom > 1) {
                const rect = svg.getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                  const dxSvg = (dxPx / rect.width) * vbW;
                  const dySvg = (dyPx / rect.height) * vbH;
                  setPan({
                    x: Math.min(maxPanX, Math.max(0, down.panX - dxSvg)),
                    y: Math.min(maxPanY, Math.max(0, down.panY - dySvg)),
                  });
                }
              }
            }
          }}
          onPointerUp={(e) => {
            activePointersRef.current.delete(e.pointerId);
            if (activePointersRef.current.size < 2) {
              pinchStartDistRef.current = null;
            }
            const down = pointerDownPosRef.current;
            pointerDownPosRef.current = null;
            if (down && (!down.moved || zoom === 1)) {
              updatePinFromClientPoint(e.clientX, e.clientY);
            }
          }}
          onPointerCancel={(e) => {
            activePointersRef.current.delete(e.pointerId);
            pinchStartDistRef.current = null;
            pointerDownPosRef.current = null;
          }}
          onLostPointerCapture={(e) => {
            activePointersRef.current.delete(e.pointerId);
            if (activePointersRef.current.size < 2) {
              pinchStartDistRef.current = null;
            }
          }}
          style={{ touchAction: 'none' }}
          className={`block h-auto w-full select-none ${
            publicState.phase === 'PINNING' && !privateState?.hasPlacedPin
              ? 'cursor-crosshair'
              : 'cursor-default'
          }`}
        >
          {/* Deniz ve Enlem/Boylam Izgarası */}
          <rect width={MAP_W} height={MAP_H} fill="#0e314d" />
          {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={gx}
              y1={0}
              x2={gx}
              y2={MAP_H}
              stroke="rgba(186,230,253,0.08)"
              strokeWidth={1}
            />
          ))}
          {[92, 184, 276, 368].map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={0}
              y1={gy}
              x2={MAP_W}
              y2={gy}
              stroke="rgba(186,230,253,0.08)"
              strokeWidth={1}
            />
          ))}

          {/* Trakya ve Anadolu */}
          <polygon
            points={THRACE_POINTS}
            fill="#e9d8a6"
            stroke="#0b1528"
            strokeWidth={3.5}
            strokeLinejoin="round"
          />
          <polygon
            points={ANATOLIA_POINTS}
            fill="#e9d8a6"
            stroke="#0b1528"
            strokeWidth={3.5}
            strokeLinejoin="round"
          />
          {/* Tuz Gölü ve Van Gölü */}
          <polygon
            points={TUZ_LAKE_POINTS}
            fill="#0e314d"
            stroke="#0b1528"
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <polygon
            points={VAN_LAKE_POINTS}
            fill="#0e314d"
            stroke="#0b1528"
            strokeWidth={2}
            strokeLinejoin="round"
          />

          {/* Küçük Referans Şehir Noktaları */}
          {REFERENCE_CITIES.map((city) => {
            const pt = geoToSvg(city.lat, city.lng);
            return (
              <g key={city.name} pointerEvents="none">
                <circle cx={pt.x} cy={pt.y} r={3} fill="rgba(15,23,42,0.55)" />
                <text
                  x={pt.x + 6}
                  y={pt.y + 3}
                  fontSize="11"
                  fontWeight="700"
                  fill="rgba(15,23,42,0.62)"
                >
                  {city.name}
                </text>
              </g>
            );
          })}

          {/* PINNING: Oyuncunun Kendi Taslak/Kilitli İğnesi */}
          {publicState.phase === 'PINNING' && activeSvg ? (
            <g pointerEvents="none">
              <circle cx={activeSvg.x} cy={activeSvg.y} r={16} fill="rgba(244,63,94,0.28)" />
              <line
                x1={activeSvg.x}
                y1={activeSvg.y}
                x2={activeSvg.x}
                y2={activeSvg.y - 24}
                stroke="#0b1528"
                strokeWidth={3}
              />
              <circle
                cx={activeSvg.x}
                cy={activeSvg.y - 26}
                r={10}
                fill="#f43f5e"
                stroke="#0b1528"
                strokeWidth={2.5}
              />
            </g>
          ) : null}

          {/* REVEAL: Hedef Yıldız + Tüm Oyuncu İğneleri */}
          {publicState.phase === 'REVEAL' && publicState.reveal && targetSvg ? (
            <g pointerEvents="none">
              {publicState.reveal.guesses.map((guess, idx) => {
                const pt = geoToSvg(guess.lat, guess.lng);
                const color = PIN_COLORS[idx % PIN_COLORS.length]!;
                return (
                  <g key={guess.playerId}>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={targetSvg.x}
                      y2={targetSvg.y}
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      opacity={0.85}
                    />
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={pt.x}
                      y2={pt.y - 22}
                      stroke="#0b1528"
                      strokeWidth={2.5}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y - 24}
                      r={9}
                      fill={color}
                      stroke="#0b1528"
                      strokeWidth={2}
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 38}
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="800"
                      fill="#ffffff"
                      stroke="#0b1528"
                      strokeWidth={3}
                      paintOrder="stroke"
                    >
                      {guess.nickname}
                    </text>
                  </g>
                );
              })}

              {/* Hedef Konum Altın Yıldız */}
              <circle
                cx={targetSvg.x}
                cy={targetSvg.y}
                r={20}
                fill="rgba(250,204,21,0.32)"
                stroke="#facc15"
                strokeWidth={2}
              />
              <circle
                cx={targetSvg.x}
                cy={targetSvg.y}
                r={8}
                fill="#facc15"
                stroke="#0b1528"
                strokeWidth={2.5}
              />
            </g>
          ) : null}
        </svg>
      </section>

      {/* PINNING Aksiyonları */}
      {publicState.phase === 'PINNING' ? (
        privateState?.hasPlacedPin ? (
          <section className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 text-sm font-bold text-emerald-200">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <span>İğnen kilitlendi! Diğer oyuncular bekleniyor...</span>
          </section>
        ) : (
          <button
            type="button"
            disabled={!draftPin || isActionPending}
            onClick={() => {
              if (!draftPin) return;
              void onAction({ type: 'PLACE_PIN', lat: draftPin.lat, lng: draftPin.lng });
            }}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 font-extrabold text-slate-950 shadow-lg transition hover:brightness-110 disabled:opacity-45"
          >
            <MapPin className="h-5 w-5" />
            {draftPin ? 'İğneyi Kilitle' : 'Önce Haritaya Dokun'}
          </button>
        )
      ) : null}

      {/* REVEAL Sonuç Listesi */}
      {publicState.phase === 'REVEAL' && publicState.reveal ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-indigo-400/25 bg-[#081E52]/95 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-amber-300">
            <span className="inline-flex items-center gap-1">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              Tur Sıralaması
            </span>
            <span>{publicState.reveal.region}</span>
          </div>

          <ul className="flex flex-col gap-2">
            {publicState.reveal.guesses.map((guess, idx) => (
              <li
                key={guess.playerId}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                  guess.isClosest
                    ? 'border-amber-400/60 bg-amber-500/15'
                    : 'border-indigo-400/15 bg-[#05143B]/80'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/40"
                    style={{ backgroundColor: PIN_COLORS[idx % PIN_COLORS.length] }}
                  />
                  <span className="font-bold text-white">{guess.nickname}</span>
                  {guess.isClosest ? (
                    <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                      En Yakın (+100)
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-cyan-200">{guess.distanceKm} km</span>
                  <span className="font-mono text-sm font-black text-emerald-300">
                    +{formatScore(guess.pointsAwarded)}p
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onAction({ type: 'NEXT_ROUND' })}
              className="mt-1 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {publicState.roundIndex + 1 >= publicState.totalRounds
                ? 'Final Skorunu Gör'
                : 'Sonraki Tur'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
