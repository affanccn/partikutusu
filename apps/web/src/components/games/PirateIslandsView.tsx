'use client';

import {
  PIRATE_BUILDING_SPECS,
  PIRATE_EXPEDITION_MODES,
  PIRATE_EXPEDITION_SPECS,
  PIRATE_HULL_IDS,
  PIRATE_HULL_SPECS,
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
  RotateCw,
  Shield,
  Ship,
  Skull,
  Smartphone,
  Sparkles,
  Trash2,
  Trees,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PirateIslandsCanvas } from './pirateIslands/PirateIslandsCanvas';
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
  | { kind: 'build_plot'; plotIndex: number }
  | { kind: 'building'; buildingId: PirateBuildingId; plotIndex: number | null }
  | { kind: 'expedition' }
  | { kind: 'market' }
  | { kind: 'workers' };

type ShipyardTab = 'hull' | 'modules' | 'spy';

const PHASE_LABELS: Record<PirateIslandsPublicState['phase'], string> = {
  ISLAND: 'Ada',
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

  const modeSpec = PIRATE_ISLANDS_DURATION_SPECS[publicState.durationMode];
  const myPublic = publicState.players.find((p) => p.id === currentPlayerId);
  const myShip = publicState.ships.find((s) => s.playerId === currentPlayerId);
  const isSpectator =
    publicState.phase === 'BATTLE' &&
    (Boolean(privateState?.isSpectator) || myShip?.alive === false);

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
    const pct = Math.max(6, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
    return (
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between text-[10px] font-extrabold">
          <span className="text-sky-100/85">{label}</span>
          <span className="tabular-nums text-white">{value}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950/75">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-[#061829] text-white">
      {/* Tam Ekran Phaser Haritası */}
      <div className="absolute inset-0">
        <PirateIslandsCanvas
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
      </div>

      {/* Üst İnce Kaynak & Süre Çubuğu */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/85 via-slate-950/60 to-transparent px-3 py-1.5">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-2.5 py-1 backdrop-blur-md">
          <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-black text-amber-300">
            {PHASE_LABELS[publicState.phase]}
          </span>
          <span className="flex items-center gap-1 text-xs font-black tabular-nums text-white">
            <Clock className="h-3.5 w-3.5 text-sky-300" />
            {formatClock(remainingMs)}
          </span>
        </div>

        {privateState && publicState.phase !== 'BATTLE' ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-slate-950/75 px-3 py-1 text-xs font-extrabold tabular-nums backdrop-blur-md">
            <span className="flex items-center gap-1 text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {privateState.resources.gold}
              {publicState.phase === 'ISLAND' ? (
                <span className="hidden text-[10px] text-amber-200/75 sm:inline">
                  +{privateState.ratesPerSec.gold}/s
                </span>
              ) : null}
            </span>
            <span className="flex items-center gap-1 text-emerald-300">
              <Trees className="h-3.5 w-3.5" />
              {privateState.resources.wood}
              {publicState.phase === 'ISLAND' ? (
                <span className="hidden text-[10px] text-emerald-200/75 sm:inline">
                  +{privateState.ratesPerSec.wood}/s
                </span>
              ) : null}
            </span>
            <span className="flex items-center gap-1 text-slate-200">
              <Shield className="h-3.5 w-3.5" />
              {privateState.resources.iron}
              {publicState.phase === 'ISLAND' ? (
                <span className="hidden text-[10px] text-slate-300/75 sm:inline">
                  +{privateState.ratesPerSec.iron}/s
                </span>
              ) : null}
            </span>
            {publicState.phase === 'ISLAND' ? (
              <span className="flex items-center gap-1 border-l border-white/15 pl-2.5 text-sky-200">
                <Users className="h-3.5 w-3.5" />
                {privateState.workers.unassigned}/{privateState.workers.total}
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="pointer-events-auto flex items-center gap-1.5">
          {publicState.phase === 'ISLAND' && publicState.activeEvent ? (
            <button
              type="button"
              disabled={
                publicState.activeEvent.kind === 'storm' ||
                Boolean(privateState?.eventClaimed) ||
                isActionPending
              }
              onClick={() => send({ type: 'CLAIM_EVENT' })}
              className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-black shadow-lg ${
                publicState.activeEvent.kind === 'storm'
                  ? 'border-indigo-400/50 bg-indigo-950/90 text-indigo-200'
                  : privateState?.eventClaimed
                    ? 'border-white/15 bg-slate-900/80 text-white/50'
                    : 'animate-pulse border-amber-300 bg-amber-400 text-slate-950'
              }`}
            >
              {publicState.activeEvent.kind === 'storm' ? (
                <CloudLightning className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{publicState.activeEvent.title}</span>
            </button>
          ) : null}

          {(publicState.phase === 'ISLAND' || publicState.phase === 'SHIPYARD') && myPublic ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => send({ type: 'TOGGLE_READY' })}
              className={`inline-flex h-8 items-center gap-1 rounded-xl px-3 text-xs font-black transition ${
                myPublic.isReady
                  ? 'bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/30'
                  : 'border border-amber-300/60 bg-slate-950/80 text-amber-200 hover:bg-amber-400/20'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              {myPublic.isReady ? 'Hazır' : 'Hazırım'}
            </button>
          ) : null}
        </div>
      </header>

      {/* Hata Bildirimi */}
      {actionError ? (
        <div className="absolute left-1/2 top-12 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/95 px-3 py-1.5 text-xs font-bold text-rose-100 shadow-xl">
          <span>{actionError}</span>
          <button type="button" onClick={onClearError} aria-label="Kapat">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* ================= ADA FAZI: ALT HIZLI BUTONLAR & ALTTAN AÇILAN PANEL ================= */}
      {publicState.phase === 'ISLAND' && privateState ? (
        <>
          <div className="pointer-events-auto absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setIslandDrawer((d) =>
                  d.kind === 'expedition' ? { kind: 'none' } : { kind: 'expedition' },
                )
              }
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-black shadow-lg backdrop-blur-md ${
                islandDrawer.kind === 'expedition'
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/20 bg-slate-950/80 text-sky-100'
              }`}
            >
              <Compass className="h-4 w-4" />
              Sefer
              {privateState.activeExpedition
                ? ` (${Math.ceil(privateState.activeExpedition.remainingMs / 1000)}s)`
                : ''}
            </button>
            <button
              type="button"
              onClick={() =>
                setIslandDrawer((d) =>
                  d.kind === 'market' ? { kind: 'none' } : { kind: 'market' },
                )
              }
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-black shadow-lg backdrop-blur-md ${
                islandDrawer.kind === 'market'
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/20 bg-slate-950/80 text-sky-100'
              }`}
            >
              <ArrowRightLeft className="h-4 w-4" />
              Pazar ({publicState.marketPrices.wood}/{publicState.marketPrices.iron})
            </button>
            <button
              type="button"
              onClick={() =>
                setIslandDrawer((d) =>
                  d.kind === 'workers' ? { kind: 'none' } : { kind: 'workers' },
                )
              }
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-black shadow-lg backdrop-blur-md ${
                islandDrawer.kind === 'workers'
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-white/20 bg-slate-950/80 text-sky-100'
              }`}
            >
              <Users className="h-4 w-4" />
              İşçi Al
            </button>
          </div>

          {islandDrawer.kind !== 'none' ? (
            <section className="pointer-events-auto absolute inset-x-3 bottom-14 z-30 mx-auto max-w-2xl rounded-2xl border border-sky-400/35 bg-[#081F35]/95 p-3 shadow-2xl backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wide text-amber-300">
                  {islandDrawer.kind === 'build_plot'
                    ? `Boş Arsa #${islandDrawer.plotIndex + 1} — Bina Seç (4 Arsa / 5 Bina)`
                    : islandDrawer.kind === 'building'
                      ? `${PIRATE_BUILDING_SPECS[islandDrawer.buildingId].name} (Sv.${privateState.buildings[islandDrawer.buildingId]}/${modeSpec.maxBuildingLevel})`
                      : islandDrawer.kind === 'expedition'
                        ? 'Küçük Tekne Seferleri'
                        : islandDrawer.kind === 'market'
                          ? 'Dinamik Pazar (Al-Sata Göre Fiyat Değişir)'
                          : `İşçi İstihdamı (${privateState.workers.total}/${privateState.workers.max})`}
                </h3>
                <button
                  type="button"
                  onClick={() => setIslandDrawer({ kind: 'none' })}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-white"
                  aria-label="Paneli kapat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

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
                        <div className="line-clamp-1 text-[10px] text-sky-200/80">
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
                    <p className="text-[11px] text-sky-100/85">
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
                          {privateState.workers[islandDrawer.buildingId as PirateWorkerBuildingId]}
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
                    {privateState.buildings[islandDrawer.buildingId] < modeSpec.maxBuildingLevel ? (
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
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-black text-slate-950 disabled:bg-white/15 disabled:text-white/40"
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
                        className="inline-flex h-10 items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-2.5 text-xs font-bold text-rose-200 disabled:opacity-40"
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
                          <div className="text-[10px] text-sky-200/80">{spec.subtitle}</div>
                          <div className="mt-0.5 text-[10px] font-bold text-amber-300">
                            {gCost}A · {wCost}K {iCost > 0 ? `· ${iCost}D` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isActionPending || !canStart}
                          onClick={() => send({ type: 'START_EXPEDITION', mode })}
                          className="h-9 shrink-0 rounded-lg bg-sky-400 px-3 text-xs font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                        >
                          Gönder
                        </button>
                      </div>
                    );
                  })}
                  {privateState.lastExpeditionOutcome ? (
                    <div className="col-span-full rounded-lg bg-slate-950/70 px-2.5 py-1 text-[11px] font-bold text-amber-200">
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
                              send({ type: 'MARKET_TRADE', resource: res, side: 'buy', amount: 50 })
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
                  <div className="text-xs text-sky-100">
                    Boşta işçi: <strong>{privateState.workers.unassigned}</strong> · Kurduğun
                    binalara haritadan dokunup işçi atayabilirsin.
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
                    className="h-10 shrink-0 rounded-xl bg-emerald-400 px-4 text-xs font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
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

      {/* ================= TERSANE FAZI: CANLI İSTATİSTİK ÇUBUKLARI + ALT ÇEKMECE ================= */}
      {publicState.phase === 'SHIPYARD' && privateState ? (
        <>
          <aside className="pointer-events-none absolute left-3 top-14 z-20 flex w-44 flex-col gap-1.5 rounded-2xl border border-sky-400/30 bg-slate-950/75 p-2.5 backdrop-blur-md">
            <div className="text-[11px] font-black text-amber-300">
              {PIRATE_HULL_SPECS[privateState.hullId].name}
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

          <section className="pointer-events-auto absolute inset-x-3 bottom-2 z-20 mx-auto max-w-3xl rounded-2xl border border-sky-400/40 bg-slate-950/90 p-2.5 shadow-2xl backdrop-blur-md">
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
                      : 'bg-white/10 text-sky-100'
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
                      : 'bg-white/10 text-sky-100'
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
                      : 'bg-white/10 text-sky-100'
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
              <div className="mt-2 max-h-36 overflow-y-auto pr-1">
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
                          <div className="text-[10px] text-sky-200/80">
                            Can {spec.baseHp} · Hız {spec.baseSpeed}
                          </div>
                          <div className="mt-0.5 text-[10px] font-bold text-amber-300">
                            {isSel
                              ? 'Seçili'
                              : cost.gold === 0
                                ? 'Ücretsiz'
                                : `${cost.gold}A·${cost.wood}K·${cost.iron}D`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {shipyardTab === 'modules' ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap gap-1">
                      {Array.from({ length: privateState.shipStats.maxSlots }, (_, idx) => {
                        const eq = privateState.modules[idx];
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={isActionPending || !eq}
                            onClick={() => send({ type: 'UNEQUIP_MODULE', slotIndex: idx })}
                            className={`h-7 rounded-lg border px-2 text-[10px] font-black ${
                              eq
                                ? 'border-amber-300/60 bg-amber-400/20 text-amber-100'
                                : 'border-dashed border-white/20 bg-white/5 text-white/40'
                            }`}
                          >
                            {eq ? `${PIRATE_MODULE_SPECS[eq].name} ✕` : `Yuva ${idx + 1}`}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {PIRATE_MODULE_IDS.map((modId) => {
                        const spec = PIRATE_MODULE_SPECS[modId];
                        const cost = getPirateModuleCost(
                          modId,
                          publicState.durationMode,
                          privateState.buildings.shipyard,
                        );
                        const full = privateState.modules.length >= privateState.shipStats.maxSlots;
                        const canPay =
                          privateState.resources.gold >= cost.gold &&
                          privateState.resources.wood >= cost.wood &&
                          privateState.resources.iron >= cost.iron;
                        return (
                          <button
                            key={modId}
                            type="button"
                            disabled={isActionPending || full || !canPay}
                            onClick={() => send({ type: 'EQUIP_MODULE', moduleId: modId })}
                            className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-left transition hover:border-emerald-300 disabled:opacity-40"
                          >
                            <div className="truncate text-[11px] font-black text-white">
                              {spec.name}
                            </div>
                            <div className="text-[9px] font-bold text-amber-300">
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
                      .map((enemy) => {
                        const report = privateState.spyReports[enemy.id];
                        const spyCost = getPirateSpyCostGold(publicState.durationMode);
                        return (
                          <div
                            key={enemy.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 p-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black">{enemy.nickname}</div>
                              <div className="truncate text-[10px] text-sky-200/80">
                                {report
                                  ? `${PIRATE_HULL_SPECS[report.hullId].name} · ${report.modules.map((m) => PIRATE_MODULE_SPECS[m].name).join(', ') || 'Boş'}`
                                  : 'Henüz gözetlenmedi'}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isActionPending || privateState.resources.gold < spyCost}
                              onClick={() =>
                                send({ type: 'SPY_OPPONENT', targetPlayerId: enemy.id })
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

      {/* ================= DENİZ SAVAŞI HUD ================= */}
      {publicState.phase === 'BATTLE' ? (
        <>
          <div className="pointer-events-none absolute left-3 top-12 z-20 flex flex-wrap gap-1.5">
            {publicState.ships.map((s) => (
              <div
                key={s.playerId}
                className={`rounded-lg border px-2 py-0.5 text-[10px] font-black backdrop-blur-sm ${
                  s.alive
                    ? 'border-white/20 bg-slate-950/75 text-white'
                    : 'border-rose-500/30 bg-rose-950/65 text-rose-200/70 line-through'
                }`}
              >
                {s.nickname}{' '}
                {s.alive ? `${Math.round((s.hp / Math.max(1, s.maxHp)) * 100)}%` : 'Battı'}
              </div>
            ))}
          </div>

          {isSpectator ? (
            <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-400/45 bg-slate-950/85 px-3 py-1.5 text-xs font-bold backdrop-blur-md">
              <Skull className="h-4 w-4 text-rose-400" />
              <span>İzleyici:</span>
              {publicState.ships
                .filter((s) => s.alive)
                .map((s) => (
                  <button
                    key={s.playerId}
                    type="button"
                    onClick={() => setFocusShipId(s.playerId)}
                    className={`h-8 rounded-lg px-2 text-[11px] font-black ${
                      focusShipId === s.playerId
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {s.nickname}
                  </button>
                ))}
            </div>
          ) : (
            <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex items-center gap-2">
              {myShip?.hasMortar ? (
                <button
                  type="button"
                  disabled={myShip.mortarCooldownMs > 0}
                  onClick={() => setMortarAimActive((v) => !v)}
                  className={`inline-flex h-12 items-center gap-1.5 rounded-xl border px-4 text-xs font-black shadow-lg ${
                    mortarAimActive
                      ? 'border-rose-300 bg-rose-500 text-white'
                      : myShip.mortarCooldownMs > 0
                        ? 'border-white/15 bg-slate-900/80 text-white/50'
                        : 'border-amber-300 bg-amber-400 text-slate-950'
                  }`}
                >
                  <Crosshair className="h-4 w-4" />
                  {myShip.mortarCooldownMs > 0
                    ? `Havan ${(myShip.mortarCooldownMs / 1000).toFixed(1)}s`
                    : mortarAimActive
                      ? 'Hedefe Dokun!'
                      : 'Havan At'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => send({ type: 'STOP_SHIP' })}
                className="inline-flex h-12 items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/85 px-3.5 text-xs font-black text-white shadow-lg"
              >
                <Anchor className="h-4 w-4 text-sky-300" />
                Dur
              </button>
            </div>
          )}
        </>
      ) : null}

      {/* ================= SONUÇ EKRANI ================= */}
      {publicState.phase === 'FINISHED' ? (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#061829]/95 p-4 text-center backdrop-blur-sm">
          <div className="flex items-center gap-2 text-amber-300">
            <Crown className="h-7 w-7" />
            <h2 className="font-display text-2xl font-black text-white">
              {publicState.standings[0]?.nickname ?? 'Korsan'} Kazandı!
            </h2>
          </div>
          <p className="text-xs font-bold text-sky-200">
            {publicState.winReason === 'last_ship'
              ? 'Denizde ayakta kalan son gemi!'
              : '3 dakika doldu — en yüksek can oranı zaferi!'}
          </p>

          <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-white/15 bg-[#0A2540]/90">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/10 text-[10px] uppercase text-sky-200">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Korsan</th>
                  <th className="px-3 py-2">Gövde</th>
                  <th className="px-3 py-2">Can %</th>
                  <th className="px-3 py-2">Batırılan</th>
                  <th className="px-3 py-2">Hasar</th>
                  <th className="px-3 py-2">Arkadan</th>
                </tr>
              </thead>
              <tbody>
                {publicState.standings.map((st) => (
                  <tr key={st.playerId} className="border-t border-white/10">
                    <td className="px-3 py-2 font-black text-amber-300">{st.rank}</td>
                    <td className="px-3 py-2 font-extrabold">{st.nickname}</td>
                    <td className="px-3 py-2 text-sky-200">{PIRATE_HULL_SPECS[st.hullId].name}</td>
                    <td className="px-3 py-2 font-bold">
                      {st.alive ? `${Math.round(st.hpRatio * 100)}%` : 'Battı'}
                    </td>
                    <td className="px-3 py-2">{st.kills}</td>
                    <td className="px-3 py-2">{st.damageDealt}</td>
                    <td className="px-3 py-2 text-amber-200">{st.rearHitsLanded}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isHost ? (
            <div className="flex gap-3">
              {onPlayAgain ? (
                <button
                  type="button"
                  onClick={() => void onPlayAgain()}
                  className="h-11 rounded-xl bg-amber-400 px-5 text-sm font-black text-slate-950"
                >
                  Tekrar Oyna
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void onReturnToLobby()}
                className="h-11 rounded-xl border border-white/20 bg-white/10 px-5 text-sm font-bold text-white"
              >
                Lobiye Dön
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {isPortraitMobile ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Telefonu yatay çevir uyarısı"
          className="fixed inset-0 z-[110] flex flex-col items-center justify-center gap-4 bg-[#071925]/96 px-6 text-center backdrop-blur-md"
        >
          <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-amber-300/40 bg-amber-400/15 text-amber-300 shadow-lg">
            <Smartphone className="h-12 w-12 -rotate-45" aria-hidden="true" />
            <RotateCw className="absolute right-2 top-2 h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-2xl font-black text-white">Telefonunu Yatay Çevir</h2>
          <p className="max-w-xs text-sm font-medium text-sky-100/85">
            Korsan Adaları yatay ekran için tasarlandı. Telefonunu yan çevirdiğinde oyun devam eder.
          </p>
        </div>
      ) : null}
    </div>
  );
}
