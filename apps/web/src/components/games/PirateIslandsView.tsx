'use client';

import {
  PIRATE_BUILDING_SPECS,
  PIRATE_EXPEDITION_MODES,
  PIRATE_EXPEDITION_SPECS,
  PIRATE_HULL_IDS,
  PIRATE_HULL_SPECS,
  PIRATE_ISLANDS_ARENA_HEIGHT,
  PIRATE_ISLANDS_ARENA_WIDTH,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_MODULE_IDS,
  PIRATE_MODULE_SPECS,
  PIRATE_PLOT_BUILDING_IDS,
  computePiratePhaseEndsAt,
  getPirateBuildingBuildCost,
  getPirateBuildingUpgradeCost,
  getPirateHullCost,
  getPirateModuleCost,
  getPirateSpyCostGold,
  getPirateWorkerRecruitCostGold,
  type PirateBuildingId,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PiratePlotBuildingId,
  type PirateWorkerBuildingId,
} from '@parti/shared';
import {
  Anchor,
  ArrowRightLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudLightning,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Eye,
  Hammer,
  LocateFixed,
  Minus,
  Plus,
  RotateCw,
  Shield,
  Ship,
  Skull,
  Smartphone,
  Sparkles,
  Swords,
  Trash2,
  Trees,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  PirateIslandsCanvas,
  type PirateIslandsCanvasHandle,
} from './pirateIslands/PirateIslandsCanvas';
import { formatClock, useServerCountdown } from './partyGameUi';

interface PirateIslandsViewProps {
  publicState: PirateIslandsPublicState;
  privateState: PirateIslandsPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
  onPlayAgain?: () => Promise<void>;
}

type IslandDrawerState =
  | { kind: 'none' }
  | { kind: 'plots_overview' }
  | { kind: 'build_plot'; plotIndex: number }
  | { kind: 'building'; buildingId: PirateBuildingId; plotIndex: number | null }
  | { kind: 'expedition' }
  | { kind: 'market' }
  | { kind: 'workers' };

type ShipyardTab = 'hull' | 'modules' | 'spy';

const PHASE_LABELS: Record<PirateIslandsPublicState['phase'], string> = {
  ISLAND: 'Ada Gelişimi',
  SHIPYARD: 'Tersane',
  BATTLE: 'Deniz Savaşı',
  FINISHED: 'Sonuç',
};

export function PirateIslandsView({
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
}: PirateIslandsViewProps) {
  const canvasRef = useRef<PirateIslandsCanvasHandle | null>(null);
  const [islandDrawer, setIslandDrawer] = useState<IslandDrawerState>({ kind: 'none' });
  const [shipyardTab, setShipyardTab] = useState<ShipyardTab>('hull');
  const [shipyardDrawerOpen, setShipyardDrawerOpen] = useState(true);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [mortarAimActive, setMortarAimActive] = useState(false);
  const [focusShipId, setFocusShipId] = useState<string | null>(null);

  const phaseEndsAt = computePiratePhaseEndsAt(
    publicState.serverNowMs,
    publicState.phaseRemainingMs,
    publicState.phase,
  );
  const remainingMs =
    useServerCountdown(publicState.serverNowMs, phaseEndsAt) ?? publicState.phaseRemainingMs;
  const isLowTime = publicState.phase !== 'FINISHED' && remainingMs <= 20_000;

  const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[publicState.durationMode];
  const myPublic = publicState.players.find((p) => p.id === currentPlayerId);
  const myShip = publicState.ships.find((s) => s.playerId === currentPlayerId);
  const isSpectator =
    publicState.phase === 'BATTLE' &&
    (Boolean(privateState?.isSpectator) || myShip?.alive === false);

  const readyCount = publicState.players.filter((p) => p.isReady).length;
  const builtPlotCount = privateState ? privateState.plots.filter((p) => p !== null).length : 0;

  useEffect(() => {
    const check = () => {
      if (typeof window === 'undefined') return;
      setIsPortraitMobile(window.innerWidth < 768 && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    setIslandDrawer({ kind: 'none' });
    setMortarAimActive(false);
  }, [publicState.phase]);

  const send = (action: unknown) => {
    onClearError?.();
    void onAction(action);
  };

  const renderStatBar = (label: string, value: number, max: number, barClass: string) => {
    const pct = Math.max(5, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
    return (
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between text-[10px] font-extrabold">
          <span className="text-slate-300">{label}</span>
          <span className="tabular-nums text-white">{value}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#061829] text-white">
      {/* ==================== ÜST İNCE ÇUBUK (KINGDOM WAR KALİTESİNDE) ==================== */}
      <header className="z-20 flex min-h-10 shrink-0 items-center justify-between gap-2 border-b border-amber-300/20 bg-slate-950/90 px-2.5 backdrop-blur-md [@media(max-height:480px)]:min-h-9">
        {/* Sol: Faz + Kaynaklar (Ada/Tersane) veya Canlı Gemiler (Savaş) */}
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[11px] font-black text-amber-200">
            {publicState.phase === 'BATTLE' ? (
              <Swords className="h-3 w-3 text-rose-300" />
            ) : (
              <Anchor className="h-3 w-3 text-amber-300" />
            )}
            {PHASE_LABELS[publicState.phase]}
          </span>

          {privateState && publicState.phase !== 'BATTLE' ? (
            <>
              <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-xs font-black tabular-nums text-amber-200">
                <Coins className="h-3.5 w-3.5 text-amber-300" />
                <span>{privateState.resources.gold}</span>
                {publicState.phase === 'ISLAND' ? (
                  <span className="hidden text-[10px] font-semibold text-amber-300/80 sm:inline">
                    +{privateState.ratesPerSec.gold}/s
                  </span>
                ) : null}
              </div>

              <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/12 px-2 py-0.5 text-xs font-black tabular-nums text-emerald-200">
                <Trees className="h-3.5 w-3.5 text-emerald-300" />
                <span>{privateState.resources.wood}</span>
                {publicState.phase === 'ISLAND' ? (
                  <span className="hidden text-[10px] font-semibold text-emerald-300/80 sm:inline">
                    +{privateState.ratesPerSec.wood}/s
                  </span>
                ) : null}
              </div>

              <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-400/25 bg-slate-500/15 px-2 py-0.5 text-xs font-black tabular-nums text-slate-100">
                <Shield className="h-3.5 w-3.5 text-slate-300" />
                <span>{privateState.resources.iron}</span>
                {publicState.phase === 'ISLAND' ? (
                  <span className="hidden text-[10px] font-semibold text-slate-300/80 sm:inline">
                    +{privateState.ratesPerSec.iron}/s
                  </span>
                ) : null}
              </div>

              {publicState.phase === 'ISLAND' ? (
                <div className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 text-xs font-black tabular-nums text-sky-200">
                  <Users className="h-3.5 w-3.5 text-sky-300" />
                  <span>
                    {privateState.workers.total}/{privateState.workers.max}
                  </span>
                  {privateState.workers.unassigned > 0 ? (
                    <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-slate-950">
                      {privateState.workers.unassigned} boşta
                    </span>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}

          {publicState.phase === 'BATTLE'
            ? publicState.ships.map((s) => {
                const isSelf = s.playerId === currentPlayerId;
                const hpPct = s.maxHp > 0 ? Math.max(0, Math.round((s.hp / s.maxHp) * 100)) : 0;
                return (
                  <span
                    key={s.playerId}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${
                      !s.alive
                        ? 'border-white/10 bg-slate-900/70 text-slate-500 line-through'
                        : isSelf
                          ? 'border-amber-300/60 bg-amber-500/20 text-amber-100'
                          : 'border-white/15 bg-slate-900/80 text-slate-100'
                    }`}
                  >
                    <span className="max-w-[68px] truncate">{s.nickname}</span>
                    {!s.alive ? (
                      <Skull className="h-3 w-3 text-slate-400" />
                    ) : (
                      <span
                        className={`font-mono text-[10px] font-black ${
                          hpPct > 50
                            ? 'text-emerald-300'
                            : hpPct > 25
                              ? 'text-amber-300'
                              : 'text-rose-300'
                        }`}
                      >
                        %{hpPct}
                      </span>
                    )}
                  </span>
                );
              })
            : null}
        </div>

        {/* Sağ: Olay + Sayaç + Kamera + Hazırım */}
        <div className="flex shrink-0 items-center gap-1.5">
          {publicState.phase === 'ISLAND' && publicState.activeEvent ? (
            <button
              type="button"
              disabled={
                publicState.activeEvent.kind === 'storm' ||
                Boolean(privateState?.eventClaimed) ||
                isActionPending
              }
              onClick={() => send({ type: 'CLAIM_EVENT' })}
              className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-black ${
                publicState.activeEvent.kind === 'storm'
                  ? 'border-indigo-400/50 bg-indigo-950/90 text-indigo-200'
                  : privateState?.eventClaimed
                    ? 'border-white/15 bg-slate-900/80 text-white/45'
                    : 'animate-pulse border-amber-300 bg-amber-400 text-slate-950'
              }`}
            >
              {publicState.activeEvent.kind === 'storm' ? (
                <CloudLightning className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{publicState.activeEvent.title}</span>
            </button>
          ) : null}

          <div
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-xs font-black tabular-nums ${
              isLowTime
                ? 'animate-pulse border-rose-400/60 bg-rose-500/25 text-rose-100'
                : 'border-white/20 bg-white/10 text-white'
            }`}
            aria-label="Kalan süre"
          >
            <Clock className="h-3.5 w-3.5 text-sky-300" />
            <span>{formatClock(remainingMs)}</span>
          </div>

          {publicState.phase === 'ISLAND' ? (
            <div className="hidden items-center gap-1 sm:flex">
              <button
                type="button"
                onClick={() => canvasRef.current?.adjustZoom(-0.18)}
                aria-label="Uzaklaştır"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 hover:bg-white/20"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => canvasRef.current?.adjustZoom(0.18)}
                aria-label="Yakınlaştır"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 hover:bg-white/20"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => canvasRef.current?.centerCamera()}
                aria-label="Adayı ortala"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 hover:bg-white/20"
              >
                <LocateFixed className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {(publicState.phase === 'ISLAND' || publicState.phase === 'SHIPYARD') && myPublic ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => send({ type: 'TOGGLE_READY' })}
              className={`inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-xs font-black transition ${
                myPublic.isReady
                  ? 'bg-emerald-400 text-slate-950 shadow-sm shadow-emerald-500/30'
                  : 'border border-amber-300/60 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>
                {myPublic.isReady
                  ? `Hazır (${readyCount}/${publicState.players.length})`
                  : 'Hazırım'}
              </span>
            </button>
          ) : null}
        </div>
      </header>

      {/* ==================== TAM EKRAN PHASER SAHNESİ ==================== */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <PirateIslandsCanvas
          ref={canvasRef}
          publicState={publicState}
          privateState={privateState}
          currentPlayerId={currentPlayerId}
          mortarAimActive={mortarAimActive}
          focusShipId={focusShipId}
          onTapGovernor={() => {
            if (publicState.phase === 'ISLAND') {
              setIslandDrawer({ kind: 'building', buildingId: 'governor', plotIndex: null });
            }
          }}
          onTapPlot={(plotIndex, buildingId) => {
            if (publicState.phase !== 'ISLAND') return;
            if (!buildingId) {
              setIslandDrawer({ kind: 'build_plot', plotIndex });
            } else {
              setIslandDrawer({ kind: 'building', buildingId, plotIndex });
            }
          }}
          onTapExpeditionBoat={() => {
            if (publicState.phase === 'ISLAND') {
              setIslandDrawer({ kind: 'expedition' });
            }
          }}
          onTapEventObject={() => {
            if (publicState.phase === 'ISLAND' && publicState.activeEvent) {
              send({ type: 'CLAIM_EVENT' });
            }
          }}
          onSeaTap={(wx, wy) => {
            if (publicState.phase !== 'BATTLE' || isSpectator) return;
            if (mortarAimActive) {
              setMortarAimActive(false);
              send({ type: 'FIRE_MORTAR', x: wx, y: wy });
            } else {
              send({ type: 'STEER_SHIP', x: wx, y: wy });
            }
          }}
        />

        {/* Hata Bildirimi */}
        {actionError ? (
          <div className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/95 px-3 py-1.5 text-xs font-bold text-rose-100 shadow-xl">
            <span>{actionError}</span>
            <button type="button" onClick={onClearError} aria-label="Kapat">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* İlk kurulum ipucu (yalnızca henüz hiç bina kurulmadıysa) */}
        {publicState.phase === 'ISLAND' &&
        privateState &&
        builtPlotCount === 0 &&
        islandDrawer.kind === 'none' ? (
          <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 -translate-x-1/2 rounded-full border border-amber-300/45 bg-slate-950/85 px-3.5 py-1 text-[11px] font-extrabold text-amber-200 shadow-lg backdrop-blur-md">
            Boş <span className="text-amber-300">+ Bina Kur</span> arsalarına dokun ve adanı
            geliştir!
          </div>
        ) : null}

        {/* ================= ADA FAZI: ALT KOMUT ÇUBUĞU & ALTTAN AÇILAN PANEL ================= */}
        {publicState.phase === 'ISLAND' && privateState ? (
          <>
            <div className="pointer-events-auto absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-amber-300/25 bg-slate-950/90 p-1 shadow-2xl backdrop-blur-md">
              <button
                type="button"
                onClick={() =>
                  setIslandDrawer((d) =>
                    d.kind === 'plots_overview' ? { kind: 'none' } : { kind: 'plots_overview' },
                  )
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-black transition ${
                  islandDrawer.kind === 'plots_overview' ||
                  islandDrawer.kind === 'build_plot' ||
                  islandDrawer.kind === 'building'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>Arsalar ({builtPlotCount}/4)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setIslandDrawer((d) =>
                    d.kind === 'expedition' ? { kind: 'none' } : { kind: 'expedition' },
                  )
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-black transition ${
                  islandDrawer.kind === 'expedition'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                <Compass className="h-3.5 w-3.5 text-sky-300" />
                <span>
                  Sefer
                  {privateState.activeExpedition
                    ? ` (${Math.ceil(privateState.activeExpedition.remainingMs / 1000)}s)`
                    : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setIslandDrawer((d) =>
                    d.kind === 'market' ? { kind: 'none' } : { kind: 'market' },
                  )
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-black transition ${
                  islandDrawer.kind === 'market'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-300" />
                <span>
                  Pazar ({publicState.marketPrices.wood}/{publicState.marketPrices.iron})
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setIslandDrawer((d) =>
                    d.kind === 'workers' ? { kind: 'none' } : { kind: 'workers' },
                  )
                }
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-black transition ${
                  islandDrawer.kind === 'workers'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-100 hover:bg-white/10'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-amber-300" />
                <span>İşçi Al</span>
              </button>
            </div>

            {islandDrawer.kind !== 'none' ? (
              <section className="pointer-events-auto absolute inset-x-3 bottom-12 z-30 mx-auto max-w-2xl rounded-2xl border border-amber-300/35 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wide text-amber-300">
                    {islandDrawer.kind === 'plots_overview'
                      ? `Ada Yapıları — Korsan Konağı & 4 Arsa (Tavan Sv.${modeSpec.maxBuildingLevel})`
                      : islandDrawer.kind === 'build_plot'
                        ? `Boş Arsa #${islandDrawer.plotIndex + 1} — Bina Seç (4 Arsa / 5 Bina Türü)`
                        : islandDrawer.kind === 'building'
                          ? `${PIRATE_BUILDING_SPECS[islandDrawer.buildingId].name} · Sv.${privateState.buildings[islandDrawer.buildingId]}/${modeSpec.maxBuildingLevel}`
                          : islandDrawer.kind === 'expedition'
                            ? 'Küçük Tekne Seferleri'
                            : islandDrawer.kind === 'market'
                              ? 'Dinamik Pazar (Al-Sata Göre Fiyat Değişir)'
                              : `İşçi İstihdamı (${privateState.workers.total}/${privateState.workers.max})`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIslandDrawer({ kind: 'none' })}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white hover:bg-white/20"
                    aria-label="Paneli kapat"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {islandDrawer.kind === 'plots_overview' ? (
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                    <button
                      type="button"
                      onClick={() =>
                        setIslandDrawer({
                          kind: 'building',
                          buildingId: 'governor',
                          plotIndex: null,
                        })
                      }
                      className="flex flex-col items-start rounded-xl border border-amber-400/40 bg-amber-500/10 p-2 text-left hover:border-amber-300"
                    >
                      <span className="text-[11px] font-black text-amber-200">Korsan Konağı</span>
                      <span className="text-[10px] font-bold text-white/80">
                        Sv.{privateState.buildings.governor}/{modeSpec.maxBuildingLevel}
                      </span>
                    </button>
                    {privateState.plots.map((bId, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          bId
                            ? setIslandDrawer({ kind: 'building', buildingId: bId, plotIndex: idx })
                            : setIslandDrawer({ kind: 'build_plot', plotIndex: idx })
                        }
                        className={`flex flex-col items-start rounded-xl border p-2 text-left transition ${
                          bId
                            ? 'border-sky-400/35 bg-white/5 hover:border-sky-300'
                            : 'border-dashed border-amber-300/45 bg-amber-400/5 hover:border-amber-300'
                        }`}
                      >
                        <span className="text-[11px] font-black text-white">
                          {bId ? PIRATE_BUILDING_SPECS[bId].name : `+ Boş Arsa #${idx + 1}`}
                        </span>
                        <span className="text-[10px] text-sky-200/80">
                          {bId ? `Sv.${privateState.buildings[bId]}` : 'Kurmak için seç'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {islandDrawer.kind === 'build_plot' ? (
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {PIRATE_PLOT_BUILDING_IDS.map((bId: PiratePlotBuildingId) => {
                      const spec = PIRATE_BUILDING_SPECS[bId];
                      const alreadyBuilt = privateState.buildings[bId] > 0;
                      const cost = getPirateBuildingBuildCost(bId, publicState.durationMode);
                      const canPay =
                        privateState.resources.gold >= cost.gold &&
                        privateState.resources.wood >= cost.wood &&
                        privateState.resources.iron >= cost.iron;
                      return (
                        <button
                          key={bId}
                          type="button"
                          disabled={
                            isActionPending ||
                            alreadyBuilt ||
                            Boolean(privateState.activeUpgrade) ||
                            !canPay
                          }
                          onClick={() => {
                            send({
                              type: 'BUILD_ON_PLOT',
                              plotIndex: islandDrawer.plotIndex,
                              buildingId: bId,
                            });
                            setIslandDrawer({ kind: 'none' });
                          }}
                          className="flex flex-col items-start rounded-xl border border-white/15 bg-white/5 p-2 text-left transition hover:border-amber-300/60 disabled:opacity-45"
                        >
                          <div className="text-xs font-black text-white">{spec.name}</div>
                          <div className="line-clamp-1 text-[10px] text-slate-300">
                            {spec.summary}
                          </div>
                          <div className="mt-1 text-[10px] font-bold text-amber-300">
                            {alreadyBuilt
                              ? 'Zaten Kurulu'
                              : `${cost.gold}A · ${cost.wood}K · ${cost.iron}D`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {islandDrawer.kind === 'building' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-slate-200">
                        {PIRATE_BUILDING_SPECS[islandDrawer.buildingId].summary}
                      </p>
                      {PIRATE_BUILDING_SPECS[islandDrawer.buildingId].acceptsWorkers ? (
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs font-extrabold text-amber-200">
                            Atanan İşçi (Boşta: {privateState.workers.unassigned}):
                          </span>
                          <button
                            type="button"
                            disabled={
                              isActionPending ||
                              privateState.workers[
                                islandDrawer.buildingId as PirateWorkerBuildingId
                              ] <= 0
                            }
                            onClick={() =>
                              send({
                                type: 'SET_BUILDING_WORKERS',
                                buildingId: islandDrawer.buildingId,
                                count:
                                  privateState.workers[
                                    islandDrawer.buildingId as PirateWorkerBuildingId
                                  ] - 1,
                              })
                            }
                            className="h-8 w-8 rounded-lg bg-white/15 text-sm font-black disabled:opacity-40"
                          >
                            -
                          </button>
                          <span className="w-6 text-center text-sm font-black tabular-nums">
                            {
                              privateState.workers[
                                islandDrawer.buildingId as PirateWorkerBuildingId
                              ]
                            }
                          </span>
                          <button
                            type="button"
                            disabled={isActionPending || privateState.workers.unassigned <= 0}
                            onClick={() =>
                              send({
                                type: 'SET_BUILDING_WORKERS',
                                buildingId: islandDrawer.buildingId,
                                count:
                                  privateState.workers[
                                    islandDrawer.buildingId as PirateWorkerBuildingId
                                  ] + 1,
                              })
                            }
                            className="h-8 w-8 rounded-lg bg-amber-400 text-sm font-black text-slate-950 disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2">
                      {privateState.buildings[islandDrawer.buildingId] <
                      modeSpec.maxBuildingLevel ? (
                        (() => {
                          const lv = privateState.buildings[islandDrawer.buildingId];
                          const needsGov =
                            islandDrawer.buildingId !== 'governor' &&
                            lv >= privateState.buildings.governor;
                          const cost = getPirateBuildingUpgradeCost(
                            islandDrawer.buildingId,
                            lv + 1,
                            publicState.durationMode,
                          );
                          const canPay =
                            privateState.resources.gold >= cost.gold &&
                            privateState.resources.wood >= cost.wood &&
                            privateState.resources.iron >= cost.iron;
                          return (
                            <button
                              type="button"
                              disabled={
                                isActionPending ||
                                needsGov ||
                                Boolean(privateState.activeUpgrade) ||
                                !canPay
                              }
                              onClick={() =>
                                send({
                                  type: 'UPGRADE_BUILDING',
                                  buildingId: islandDrawer.buildingId,
                                })
                              }
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-black text-slate-950 disabled:bg-white/15 disabled:text-white/40"
                            >
                              <Hammer className="h-3.5 w-3.5" />
                              {needsGov
                                ? 'Önce Konak Yükselt'
                                : `Yükselt (${cost.gold}A·${cost.wood}K·${cost.iron}D)`}
                            </button>
                          );
                        })()
                      ) : (
                        <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-black text-emerald-200">
                          Azami Seviye
                        </span>
                      )}

                      {islandDrawer.plotIndex !== null ? (
                        <button
                          type="button"
                          disabled={isActionPending || Boolean(privateState.activeUpgrade)}
                          onClick={() => {
                            send({ type: 'DEMOLISH_PLOT', plotIndex: islandDrawer.plotIndex });
                            setIslandDrawer({ kind: 'none' });
                          }}
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-2.5 text-xs font-bold text-rose-200 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Yık
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {islandDrawer.kind === 'expedition' ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {PIRATE_EXPEDITION_MODES.map((mode) => {
                      const spec = PIRATE_EXPEDITION_SPECS[mode];
                      const gCost = Math.round(spec.cost.gold * modeSpec.costScale);
                      const wCost = Math.round(spec.cost.wood * modeSpec.costScale);
                      const iCost = Math.round(spec.cost.iron * modeSpec.costScale);
                      const canStart =
                        !privateState.activeExpedition &&
                        privateState.resources.gold >= gCost &&
                        privateState.resources.wood >= wCost &&
                        privateState.resources.iron >= iCost;
                      return (
                        <div
                          key={mode}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 p-2.5"
                        >
                          <div>
                            <div className="text-xs font-black text-white">{spec.name}</div>
                            <div className="text-[10px] text-slate-300">{spec.subtitle}</div>
                            <div className="mt-0.5 text-[10px] font-bold text-amber-300">
                              {gCost}A · {wCost}K {iCost > 0 ? `· ${iCost}D` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isActionPending || !canStart}
                            onClick={() => send({ type: 'START_EXPEDITION', mode })}
                            className="h-8 shrink-0 rounded-lg bg-sky-400 px-3 text-xs font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                          >
                            Gönder
                          </button>
                        </div>
                      );
                    })}
                    {privateState.lastExpeditionOutcome ? (
                      <div className="col-span-full rounded-lg bg-slate-900/90 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                        Son Sefer:{' '}
                        {privateState.lastExpeditionOutcome.success
                          ? `Başarılı! +${privateState.lastExpeditionOutcome.reward.gold}A +${privateState.lastExpeditionOutcome.reward.iron}D`
                          : `Fırtına hasarı! +${privateState.lastExpeditionOutcome.reward.gold}A kurtarıldı`}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {islandDrawer.kind === 'market' ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(['wood', 'iron'] as const).map((res) => {
                      const price = publicState.marketPrices[res];
                      const sellGain = Math.max(8, Math.round(price * 0.88));
                      const label = res === 'wood' ? '50 Kereste' : '50 Demir';
                      return (
                        <div
                          key={res}
                          className="flex items-center justify-between rounded-xl border border-white/15 bg-white/5 p-2.5"
                        >
                          <div>
                            <div className="text-xs font-black">{label}</div>
                            <div className="text-[10px] font-bold text-amber-300">
                              Alış: {price}A · Satış: {sellGain}A
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={
                                isActionPending ||
                                privateState.buildings.market < 1 ||
                                privateState.resources.gold < price
                              }
                              onClick={() =>
                                send({
                                  type: 'MARKET_TRADE',
                                  resource: res,
                                  side: 'buy',
                                  amount: 50,
                                })
                              }
                              className="h-8 rounded-lg bg-emerald-400 px-2.5 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                            >
                              Al
                            </button>
                            <button
                              type="button"
                              disabled={
                                isActionPending ||
                                privateState.buildings.market < 1 ||
                                privateState.resources[res] < 50
                              }
                              onClick={() =>
                                send({
                                  type: 'MARKET_TRADE',
                                  resource: res,
                                  side: 'sell',
                                  amount: 50,
                                })
                              }
                              className="h-8 rounded-lg bg-amber-400 px-2.5 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                            >
                              Sat
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {privateState.buildings.market < 1 ? (
                      <p className="col-span-full text-[11px] font-bold text-rose-300">
                        Pazar ticareti için önce boş bir arsaya Ticaret İskelesi kur.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {islandDrawer.kind === 'workers' ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-200">
                      Boşta işçi:{' '}
                      <strong className="text-amber-300">{privateState.workers.unassigned}</strong>{' '}
                      · Kurduğun binalara haritadan dokunup işçi atayabilirsin.
                    </div>
                    <button
                      type="button"
                      disabled={
                        isActionPending ||
                        privateState.workers.total >= privateState.workers.max ||
                        privateState.resources.gold <
                          getPirateWorkerRecruitCostGold(
                            privateState.workers.total,
                            publicState.durationMode,
                          )
                      }
                      onClick={() => send({ type: 'RECRUIT_WORKER' })}
                      className="h-9 shrink-0 rounded-xl bg-emerald-400 px-4 text-xs font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                    >
                      Yeni İşçi (
                      {getPirateWorkerRecruitCostGold(
                        privateState.workers.total,
                        publicState.durationMode,
                      )}
                      A)
                    </button>
                  </div>
                ) : null}
              </section>
            ) : null}
          </>
        ) : null}

        {/* ================= TERSANE FAZI: CANLI İSTATİSTİK KARTI + ALT ÇEKMECE ================= */}
        {publicState.phase === 'SHIPYARD' && privateState ? (
          <>
            <aside className="pointer-events-none absolute left-2.5 top-2.5 z-20 flex w-44 flex-col gap-1.5 rounded-2xl border border-amber-300/30 bg-slate-950/90 p-2.5 shadow-xl backdrop-blur-md">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-amber-300">
                  {PIRATE_HULL_SPECS[privateState.hullId].name}
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-black text-sky-200">
                  {privateState.modules.length}/{privateState.shipStats.maxSlots}
                </span>
              </div>
              {renderStatBar('Can', privateState.shipStats.maxHp, 2000, 'bg-emerald-400')}
              {renderStatBar('Hız', privateState.shipStats.speed, 320, 'bg-sky-400')}
              {renderStatBar('Yan Top', privateState.shipStats.cannonDamage, 220, 'bg-amber-400')}
              {renderStatBar(
                'Havan',
                privateState.shipStats.hasMortar ? privateState.shipStats.mortarDamage : 0,
                260,
                'bg-rose-400',
              )}
            </aside>

            <section className="pointer-events-auto absolute inset-x-3 bottom-2 z-20 mx-auto max-w-3xl rounded-2xl border border-amber-300/35 bg-slate-950/95 p-2.5 shadow-2xl backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShipyardTab('hull');
                      setShipyardDrawerOpen(true);
                    }}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-black ${
                      shipyardTab === 'hull'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-100 hover:bg-white/15'
                    }`}
                  >
                    <Ship className="h-3.5 w-3.5" />
                    Gövde
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShipyardTab('modules');
                      setShipyardDrawerOpen(true);
                    }}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-black ${
                      shipyardTab === 'modules'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-100 hover:bg-white/15'
                    }`}
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    Yuva ({privateState.modules.length}/{privateState.shipStats.maxSlots})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShipyardTab('spy');
                      setShipyardDrawerOpen(true);
                    }}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-black ${
                      shipyardTab === 'spy'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-100 hover:bg-white/15'
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Gözetle
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShipyardDrawerOpen((v) => !v)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white"
                  aria-label="Tersane panelini aç veya kapat"
                >
                  {shipyardDrawerOpen ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>
              </div>

              {shipyardDrawerOpen ? (
                <div className="mt-2 max-h-32 overflow-y-auto pr-1">
                  {shipyardTab === 'hull' ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      {PIRATE_HULL_IDS.map((hullId) => {
                        const spec = PIRATE_HULL_SPECS[hullId];
                        const cost = getPirateHullCost(hullId, publicState.durationMode);
                        const isSel = privateState.hullId === hullId;
                        return (
                          <button
                            key={hullId}
                            type="button"
                            disabled={isActionPending || isSel}
                            onClick={() => send({ type: 'SELECT_HULL', hullId })}
                            className={`rounded-xl border p-2 text-left transition ${
                              isSel
                                ? 'border-amber-300 bg-amber-400/20'
                                : 'border-white/15 bg-white/5 hover:border-amber-300/50'
                            }`}
                          >
                            <div className="text-xs font-black text-white">{spec.name}</div>
                            <div className="text-[10px] text-slate-300">
                              Can {spec.baseHp} · Hız {spec.baseSpeed}
                            </div>
                            <div className="mt-1 text-[10px] font-bold text-amber-300">
                              {isSel
                                ? 'Seçili'
                                : cost.gold + cost.wood + cost.iron === 0
                                  ? 'Ücretsiz'
                                  : `${cost.gold}A · ${cost.wood}K · ${cost.iron}D`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {shipyardTab === 'modules' ? (
                    <div className="space-y-1.5">
                      {privateState.modules.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {privateState.modules.map((m, idx) => (
                            <button
                              key={`${m}-${idx}`}
                              type="button"
                              disabled={isActionPending}
                              onClick={() => send({ type: 'REMOVE_MODULE', slotIndex: idx })}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-black text-amber-100 hover:bg-rose-500/30"
                            >
                              {PIRATE_MODULE_SPECS[m].name}
                              <X className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      ) : null}
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                        {PIRATE_MODULE_IDS.map((moduleId) => {
                          const spec = PIRATE_MODULE_SPECS[moduleId];
                          const cost = getPirateModuleCost(
                            moduleId,
                            publicState.durationMode,
                            privateState.buildings.shipyard,
                          );
                          const full =
                            privateState.modules.length >= privateState.shipStats.maxSlots;
                          const canPay =
                            privateState.resources.gold >= cost.gold &&
                            privateState.resources.wood >= cost.wood &&
                            privateState.resources.iron >= cost.iron;
                          return (
                            <button
                              key={moduleId}
                              type="button"
                              disabled={isActionPending || full || !canPay}
                              onClick={() => send({ type: 'EQUIP_MODULE', moduleId })}
                              className="rounded-xl border border-white/15 bg-white/5 p-1.5 text-left transition hover:border-amber-300/60 disabled:opacity-40"
                            >
                              <div className="text-[11px] font-black text-white">{spec.name}</div>
                              <div className="line-clamp-1 text-[9px] text-slate-300">
                                {spec.summary}
                              </div>
                              <div className="mt-0.5 text-[9px] font-bold text-amber-300">
                                {cost.gold}A·{cost.wood}K·{cost.iron}D
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {shipyardTab === 'spy' ? (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {publicState.players
                        .filter((p) => p.id !== currentPlayerId)
                        .map((opp) => {
                          const report = privateState.spyReports[opp.id];
                          const spyCost = getPirateSpyCostGold(publicState.durationMode);
                          return (
                            <div
                              key={opp.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 p-2"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-xs font-black text-white">
                                  {opp.nickname}
                                </div>
                                {report ? (
                                  <div className="truncate text-[10px] text-amber-200">
                                    {PIRATE_HULL_SPECS[report.hullId].name} ·{' '}
                                    {report.modules
                                      .map((m) => PIRATE_MODULE_SPECS[m].name)
                                      .join(', ') || 'Boş'}
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-slate-400">
                                    Gözetleme bekleniyor
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={isActionPending || privateState.resources.gold < spyCost}
                                onClick={() =>
                                  send({ type: 'SPY_OPPONENT', targetPlayerId: opp.id })
                                }
                                className="h-8 shrink-0 rounded-lg bg-sky-400 px-2.5 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                              >
                                {spyCost}A
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>
          </>
        ) : null}

        {/* ================= DENİZ SAVAŞI FAZI: MİNİ HARİTA + HAVAN & İZLEYİCİ ================= */}
        {publicState.phase === 'BATTLE' ? (
          <>
            {/* Sağ Üst Taktiksel Mini Harita */}
            <aside className="pointer-events-none absolute right-2.5 top-2.5 z-20 overflow-hidden rounded-xl border border-amber-300/35 bg-slate-950/85 p-1 shadow-xl backdrop-blur-md">
              <svg
                viewBox={`0 0 ${PIRATE_ISLANDS_ARENA_WIDTH} ${PIRATE_ISLANDS_ARENA_HEIGHT}`}
                className="h-16 w-24 sm:h-20 sm:w-32"
                aria-label="Savaş mini haritası"
              >
                <rect
                  x={0}
                  y={0}
                  width={PIRATE_ISLANDS_ARENA_WIDTH}
                  height={PIRATE_ISLANDS_ARENA_HEIGHT}
                  fill="#082f49"
                />
                <circle
                  cx={publicState.safeZone.x}
                  cy={publicState.safeZone.y}
                  r={publicState.safeZone.radius}
                  fill="#0c4a6e"
                  stroke="#ef4444"
                  strokeWidth={28}
                />
                {publicState.obstacles.map((o) => (
                  <circle key={o.id} cx={o.x} cy={o.y} r={o.radius} fill="#4d7c0f" />
                ))}
                {publicState.ships.map((s) =>
                  s.alive ? (
                    <circle
                      key={s.playerId}
                      cx={s.x}
                      cy={s.y}
                      r={s.playerId === currentPlayerId ? 58 : 46}
                      fill={s.playerId === currentPlayerId ? '#facc15' : '#fb7185'}
                      stroke="#020617"
                      strokeWidth={14}
                    />
                  ) : null,
                )}
              </svg>
            </aside>

            {isSpectator ? (
              <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-white/15 bg-slate-950/90 px-3 py-1.5 backdrop-blur-md">
                <Skull className="h-4 w-4 text-rose-400" />
                <span className="text-xs font-black text-rose-200">İzleyici</span>
                {publicState.ships
                  .filter((s) => s.alive)
                  .map((s) => (
                    <button
                      key={s.playerId}
                      type="button"
                      onClick={() => setFocusShipId(s.playerId)}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                        focusShipId === s.playerId
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-white'
                      }`}
                    >
                      {s.nickname}
                    </button>
                  ))}
              </div>
            ) : (
              <>
                <div className="pointer-events-none absolute bottom-3 left-3 z-20 rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1 text-[10px] font-bold text-slate-200 backdrop-blur-md">
                  Dokun: Yönlendir · Yan Toplar Otomatik · Arkadan Vuruş x1.6
                </div>
                <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      !myShip || !myShip.hasMortar || myShip.mortarCooldownMs > 0 || isActionPending
                    }
                    onClick={() => setMortarAimActive((v) => !v)}
                    className={`inline-flex h-11 items-center gap-1.5 rounded-2xl border px-4 text-xs font-black shadow-xl transition ${
                      mortarAimActive
                        ? 'animate-pulse border-orange-300 bg-orange-500 text-slate-950'
                        : myShip?.hasMortar && myShip.mortarCooldownMs === 0
                          ? 'border-amber-300/60 bg-slate-950/90 text-amber-200'
                          : 'border-white/10 bg-slate-950/75 text-white/40'
                    }`}
                  >
                    <Crosshair className="h-4 w-4" />
                    {!myShip?.hasMortar
                      ? 'Havan Yok'
                      : myShip.mortarCooldownMs > 0
                        ? `Havan (${Math.ceil(myShip.mortarCooldownMs / 1000)}s)`
                        : mortarAimActive
                          ? 'Hedefe Dokun!'
                          : 'Havan Ateşle'}
                  </button>
                </div>
              </>
            )}
          </>
        ) : null}

        {/* ================= SONUÇ EKRANI ================= */}
        {publicState.phase === 'FINISHED' ? (
          <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border border-amber-300/40 bg-[#071A2F] p-5 shadow-2xl">
              <div className="mb-3 flex items-center gap-2">
                <Crown className="h-6 w-6 text-amber-300" />
                <div>
                  <h2 className="text-lg font-black text-white">Korsan Adaları Sona Erdi</h2>
                  <p className="text-xs text-sky-200/80">
                    {publicState.winReason === 'last_ship'
                      ? 'Denizde kalan son gemi kazandı!'
                      : 'Süre doldu — en yüksek can oranı kazandı!'}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                {publicState.standings.map((st) => (
                  <div
                    key={st.playerId}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      st.rank === 1
                        ? 'border-amber-300/60 bg-amber-400/15'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-black text-amber-300">#{st.rank}</span>
                      <span className="font-black text-white">{st.nickname}</span>
                      <span className="text-[10px] text-sky-200/75">
                        {PIRATE_HULL_SPECS[st.hullId].name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-bold tabular-nums">
                      <span className="text-emerald-300">%{Math.round(st.hpRatio * 100)}</span>
                      <span className="text-amber-200">{st.damageDealt} Hsr</span>
                      <span className="text-rose-300">{st.kills} Batış</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex justify-end gap-2">
                {isHost && onPlayAgain ? (
                  <button
                    type="button"
                    onClick={() => void onPlayAgain()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-black text-slate-950"
                  >
                    <Anchor className="h-4 w-4" />
                    Tekrar Oyna
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void onReturnToLobby()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-black text-white"
                >
                  Lobiye Dön
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Dikey Mobil Uyarısı */}
        {isPortraitMobile ? (
          <div className="pointer-events-auto absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-6 text-center">
            <div className="flex items-center gap-2 text-amber-300">
              <Smartphone className="h-8 w-8" />
              <RotateCw className="h-6 w-6 animate-spin" />
            </div>
            <h3 className="text-base font-black text-white">Telefonu Yatay Çevir</h3>
            <p className="max-w-xs text-xs text-sky-200/80">
              Korsan Adaları tam ekran yatay mod için tasarlandı.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
