'use client';

import {
  PIRATE_BUILDING_IDS,
  PIRATE_BUILDING_SPECS,
  PIRATE_EXPEDITION_SPECS,
  PIRATE_EXPEDITION_TIERS,
  PIRATE_HULL_IDS,
  PIRATE_HULL_SPECS,
  PIRATE_ISLANDS_DURATION_SPECS,
  PIRATE_MODULE_IDS,
  PIRATE_MODULE_SPECS,
  getPirateBuildingUpgradeCost,
  getPirateHullCost,
  getPirateModuleCost,
  getPirateSpyCostGold,
  getPirateWorkerRecruitCostGold,
  type PirateBuildingId,
  type PirateIslandsPrivateState,
  type PirateIslandsPublicState,
  type PirateResourceKind,
} from '@parti/shared';
import {
  Anchor,
  ArrowRightLeft,
  Check,
  Clock,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Eye,
  Hammer,
  HelpCircle,
  RotateCw,
  Shield,
  Ship,
  Skull,
  Smartphone,
  Trees,
  Users,
  Wrench,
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

type IslandTab = 'buildings' | 'workers' | 'expeditions';
type ShipyardTab = 'hull' | 'modules' | 'spy';

const PHASE_LABELS: Record<PirateIslandsPublicState['phase'], string> = {
  ISLAND: 'Ada Gelişimi',
  SHIPYARD: 'Tersane',
  BATTLE: 'Deniz Savaşı',
  FINISHED: 'Savaş Sonu',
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
  const [islandTab, setIslandTab] = useState<IslandTab>('buildings');
  const [shipyardTab, setShipyardTab] = useState<ShipyardTab>('hull');
  const [tradeGive, setTradeGive] = useState<PirateResourceKind>('wood');
  const [tradeReceive, setTradeReceive] = useState<PirateResourceKind>('gold');
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [mortarAimActive, setMortarAimActive] = useState(false);
  const [focusShipId, setFocusShipId] = useState<string | null>(null);
  const [showQuickGuide, setShowQuickGuide] = useState(false);

  const remainingMs = useServerCountdown(publicState.phaseRemainingMs, publicState.serverNowMs);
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

  const send = (action: unknown) => {
    onClearError?.();
    void onAction(action);
  };

  const assignWorkerDelta = (kind: PirateResourceKind, delta: number) => {
    if (!privateState) return;
    const w = privateState.workers;
    const next = { wood: w.wood, iron: w.iron, gold: w.gold };
    if (delta > 0) {
      const donor = (['gold', 'wood', 'iron'] as const).find((k) => k !== kind && next[k] > 0);
      if (!donor) return;
      next[kind] += 1;
      next[donor] -= 1;
    } else {
      if (next[kind] <= 0) return;
      const receiver = (['gold', 'wood', 'iron'] as const).find((k) => k !== kind);
      if (!receiver) return;
      next[kind] -= 1;
      next[receiver] += 1;
    }
    send({ type: 'ASSIGN_WORKERS', ...next });
  };

  return (
    <div className="relative flex h-[min(82dvh,640px)] min-h-[420px] w-full flex-col gap-2 overflow-hidden rounded-2xl border border-sky-400/25 bg-[#061829] p-2.5 text-white shadow-2xl">
      {/* Üst HUD Çubuğu */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0A2540]/90 px-3 py-1.5">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-extrabold text-amber-200">
            {PHASE_LABELS[publicState.phase]}
          </span>
          <span className="flex items-center gap-1 text-sm font-black tabular-nums text-white">
            <Clock className="h-4 w-4 text-sky-300" />
            {formatClock(Math.ceil((remainingMs ?? publicState.phaseRemainingMs) / 1000))}
          </span>
          <span className="hidden rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-sky-200 sm:inline">
            {modeSpec.label}
          </span>
        </div>

        {privateState ? (
          <div className="flex items-center gap-3 text-xs font-extrabold tabular-nums">
            <span className="flex items-center gap-1 text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {privateState.resources.gold}
              <span className="text-[10px] text-amber-200/70">
                +{privateState.ratesPerSec.gold}/s
              </span>
            </span>
            <span className="flex items-center gap-1 text-emerald-300">
              <Trees className="h-3.5 w-3.5" />
              {privateState.resources.wood}
              <span className="text-[10px] text-emerald-200/70">
                +{privateState.ratesPerSec.wood}/s
              </span>
            </span>
            <span className="flex items-center gap-1 text-slate-200">
              <Shield className="h-3.5 w-3.5" />
              {privateState.resources.iron}
              <span className="text-[10px] text-slate-300/70">
                +{privateState.ratesPerSec.iron}/s
              </span>
            </span>
          </div>
        ) : null}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowQuickGuide((v) => !v)}
            aria-label="Kısa rehber"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-sky-200 hover:bg-white/20"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
          {(publicState.phase === 'ISLAND' || publicState.phase === 'SHIPYARD') && myPublic ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => send({ type: 'TOGGLE_READY' })}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition ${
                myPublic.isReady
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                  : 'border border-amber-300/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              {myPublic.isReady ? 'Hazırsın' : 'Hazırım'}
            </button>
          ) : null}
        </div>
      </header>

      {showQuickGuide ? (
        <div className="rounded-xl border border-sky-400/30 bg-[#0A2540] px-3 py-2 text-[11px] text-sky-100">
          <strong className="text-amber-300">Kısa Rehber:</strong> 1) Ada’da işçi ve binalarla
          kaynak üret. 2) Tersane’de gövde + yuva seç, altınla rakipleri gözetle. 3) Deniz’de
          dokunarak yönlendir; yan toplar otomatik ateşler, havanı hedefleyip at, adaları siper al,
          arkadan vurarak x1.6 hasar ver!
        </div>
      ) : null}

      {actionError ? (
        <div className="flex items-center justify-between rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-100">
          <span>{actionError}</span>
          <button type="button" onClick={onClearError} className="underline">
            Kapat
          </button>
        </div>
      ) : null}

      {/* Ana Yatay Alan: Sol Canvas + Sağ Yönetim Paneli */}
      <div className="grid min-h-0 flex-1 grid-cols-12 gap-2.5">
        <div
          className={`relative min-h-0 ${
            publicState.phase === 'BATTLE' || publicState.phase === 'FINISHED'
              ? 'col-span-12'
              : 'col-span-7'
          }`}
        >
          <PirateIslandsCanvas
            publicState={publicState}
            privateState={privateState}
            currentPlayerId={currentPlayerId}
            mortarAimActive={mortarAimActive}
            focusShipId={focusShipId}
            onSeaTap={(wx, wy) => {
              if (isSpectator) return;
              if (mortarAimActive) {
                setMortarAimActive(false);
                send({ type: 'FIRE_MORTAR', x: wx, y: wy });
              } else {
                send({ type: 'STEER_SHIP', x: wx, y: wy });
              }
            }}
          />

          {publicState.phase === 'BATTLE' ? (
            <>
              {/* Sol Üst Mini Gemi Durumları */}
              <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                {publicState.ships.map((s) => (
                  <div
                    key={s.playerId}
                    className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold backdrop-blur-sm ${
                      s.alive
                        ? 'border-white/20 bg-slate-950/70 text-white'
                        : 'border-rose-500/30 bg-rose-950/60 text-rose-200/70 line-through'
                    }`}
                  >
                    {s.nickname}{' '}
                    {s.alive ? `${Math.round((s.hp / Math.max(1, s.maxHp)) * 100)}%` : 'Battı'}
                  </div>
                ))}
              </div>

              {/* İzleyici Bandı & Kamera Seçici */}
              {isSpectator ? (
                <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-rose-400/40 bg-slate-950/85 px-3 py-1.5 text-xs font-bold backdrop-blur-md">
                  <Skull className="h-4 w-4 text-rose-400" />
                  <span>Gemin Battı (İzleyici):</span>
                  {publicState.ships
                    .filter((s) => s.alive)
                    .map((s) => (
                      <button
                        key={s.playerId}
                        type="button"
                        onClick={() => setFocusShipId(s.playerId)}
                        className={`h-8 rounded-lg px-2 text-[11px] font-extrabold ${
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
                /* Sağ Alt Savaş Butonları */
                <div className="absolute bottom-3 right-3 flex items-center gap-2">
                  {myShip?.hasMortar ? (
                    <button
                      type="button"
                      disabled={myShip.mortarCooldownMs > 0}
                      onClick={() => setMortarAimActive((v) => !v)}
                      className={`inline-flex h-12 items-center gap-1.5 rounded-xl border px-4 text-xs font-black shadow-lg transition ${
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
                          ? 'Denize Dokun!'
                          : 'Havan At'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => send({ type: 'STOP_SHIP' })}
                    className="inline-flex h-12 items-center gap-1.5 rounded-xl border border-white/25 bg-slate-950/85 px-3.5 text-xs font-extrabold text-white shadow-lg"
                  >
                    <Anchor className="h-4 w-4 text-sky-300" />
                    Dur
                  </button>
                </div>
              )}
            </>
          ) : null}
        </div>

        {publicState.phase === 'ISLAND' && privateState ? (
          <aside className="col-span-5 flex min-h-0 flex-col gap-2 rounded-2xl border border-white/10 bg-[#0A2239]/95 p-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setIslandTab('buildings')}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
                  islandTab === 'buildings'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-sky-100'
                }`}
              >
                <Hammer className="mr-1 inline h-3.5 w-3.5" />
                Binalar
              </button>
              <button
                type="button"
                onClick={() => setIslandTab('workers')}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
                  islandTab === 'workers'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-sky-100'
                }`}
              >
                <Users className="mr-1 inline h-3.5 w-3.5" />
                İşçi ({privateState.workers.total}/{privateState.workers.max})
              </button>
              <button
                type="button"
                onClick={() => setIslandTab('expeditions')}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
                  islandTab === 'expeditions'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-sky-100'
                }`}
              >
                <Compass className="mr-1 inline h-3.5 w-3.5" />
                Sefer & Pazar
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {islandTab === 'buildings' ? (
                <div className="grid gap-1.5">
                  {PIRATE_BUILDING_IDS.map((bId: PirateBuildingId) => {
                    const spec = PIRATE_BUILDING_SPECS[bId];
                    const lv = privateState.buildings[bId];
                    const isMax = lv >= modeSpec.maxBuildingLevel;
                    const needsGovernor =
                      bId !== 'governor' && lv >= privateState.buildings.governor;
                    const isBuilding = privateState.activeUpgrade?.buildingId === bId;
                    const cost = isMax
                      ? null
                      : getPirateBuildingUpgradeCost(bId, lv + 1, publicState.durationMode);
                    const canPay =
                      cost !== null &&
                      privateState.resources.gold >= cost.gold &&
                      privateState.resources.wood >= cost.wood &&
                      privateState.resources.iron >= cost.iron;

                    return (
                      <div
                        key={bId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                            <span>{spec.name}</span>
                            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-200">
                              Sv {lv}/{modeSpec.maxBuildingLevel}
                            </span>
                          </div>
                          <p className="truncate text-[10px] text-sky-200/75">{spec.summary}</p>
                          {cost && !isMax ? (
                            <p className="mt-0.5 text-[10px] font-bold text-amber-200/90">
                              {cost.gold}A · {cost.wood}K · {cost.iron}D
                            </p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          disabled={
                            isActionPending ||
                            isMax ||
                            needsGovernor ||
                            Boolean(privateState.activeUpgrade) ||
                            !canPay
                          }
                          onClick={() => send({ type: 'UPGRADE_BUILDING', buildingId: bId })}
                          className="h-9 shrink-0 rounded-lg bg-amber-400 px-2.5 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                        >
                          {isBuilding
                            ? `${Math.ceil((privateState.activeUpgrade?.remainingMs ?? 0) / 1000)}s`
                            : isMax
                              ? 'Son'
                              : needsGovernor
                                ? 'Konak'
                                : 'Yükselt'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {islandTab === 'workers' ? (
                <div className="flex flex-col gap-2">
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
                    className="h-11 w-full rounded-xl bg-emerald-400 text-xs font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                  >
                    Yeni İşçi Al (
                    {getPirateWorkerRecruitCostGold(
                      privateState.workers.total,
                      publicState.durationMode,
                    )}{' '}
                    Altın)
                  </button>

                  {(['gold', 'wood', 'iron'] as const).map((res) => {
                    const labels = {
                      gold: 'Altın Madeni',
                      wood: 'Kereste Ormanı',
                      iron: 'Demir Ocağı',
                    };
                    return (
                      <div
                        key={res}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                      >
                        <span className="text-xs font-bold">{labels[res]}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => assignWorkerDelta(res, -1)}
                            className="h-8 w-8 rounded-lg bg-white/15 text-sm font-black"
                          >
                            -
                          </button>
                          <span className="w-6 text-center text-sm font-black tabular-nums">
                            {privateState.workers[res]}
                          </span>
                          <button
                            type="button"
                            onClick={() => assignWorkerDelta(res, 1)}
                            className="h-8 w-8 rounded-lg bg-amber-400 text-sm font-black text-slate-950"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {islandTab === 'expeditions' ? (
                <div className="flex flex-col gap-2">
                  {PIRATE_EXPEDITION_TIERS.map((tier) => {
                    const spec = PIRATE_EXPEDITION_SPECS[tier];
                    const goldCost = Math.round(spec.cost.gold * modeSpec.costScale);
                    const woodCost = Math.round(spec.cost.wood * modeSpec.costScale);
                    const ironCost = Math.round(spec.cost.iron * modeSpec.costScale);
                    const canStart =
                      !privateState.activeExpedition &&
                      privateState.resources.gold >= goldCost &&
                      privateState.resources.wood >= woodCost &&
                      privateState.resources.iron >= ironCost;
                    const isRunning = privateState.activeExpedition?.tier === tier;

                    return (
                      <div
                        key={tier}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-2.5 py-2"
                      >
                        <div>
                          <div className="text-xs font-extrabold">{spec.name}</div>
                          <div className="text-[10px] text-amber-200/80">
                            Maliyet: {goldCost}A · {woodCost}K · {ironCost}D | Moral +
                            {spec.bonusPct}%
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isActionPending || !canStart}
                          onClick={() => send({ type: 'START_EXPEDITION', tier })}
                          className="h-9 rounded-lg bg-sky-400 px-3 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                        >
                          {isRunning
                            ? `${Math.ceil((privateState.activeExpedition?.remainingMs ?? 0) / 1000)}s`
                            : 'Yolla'}
                        </button>
                      </div>
                    );
                  })}

                  <div className="mt-1 rounded-xl border border-white/10 bg-white/5 p-2.5">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold">
                      <ArrowRightLeft className="h-3.5 w-3.5 text-amber-300" />
                      Pazar Takası (50 birim)
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={tradeGive}
                        onChange={(e) => setTradeGive(e.target.value as PirateResourceKind)}
                        className="h-9 flex-1 rounded-lg bg-[#061829] px-2 text-xs font-bold"
                      >
                        <option value="wood">Kereste Ver</option>
                        <option value="iron">Demir Ver</option>
                        <option value="gold">Altın Ver</option>
                      </select>
                      <select
                        value={tradeReceive}
                        onChange={(e) => setTradeReceive(e.target.value as PirateResourceKind)}
                        className="h-9 flex-1 rounded-lg bg-[#061829] px-2 text-xs font-bold"
                      >
                        <option value="gold">Altın Al</option>
                        <option value="wood">Kereste Al</option>
                        <option value="iron">Demir Al</option>
                      </select>
                      <button
                        type="button"
                        disabled={
                          isActionPending ||
                          tradeGive === tradeReceive ||
                          privateState.resources[tradeGive] < 50
                        }
                        onClick={() =>
                          send({
                            type: 'TRADE_RESOURCE',
                            give: tradeGive,
                            receive: tradeReceive,
                            amount: 50,
                          })
                        }
                        className="h-9 rounded-lg bg-amber-400 px-3 text-xs font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                      >
                        Takas
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}

        {publicState.phase === 'SHIPYARD' && privateState ? (
          <aside className="col-span-5 flex min-h-0 flex-col gap-2 rounded-2xl border border-white/10 bg-[#0A2239]/95 p-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setShipyardTab('hull')}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
                  shipyardTab === 'hull'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-sky-100'
                }`}
              >
                <Ship className="mr-1 inline h-3.5 w-3.5" />
                Gövde
              </button>
              <button
                type="button"
                onClick={() => setShipyardTab('modules')}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
                  shipyardTab === 'modules'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-sky-100'
                }`}
              >
                <Wrench className="mr-1 inline h-3.5 w-3.5" />
                Yuva ({privateState.modules.length}/{privateState.shipStats.maxSlots})
              </button>
              <button
                type="button"
                onClick={() => setShipyardTab('spy')}
                className={`h-9 rounded-xl text-xs font-extrabold transition ${
                  shipyardTab === 'spy' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-sky-100'
                }`}
              >
                <Eye className="mr-1 inline h-3.5 w-3.5" />
                Gözetle
              </button>
            </div>

            {/* Canlı Gemi İstatistik Özeti */}
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-sky-400/20 bg-sky-500/10 px-2 py-1.5 text-center text-[10px] font-bold">
              <div>
                <div className="text-sky-200/70">Can</div>
                <div className="text-emerald-300">{privateState.shipStats.maxHp}</div>
              </div>
              <div>
                <div className="text-sky-200/70">Hız</div>
                <div className="text-sky-200">{privateState.shipStats.speed}</div>
              </div>
              <div>
                <div className="text-sky-200/70">Yan Top</div>
                <div className="text-amber-300">{privateState.shipStats.cannonDamage}</div>
              </div>
              <div>
                <div className="text-sky-200/70">Havan</div>
                <div className="text-rose-300">
                  {privateState.shipStats.hasMortar ? privateState.shipStats.mortarDamage : '—'}
                </div>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              {shipyardTab === 'hull' ? (
                <div className="flex flex-col gap-1.5">
                  {PIRATE_HULL_IDS.map((hullId) => {
                    const spec = PIRATE_HULL_SPECS[hullId];
                    const cost = getPirateHullCost(hullId, publicState.durationMode);
                    const isSelected = privateState.hullId === hullId;
                    return (
                      <div
                        key={hullId}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                          isSelected
                            ? 'border-amber-300 bg-amber-400/15'
                            : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white">
                            {spec.name}{' '}
                            {spec.bonusSlots > 0 ? (
                              <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] text-emerald-200">
                                +{spec.bonusSlots} Yuva
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[10px] text-sky-200/80">
                            Can {spec.baseHp} · Hız {spec.baseSpeed} · Zırh %{spec.baseArmorPct}
                          </div>
                          <div className="text-[10px] font-bold text-amber-200/90">
                            {cost.gold === 0 && cost.wood === 0
                              ? 'Ücretsiz'
                              : `${cost.gold}A · ${cost.wood}K · ${cost.iron}D`}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isActionPending || isSelected}
                          onClick={() => send({ type: 'SELECT_HULL', hullId })}
                          className="h-9 shrink-0 rounded-lg bg-amber-400 px-3 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/50"
                        >
                          {isSelected ? 'Seçili' : 'Seç'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {shipyardTab === 'modules' ? (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from({ length: privateState.shipStats.maxSlots }, (_, idx) => {
                      const equipped = privateState.modules[idx];
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isActionPending || !equipped}
                          onClick={() => send({ type: 'UNEQUIP_MODULE', slotIndex: idx })}
                          className={`h-9 min-w-[68px] flex-1 rounded-lg border px-2 text-[11px] font-extrabold transition ${
                            equipped
                              ? 'border-amber-300/60 bg-amber-400/20 text-amber-100 hover:bg-rose-500/25'
                              : 'border-dashed border-white/20 bg-white/5 text-white/40'
                          }`}
                          title={equipped ? 'Çıkarmak için dokun (%100 iade)' : 'Boş yuva'}
                        >
                          {equipped ? `${PIRATE_MODULE_SPECS[equipped].name} ✕` : `Yuva ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid gap-1.5">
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
                        <div
                          key={modId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold">{spec.name}</div>
                            <div className="truncate text-[10px] text-sky-200/80">
                              {spec.summary}
                            </div>
                            <div className="text-[10px] font-bold text-amber-200/90">
                              {cost.gold}A · {cost.wood}K · {cost.iron}D
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isActionPending || full || !canPay}
                            onClick={() => send({ type: 'EQUIP_MODULE', moduleId: modId })}
                            className="h-9 shrink-0 rounded-lg bg-emerald-400 px-3 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                          >
                            Tak
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {shipyardTab === 'spy' ? (
                <div className="flex flex-col gap-2">
                  {publicState.players
                    .filter((p) => p.id !== currentPlayerId)
                    .map((enemy) => {
                      const report = privateState.spyReports[enemy.id];
                      const spyCost = getPirateSpyCostGold(publicState.durationMode);
                      return (
                        <div
                          key={enemy.id}
                          className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-white/5 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-white">
                              {enemy.nickname}
                            </span>
                            <button
                              type="button"
                              disabled={isActionPending || privateState.resources.gold < spyCost}
                              onClick={() =>
                                send({ type: 'SPY_OPPONENT', targetPlayerId: enemy.id })
                              }
                              className="h-8 rounded-lg bg-sky-400 px-2.5 text-[11px] font-black text-slate-950 disabled:bg-white/10 disabled:text-white/40"
                            >
                              {report ? `Yenile (${spyCost}A)` : `Gözetle (${spyCost}A)`}
                            </button>
                          </div>
                          {report ? (
                            <div className="rounded-lg bg-[#061829] p-2 text-[10px] text-sky-100">
                              <div className="font-extrabold text-amber-300">
                                {PIRATE_HULL_SPECS[report.hullId].name} · Can {report.stats.maxHp} ·
                                Top {report.stats.cannonDamage}
                                {report.stats.hasMortar
                                  ? ` · Havan ${report.stats.mortarDamage}`
                                  : ''}
                              </div>
                              <div className="mt-0.5 text-sky-200/80">
                                Donanım:{' '}
                                {report.modules.length > 0
                                  ? report.modules
                                      .map((m) => PIRATE_MODULE_SPECS[m].name)
                                      .join(', ')
                                  : 'Yok'}
                              </div>
                            </div>
                          ) : (
                            <div className="text-[10px] text-sky-200/60">Henüz gözetlenmedi.</div>
                          )}
                        </div>
                      );
                    })}
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>

      {publicState.phase === 'FINISHED' ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-[#061829]/95 p-4 text-center backdrop-blur-sm">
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
