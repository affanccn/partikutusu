'use client';

import {
  KINGDOM_WAR_MAX_POPULATION,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_TOWN_HALL_MAX_LEVEL,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_UNIT_TYPES,
  type KingdomWarFactionColor,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type KingdomWarUnitType,
  type KingdomWarVillagerTask,
} from '@parti/shared';
import {
  ArrowUpCircle,
  Clock,
  Coins,
  Crown,
  HelpCircle,
  LocateFixed,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Share,
  Shield,
  Smartphone,
  Swords,
  Target,
  Trees,
  UserPlus,
  Users,
  Wheat,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type PhaserType from 'phaser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, useServerCountdown } from './partyGameUi';
import type { KingdomWarSceneHandle } from './kingdomWar/KingdomWarScene';

interface KingdomWarViewProps {
  publicState: KingdomWarPublicState;
  privateState: KingdomWarPrivateState | null;
  currentPlayerId: string;
  isHost: boolean;
  isActionPending: boolean;
  actionError?: string | null;
  onClearError?: () => void;
  onAction: (action: unknown) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
}

const FACTION_META: Record<
  KingdomWarFactionColor,
  { label: string; dotClass: string; badgeClass: string }
> = {
  blue: {
    label: 'Mavi Krallık',
    dotClass: 'bg-sky-400',
    badgeClass: 'border-sky-400/40 bg-sky-500/20 text-sky-200',
  },
  red: {
    label: 'Kızıl Krallık',
    dotClass: 'bg-rose-400',
    badgeClass: 'border-rose-400/40 bg-rose-500/20 text-rose-200',
  },
  yellow: {
    label: 'Altın Krallık',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-400/40 bg-amber-500/20 text-amber-200',
  },
  purple: {
    label: 'Mor Krallık',
    dotClass: 'bg-violet-400',
    badgeClass: 'border-violet-400/40 bg-violet-500/20 text-violet-200',
  },
};

const TASK_BUTTONS: ReadonlyArray<{
  task: Exclude<KingdomWarVillagerTask, 'idle'>;
  label: string;
  rateLabel: string;
  accentClass: string;
  icon: 'wood' | 'gold' | 'food';
}> = [
  {
    task: 'wood',
    label: 'Odun',
    rateLabel: '30/dk',
    accentClass: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
    icon: 'wood',
  },
  {
    task: 'gold',
    label: 'Altın',
    rateLabel: '24/dk',
    accentClass: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
    icon: 'gold',
  },
  {
    task: 'food',
    label: 'Yiyecek',
    rateLabel: '36/dk',
    accentClass: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
    icon: 'food',
  },
];

function TaskIcon({ kind, className = 'h-4 w-4' }: { kind: string; className?: string }) {
  if (kind === 'wood') return <Trees className={className} aria-hidden="true" />;
  if (kind === 'gold') return <Coins className={className} aria-hidden="true" />;
  return <Wheat className={className} aria-hidden="true" />;
}

function UnitIcon({
  unitType,
  className = 'h-4 w-4',
}: {
  unitType: KingdomWarUnitType;
  className?: string;
}) {
  if (unitType === 'infantry') return <Swords className={className} aria-hidden="true" />;
  if (unitType === 'archer') return <Target className={className} aria-hidden="true" />;
  return <Shield className={className} aria-hidden="true" />;
}

const IOS_A2HS_HINT_STORAGE_KEY = 'parti:kw-ios-a2hs-hint:v1';

interface FullscreenElementWithWebkit extends HTMLDivElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface DocumentWithWebkitFullscreen extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

function isIPhoneBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPod/i.test(navigator.userAgent);
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(nav.standalone) ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches)
  );
}

function supportsNativeFullscreen(el: FullscreenElementWithWebkit | null): boolean {
  if (!el || typeof document === 'undefined' || isIPhoneBrowser()) return false;
  if (document.fullscreenEnabled === false) return false;
  return (
    typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'
  );
}

export function KingdomWarView({
  publicState,
  privateState,
  currentPlayerId,
  isHost,
  isActionPending,
  actionError,
  onClearError,
  onAction,
  onReturnToLobby,
}: KingdomWarViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sceneHandleRef = useRef<KingdomWarSceneHandle | null>(null);
  const latestPrivateRef = useRef<KingdomWarPrivateState | null>(privateState);
  const onActionRef = useRef(onAction);

  const [sceneReady, setSceneReady] = useState(false);
  const [selectedVillagerId, setSelectedVillagerId] = useState<string | null>(null);
  const [isBarracksOpen, setIsBarracksOpen] = useState(false);
  const [isTownHallOpen, setIsTownHallOpen] = useState(false);
  const [hasOpenedBuildingOnce, setHasOpenedBuildingOnce] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [showIosA2hsHint, setShowIosA2hsHint] = useState(false);
  const [showQuickHelp, setShowQuickHelp] = useState(false);

  latestPrivateRef.current = privateState;
  onActionRef.current = onAction;

  const isPreparation = publicState.phase === 'PREPARATION';
  const factionColor = privateState?.factionColor ?? 'blue';
  const isAnyFullscreen = isNativeFullscreen || isPseudoFullscreen;

  // Mobilde oyun açılınca doğrudan tam ekran (sahte tam ekran) moduna geç; iPhone'da 1 kez A2HS ipucu göster
  useEffect(() => {
    if (!isPreparation || typeof window === 'undefined') return;
    if (window.innerWidth < 1024) {
      setIsPseudoFullscreen(true);
    }
    if (isIPhoneBrowser() && !isStandalonePwa()) {
      try {
        if (!window.localStorage.getItem(IOS_A2HS_HINT_STORAGE_KEY)) {
          setShowIosA2hsHint(true);
        }
      } catch {
        setShowIosA2hsHint(true);
      }
    }
  }, [isPreparation]);

  // Mobil dikey ekran algılama
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setIsPortraitMobile(h > w && w < 900);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  // Yerel tam ekran durumu dinleyicisi (standart + webkit)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const doc = document as DocumentWithWebkitFullscreen;
    const onFsChange = () => {
      const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsNativeFullscreen(active);
      if (active) {
        setIsPseudoFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // Sahte tam ekran (veya yerel tam ekran) aktifken site başlığı/kartları gizle, ESC ile çıkılabilsin
  useEffect(() => {
    if (!isPreparation || !isAnyFullscreen || typeof document === 'undefined') return;
    document.documentElement.classList.add('kw-pseudo-fullscreen');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isPseudoFullscreen) {
        setIsPseudoFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.classList.remove('kw-pseudo-fullscreen');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isPreparation, isAnyFullscreen, isPseudoFullscreen]);

  // Phaser 3'ü yalnızca bu oyun açıldığında dinamik olarak yükle
  useEffect(() => {
    if (!isPreparation) {
      sceneHandleRef.current = null;
      setSceneReady(false);
      return;
    }
    const container = canvasHostRef.current;
    if (!container) return;

    let cancelled = false;
    let phaserGame: PhaserType.Game | null = null;

    async function mountPhaser() {
      const [phaserMod, sceneMod] = await Promise.all([
        import('phaser'),
        import('./kingdomWar/KingdomWarScene'),
      ]);
      if (cancelled || !container) return;

      const Phaser = phaserMod.default ?? phaserMod;
      const SceneClass = sceneMod.createKingdomWarSceneClass(
        Phaser,
        {
          factionColor,
          getInitialState: () => latestPrivateRef.current,
          onSelectVillager: (id) => {
            setSelectedVillagerId(id);
            if (id) {
              setIsBarracksOpen(false);
              setIsTownHallOpen(false);
            }
          },
          onAssignVillager: (villagerId, task, nodeId) => {
            void onActionRef.current({
              type: 'ASSIGN_VILLAGER',
              villagerId,
              task,
              nodeId,
            });
          },
          onOpenBarracks: () => {
            setSelectedVillagerId(null);
            setShowQuickHelp(false);
            setIsTownHallOpen(false);
            setIsBarracksOpen(true);
            setHasOpenedBuildingOnce(true);
          },
          onOpenTownHall: () => {
            setSelectedVillagerId(null);
            setShowQuickHelp(false);
            setIsBarracksOpen(false);
            setIsTownHallOpen(true);
            setHasOpenedBuildingOnce(true);
          },
          onReady: () => {
            if (!cancelled) {
              setSceneReady(true);
            }
          },
        },
        (handle) => {
          sceneHandleRef.current = handle;
          if (latestPrivateRef.current) {
            handle.syncState(latestPrivateRef.current);
          }
        },
      );

      phaserGame = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container,
        width: container.clientWidth || window.innerWidth,
        height: container.clientHeight || window.innerHeight,
        backgroundColor: '#1b6d85',
        pixelArt: true,
        roundPixels: true,
        antialias: false,
        input: {
          activePointers: 3,
        },
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        fps: {
          target: 60,
          smoothStep: true,
        },
        scene: [SceneClass],
      });
    }

    void mountPhaser();

    return () => {
      cancelled = true;
      sceneHandleRef.current = null;
      setSceneReady(false);
      if (phaserGame) {
        phaserGame.destroy(true);
        phaserGame = null;
      }
    };
  }, [isPreparation, factionColor]);

  // Tam ekran geçişinde Phaser tuvalini yeni boyutlara anında uyarla
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isAnyFullscreen]);

  // Sunucudan gelen yeni privateState'i Phaser sahnesine aktar
  useEffect(() => {
    if (privateState && sceneHandleRef.current) {
      sceneHandleRef.current.syncState(privateState);
    }
  }, [privateState]);

  const handleClearSelection = useCallback(() => {
    setSelectedVillagerId(null);
    sceneHandleRef.current?.setSelectedVillager(null);
  }, []);

  const handleDismissIosA2hsHint = useCallback(() => {
    setShowIosA2hsHint(false);
    try {
      window.localStorage.setItem(IOS_A2HS_HINT_STORAGE_KEY, '1');
    } catch {
      // gizli modda localStorage erişilemeyebilir
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const doc = document as DocumentWithWebkitFullscreen;
    const el = shellRef.current as FullscreenElementWithWebkit | null;

    // 1. Yerel tam ekrandan çık
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } catch (err) {
        console.error('[KingdomWar] Tam ekrandan çıkılamadı:', err);
      } finally {
        setIsNativeFullscreen(false);
        setIsPseudoFullscreen(false);
      }
      return;
    }

    // 2. Sahte tam ekrandan çık
    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      return;
    }

    // 3. Destekleniyorsa yerel requestFullscreen kullan (Android, iPad, PC)
    if (supportsNativeFullscreen(el)) {
      try {
        if (el?.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el?.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
        return;
      } catch (err) {
        console.error('[KingdomWar] requestFullscreen başarısız oldu, yedek moda geçiliyor:', err);
      }
    }

    // 4. Desteklenmiyorsa (iPhone) veya hata olursa sahte tam ekrana geç
    setIsPseudoFullscreen(true);
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 1);
    }
  }, [isPseudoFullscreen]);

  const handleAdjustTask = useCallback(
    (task: Exclude<KingdomWarVillagerTask, 'idle'>, delta: 1 | -1) => {
      void onAction({ type: 'ADJUST_TASK', task, delta });
    },
    [onAction],
  );

  const handleQuickAssignSelected = useCallback(
    (task: KingdomWarVillagerTask) => {
      if (!selectedVillagerId) return;
      void onAction({
        type: 'ASSIGN_VILLAGER',
        villagerId: selectedVillagerId,
        task,
      });
    },
    [onAction, selectedVillagerId],
  );

  const handleTrainVillager = useCallback(() => {
    void onAction({ type: 'TRAIN_VILLAGER' });
  }, [onAction]);

  const handleCancelTrain = useCallback(
    (itemId?: string) => {
      void onAction({ type: 'CANCEL_TRAIN', itemId });
    },
    [onAction],
  );

  const handleUpgradeTownHall = useCallback(() => {
    void onAction({ type: 'UPGRADE_TOWN_HALL' });
  }, [onAction]);

  const handleCancelTownHallUpgrade = useCallback(() => {
    void onAction({ type: 'CANCEL_TOWN_HALL_UPGRADE' });
  }, [onAction]);

  const handleTrainUnit = useCallback(
    (unitType: KingdomWarUnitType) => {
      void onAction({ type: 'TRAIN_UNIT', unitType });
    },
    [onAction],
  );

  const handleCancelUnitTrain = useCallback(
    (itemId?: string) => {
      void onAction({ type: 'CANCEL_UNIT_TRAIN', itemId });
    },
    [onAction],
  );

  // HAZIRLIK SONU — ÖZET VE SKOR TABLOSU
  if (publicState.phase === 'GAME_OVER') {
    const summary = publicState.finalSummary ?? [];
    const winnerSet = new Set(publicState.winnerIds);

    return (
      <div className="flex flex-col gap-4 pb-8">
        <section className="party-card flex flex-col items-center gap-2 border-amber-400/35 bg-gradient-to-b from-amber-500/15 to-[#120e2e]/95 p-5 text-center">
          <Crown className="h-9 w-9 text-amber-300" aria-hidden="true" />
          <h2 className="font-display text-2xl font-black text-white">
            Krallıkların Savaşı — Hazırlık Tamamlandı!
          </h2>
          {publicState.statusMessage ? (
            <p className="max-w-lg text-sm font-medium text-amber-100/90">
              {publicState.statusMessage}
            </p>
          ) : null}
        </section>

        <section className="party-card flex flex-col gap-2.5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-300">
            <span>Krallık Sıralaması</span>
            <span>Puan = Kaynaklar + Köylü + Ordu Gücü</span>
          </div>
          <div className="flex flex-col gap-2">
            {summary.map((row, index) => {
              const faction = FACTION_META[row.factionColor];
              const isWinner = winnerSet.has(row.playerId);
              const isSelf = row.playerId === currentPlayerId;

              return (
                <div
                  key={row.playerId}
                  className={`flex flex-col gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center sm:justify-between ${
                    isWinner ? 'border-amber-400/60 bg-amber-500/15' : 'border-white/15 bg-white/5'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 font-display text-sm font-black text-amber-200">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <PlayerBadge
                        playerId={row.playerId}
                        nickname={row.nickname}
                        isSelf={isSelf}
                        size="sm"
                        subtitle={`${faction.label} · Yönetim Sv.${row.townHallLevel}`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold sm:justify-end">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-emerald-200">
                      <Trees className="h-3.5 w-3.5" aria-hidden="true" />
                      {row.wood}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-amber-200">
                      <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                      {row.gold}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-1 text-rose-200">
                      <Wheat className="h-3.5 w-3.5" aria-hidden="true" />
                      {row.food}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1 text-sky-200"
                      title="Köylü sayısı"
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      {row.villagerCount}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-500/20 px-2 py-1 text-violet-200"
                      title={`Piyade: ${row.unitCounts.infantry}, Okçu: ${row.unitCounts.archer}, Mızraklı: ${row.unitCounts.lancer}`}
                    >
                      <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                      {row.soldierCount}
                    </span>
                    <span className="rounded-lg bg-white/15 px-2.5 py-1 font-black text-white">
                      {row.score} puan
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {isHost ? (
          <button
            type="button"
            disabled={isActionPending}
            onClick={() => void onReturnToLobby()}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 font-display text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Lobiye Dön
          </button>
        ) : (
          <p className="text-center text-xs font-semibold text-slate-300">
            Host lobiye döndüğünde yeni oyuna geçebilirsin.
          </p>
        )}
      </div>
    );
  }

  // HAZIRLIK FAZI — TAM EKRAN (100dvh, safe-area) PHASER 3 HARİTASI
  const resources = privateState?.resources ?? { wood: 0, gold: 0, food: 0 };
  const rates = privateState?.ratesPerMin ?? { wood: 0, gold: 0, food: 0 };
  const taskCounts = privateState?.taskCounts ?? {
    idle: 0,
    wood: 0,
    gold: 0,
    food: 0,
  };
  const unitCounts = privateState?.unitCounts ?? { infantry: 0, archer: 0, lancer: 0 };
  const townHallLevel = privateState?.townHallLevel ?? 1;
  const gatherBonusPct = privateState?.gatherBonusPct ?? 0;
  const townHallUpgrade = privateState?.townHallUpgrade ?? null;
  const upgradePct = townHallUpgrade
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((townHallUpgrade.totalMs - townHallUpgrade.remainingMs) / townHallUpgrade.totalMs) *
              100,
          ),
        ),
      )
    : 0;
  const upgradeSecLeft = townHallUpgrade ? Math.ceil(townHallUpgrade.remainingMs / 1000) : 0;
  const nextTownHallSpec =
    townHallLevel < KINGDOM_WAR_TOWN_HALL_MAX_LEVEL
      ? KINGDOM_WAR_TOWN_HALL_LEVELS[(townHallLevel + 1) as 2 | 3]
      : null;
  const canUpgradeTownHall =
    privateState !== null &&
    nextTownHallSpec !== null &&
    townHallUpgrade === null &&
    resources.wood >= nextTownHallSpec.upgradeWoodCost &&
    resources.gold >= nextTownHallSpec.upgradeGoldCost &&
    !isActionPending;
  const population = privateState?.population ?? {
    used: 0,
    max: KINGDOM_WAR_MAX_POPULATION,
    villagers: 0,
    soldiers: 0,
    queued: 0,
  };
  const queue = privateState?.trainingQueue ?? [];
  const headTrain = queue[0] ?? null;
  const trainPct = headTrain
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(((headTrain.totalMs - headTrain.remainingMs) / headTrain.totalMs) * 100),
        ),
      )
    : 0;
  const trainSecLeft = headTrain ? Math.ceil(headTrain.remainingMs / 1000) : 0;

  const barracksQueue = privateState?.barracksQueue ?? [];
  const headBarracks = barracksQueue[0] ?? null;
  const barracksPct = headBarracks
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((headBarracks.totalMs - headBarracks.remainingMs) / headBarracks.totalMs) * 100,
          ),
        ),
      )
    : 0;
  const barracksSecLeft = headBarracks ? Math.ceil(headBarracks.remainingMs / 1000) : 0;

  const hasPopRoom = population.used < population.max;
  const canTrainVillager =
    privateState !== null &&
    hasPopRoom &&
    resources.food >= privateState.villagerCostFood &&
    queue.length < privateState.maxTrainQueue;

  const safeRemainingMs = remainingMs ?? 0;
  const isLowTime = safeRemainingMs <= 30_000;
  const factionInfo = FACTION_META[factionColor];
  const selectedVillager = selectedVillagerId
    ? (privateState?.villagers.find((v) => v.id === selectedVillagerId) ?? null)
    : null;

  return (
    <div
      ref={shellRef}
      style={
        isAnyFullscreen
          ? {
              paddingTop: 'env(safe-area-inset-top)',
              paddingBottom: 'env(safe-area-inset-bottom)',
              paddingLeft: 'env(safe-area-inset-left)',
              paddingRight: 'env(safe-area-inset-right)',
            }
          : undefined
      }
      className={
        isAnyFullscreen
          ? 'fixed inset-0 z-[100] flex h-[100dvh] w-screen flex-col overflow-hidden overscroll-none bg-[#0b2333] text-white select-none'
          : 'relative flex h-[min(78dvh,720px)] min-h-[340px] w-full flex-col overflow-hidden rounded-2xl border border-amber-300/30 bg-[#0b2333] text-white shadow-2xl select-none'
      }
    >
      {/* ÜST İNCE KAYNAK ÇUBUĞU */}
      <header className="z-20 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-amber-300/20 bg-slate-950/88 px-2.5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
          <span
            className={`hidden items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold md:inline-flex ${factionInfo.badgeClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${factionInfo.dotClass}`} />
            {factionInfo.label}
          </span>

          <div
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/12 px-2 py-0.5 text-xs font-black text-emerald-200"
            title="Odun ve dakikalık üretim"
          >
            <Trees className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            <span>{resources.wood}</span>
            <span className="text-[10px] font-semibold text-emerald-300/80">+{rates.wood}/dk</span>
          </div>

          <div
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-xs font-black text-amber-200"
            title="Altın ve dakikalık üretim"
          >
            <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{resources.gold}</span>
            <span className="text-[10px] font-semibold text-amber-300/80">+{rates.gold}/dk</span>
          </div>

          <div
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/25 bg-rose-500/12 px-2 py-0.5 text-xs font-black text-rose-200"
            title="Yiyecek ve dakikalık üretim"
          >
            <Wheat className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
            <span>{resources.food}</span>
            <span className="text-[10px] font-semibold text-rose-300/80">+{rates.food}/dk</span>
          </div>

          <div
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 text-xs font-black text-sky-200"
            title={`Nüfus: ${population.villagers} köylü, ${population.soldiers} asker, ${population.queued} eğitimde`}
          >
            <Users className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>
              {population.used}/{population.max}
            </span>
            {gatherBonusPct > 0 ? (
              <span
                className="rounded bg-emerald-400/25 px-1 text-[10px] font-black text-emerald-200"
                title={`Yönetim Binası Sv.${townHallLevel} toplama bonusu`}
              >
                +{gatherBonusPct}%
              </span>
            ) : null}
            {population.soldiers > 0 ? (
              <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/35 px-1 text-[10px] font-black text-violet-100">
                <Swords className="h-2.5 w-2.5" aria-hidden="true" />
                {population.soldiers}
              </span>
            ) : null}
            {taskCounts.idle > 0 ? (
              <span className="rounded bg-amber-400 px-1 text-[10px] font-black text-slate-950">
                {taskCounts.idle} boşta
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-xs font-black ${
              isLowTime
                ? 'animate-pulse border-rose-400/60 bg-rose-500/25 text-rose-100'
                : 'border-white/20 bg-white/10 text-white'
            }`}
            aria-label="Hazırlık kalan süresi"
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formatClock(safeRemainingMs)}</span>
          </div>

          <button
            type="button"
            onClick={() => sceneHandleRef.current?.centerOnCastle()}
            aria-label="Kamerayı kaleye ortala"
            title="Kaleye Ortala"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 hover:bg-white/20"
          >
            <LocateFixed className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowQuickHelp((prev) => !prev)}
            aria-label="Kısa yardım"
            title="Kısa Yardım"
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
              showQuickHelp
                ? 'border-amber-300/60 bg-amber-400/25 text-amber-100'
                : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
            }`}
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-label={isAnyFullscreen ? 'Tam ekrandan çık' : 'Tam ekran yap'}
            title={isAnyFullscreen ? 'Tam Ekrandan Çık' : 'Tam Ekran'}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold transition ${
              isAnyFullscreen
                ? 'border-amber-300/60 bg-amber-400/20 text-amber-100 hover:bg-amber-400/30'
                : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
            }`}
          >
            {isAnyFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Çıkış</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Tam Ekran</span>
              </>
            )}
          </button>

          {isHost ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() => void onReturnToLobby()}
              aria-label="Oyunu bitirip lobiye dön"
              title="Lobiye Dön"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/35 bg-rose-500/15 text-rose-200 hover:bg-rose-500/30 disabled:opacity-45"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </header>

      {/* HARİTA ALANI (EKRANIN ÇOĞUNU KAPLAR) */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <div
          ref={canvasHostRef}
          className="h-full w-full touch-none"
          aria-label="Krallık haritası"
        />

        {/* Harita yüklenirken sade gösterge */}
        {!sceneReady ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0d3b52]/90">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-300 border-t-transparent" />
            <p className="text-sm font-bold text-amber-100">Krallık haritası yükleniyor…</p>
          </div>
        ) : null}

        {/* İlk kez bina ipucu (Yönetim Binası veya Kışlaya dokununca otomatik kaybolur) */}
        {sceneReady &&
        !hasOpenedBuildingOnce &&
        !isBarracksOpen &&
        !isTownHallOpen &&
        !showQuickHelp ? (
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-xl border border-amber-300/35 bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow backdrop-blur">
            Binalara dokun: 👑 Yönetim Binası (yükselt) · ⚔️ Kışla (asker eğit)
          </div>
        ) : null}

        {/* Sağ üst kompakt yakınlaştırma tuşları */}
        <div className="pointer-events-auto absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.adjustZoom(0.2)}
            aria-label="Haritayı yakınlaştır"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white shadow backdrop-blur hover:bg-slate-900"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => sceneHandleRef.current?.adjustZoom(-0.2)}
            aria-label="Haritayı uzaklaştır"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white shadow backdrop-blur hover:bg-slate-900"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
        </div>

        {/* Yönetim Binası yükseltmesi devam ederken panel kapalıysa ufak durum rozeti */}
        {townHallUpgrade && !isTownHallOpen ? (
          <button
            type="button"
            onClick={() => {
              setSelectedVillagerId(null);
              setIsBarracksOpen(false);
              setIsTownHallOpen(true);
              setHasOpenedBuildingOnce(true);
            }}
            className="absolute bottom-2.5 left-2.5 z-10 flex items-center gap-2 overflow-hidden rounded-xl border border-emerald-400/50 bg-slate-950/88 px-3 py-1.5 text-xs font-bold text-emerald-100 shadow-lg backdrop-blur"
          >
            <span
              style={{ width: `${upgradePct}%` }}
              className="pointer-events-none absolute inset-y-0 left-0 bg-emerald-400/25"
            />
            <ArrowUpCircle className="relative h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
            <span className="relative">
              Yönetim Sv.{townHallUpgrade.targetLevel} · {upgradeSecLeft}s
            </span>
          </button>
        ) : null}

        {/* Kışlada aktif üretim varken panel kapalıysa ufak durum rozeti (dokununca panel açılır) */}
        {headBarracks && !isBarracksOpen ? (
          <button
            type="button"
            onClick={() => {
              setSelectedVillagerId(null);
              setIsTownHallOpen(false);
              setIsBarracksOpen(true);
              setHasOpenedBuildingOnce(true);
            }}
            className="absolute right-2.5 bottom-2.5 z-10 flex items-center gap-2 overflow-hidden rounded-xl border border-amber-300/45 bg-slate-950/88 px-3 py-1.5 text-xs font-bold text-amber-100 shadow-lg backdrop-blur"
          >
            <span
              style={{ width: `${barracksPct}%` }}
              className="pointer-events-none absolute inset-y-0 left-0 bg-amber-400/20"
            />
            <UnitIcon
              unitType={headBarracks.unitType}
              className="relative h-3.5 w-3.5 text-amber-300"
            />
            <span className="relative">
              {KINGDOM_WAR_UNIT_SPECS[headBarracks.unitType].name} · {barracksSecLeft}s
            </span>
            {barracksQueue.length > 1 ? (
              <span className="relative rounded bg-amber-400/25 px-1.5 text-[10px] font-black text-amber-200">
                ×{barracksQueue.length}
              </span>
            ) : null}
          </button>
        ) : null}

        {/* iPhone tek seferlik "Ana Ekrana Ekle" gerçek tam ekran ipucu */}
        {showIosA2hsHint ? (
          <div
            role="status"
            className="absolute top-2.5 left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-sky-300/50 bg-slate-950/92 px-3 py-1.5 text-[11px] font-bold text-sky-100 shadow-lg backdrop-blur"
          >
            <Share className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
            <span>Gerçek tam ekran için Paylaş &gt; Ana Ekrana Ekle</span>
            <button
              type="button"
              onClick={handleDismissIosA2hsHint}
              aria-label="İpucunu kapat"
              className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-black text-white hover:bg-white/20"
            >
              Tamam
            </button>
          </div>
        ) : null}

        {/* Hata bildirimi */}
        {actionError ? (
          <div
            role="alert"
            className="absolute top-2.5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-950/92 px-3 py-1.5 text-xs font-bold text-rose-100 shadow-lg backdrop-blur"
          >
            <span>{actionError}</span>
            {onClearError ? (
              <button
                type="button"
                onClick={onClearError}
                aria-label="Hatayı kapat"
                className="rounded p-0.5 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Kısa yardım kartı */}
        {showQuickHelp ? (
          <div className="absolute top-2.5 left-2.5 z-20 max-w-xs rounded-2xl border border-amber-300/35 bg-slate-950/92 p-3 text-xs text-slate-200 shadow-xl backdrop-blur">
            <div className="mb-1 flex items-center justify-between font-bold text-amber-200">
              <span>Nasıl Oynanır?</span>
              <button
                type="button"
                onClick={() => setShowQuickHelp(false)}
                aria-label="Yardımı kapat"
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
              <li>Tek parmakla haritayı kaydır, iki parmakla yakınlaştır.</li>
              <li>Alttan veya köylü + kaynağa dokunarak odun, altın ve yiyecek topla.</li>
              <li>
                👑 Yönetim Binasına dokun: köylü eğit veya Sv.2 (40 nüfus, +%10) / Sv.3 (50 nüfus,
                +%20) yükselt.
              </li>
              <li>⚔️ Kışlaya dokun: Piyade, Okçu ve Mızraklı üret.</li>
            </ul>
          </div>
        ) : null}

        {/* YÖNETİM BİNASI PANELİ (Yönetim Binasına dokununca açılır) */}
        {isTownHallOpen ? (
          <div className="absolute inset-0 z-20 flex items-center justify-start bg-slate-950/35 p-2 sm:p-3">
            <button
              type="button"
              aria-label="Yönetim Binası panelini kapat"
              onClick={() => setIsTownHallOpen(false)}
              className="absolute inset-0 cursor-default"
            />
            <section
              role="dialog"
              aria-label="Yönetim Binası yönetimi"
              className="relative z-10 flex max-h-full w-full max-w-sm flex-col gap-2.5 overflow-y-auto rounded-2xl border border-amber-300/45 bg-slate-950/94 p-3 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <h2 className="font-display text-sm font-black text-white">
                    Yönetim Binası · Sv.{townHallLevel}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                    Nüfus {population.used}/{population.max}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsTownHallOpen(false)}
                    aria-label="Yönetim Binası panelini kapat"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Köylü Eğitimi */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <UserPlus className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span className="text-xs font-black text-white">Köylü Eğit</span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                      {population.villagers} köylü
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-rose-200">
                    {privateState?.villagerCostFood ?? 50} yiyecek · 10 sn
                  </span>
                </div>
                <button
                  type="button"
                  disabled={!canTrainVillager || isActionPending}
                  onClick={handleTrainVillager}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-xs font-black text-slate-950 shadow transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                >
                  Eğit
                </button>
              </div>

              {/* Köylü Kuyruğu & İptal */}
              {queue.length > 0 ? (
                <div className="flex flex-col gap-1 rounded-xl border border-amber-300/25 bg-amber-500/10 p-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-100">
                    <span>
                      Köylü Kuyruğu ({queue.length}/{privateState?.maxTrainQueue ?? 5})
                    </span>
                    <span className="text-[10px] text-amber-200/80">İptalde +50 yiyecek</span>
                  </div>
                  {queue.map((item, idx) => {
                    const isHead = idx === 0;
                    const secLeft = Math.ceil(item.remainingMs / 1000);
                    return (
                      <div
                        key={item.id}
                        className="relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-white/12 bg-slate-950/75 px-2.5 py-1.5 text-xs"
                      >
                        {isHead ? (
                          <span
                            style={{ width: `${trainPct}%` }}
                            className="pointer-events-none absolute inset-y-0 left-0 bg-amber-400/25 transition-[width] duration-300"
                          />
                        ) : null}
                        <span className="relative font-bold text-white">
                          Köylü ·{' '}
                          <span className="text-amber-200">
                            {isHead ? `${secLeft} sn` : 'Sırada'}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={isActionPending}
                          onClick={() => handleCancelTrain(item.id)}
                          aria-label="Köylü eğitimini iptal et"
                          className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/35"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {/* Bina Seviye Yükseltme */}
              {townHallUpgrade ? (
                <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/12 p-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-emerald-100">
                    <span className="inline-flex items-center gap-1.5">
                      <ArrowUpCircle className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      Sv.{townHallUpgrade.targetLevel} Yükseltiliyor…
                    </span>
                    <span className="font-mono">{upgradeSecLeft} sn</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      style={{ width: `${upgradePct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-[width] duration-300"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={handleCancelTownHallUpgrade}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 text-xs font-extrabold text-rose-100 hover:bg-rose-500/35"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    İptal Et (+{townHallUpgrade.woodCost} odun, +{townHallUpgrade.goldCost} altın)
                  </button>
                </div>
              ) : nextTownHallSpec ? (
                <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-100">
                      <ArrowUpCircle className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      Seviye {nextTownHallSpec.level} Yükseltmesi
                    </span>
                    <span className="text-[11px] font-bold text-slate-300">
                      {Math.round(nextTownHallSpec.upgradeMs / 1000)} sn
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-emerald-200/90">
                    Nüfus sınırı {population.max} → {nextTownHallSpec.maxPopulation} · Toplama +%
                    {nextTownHallSpec.gatherBonusPct}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                      <span
                        className={
                          resources.wood >= nextTownHallSpec.upgradeWoodCost
                            ? 'text-emerald-200'
                            : 'text-rose-400'
                        }
                      >
                        {nextTownHallSpec.upgradeWoodCost} odun
                      </span>
                      <span
                        className={
                          resources.gold >= nextTownHallSpec.upgradeGoldCost
                            ? 'text-amber-200'
                            : 'text-rose-400'
                        }
                      >
                        {nextTownHallSpec.upgradeGoldCost} altın
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!canUpgradeTownHall}
                      onClick={handleUpgradeTownHall}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3.5 text-xs font-black text-slate-950 shadow transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                    >
                      Sv.{nextTownHallSpec.level}&apos;e Yükselt
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-300/35 bg-amber-500/15 px-3 py-2 text-center text-xs font-extrabold text-amber-100">
                  👑 Maksimum Seviye (Sv.3) · Nüfus 50 · Toplama +%20
                </div>
              )}
            </section>
          </div>
        ) : null}

        {/* KIŞLA ÜRETİM PANELİ (Yalnızca Kışlaya dokununca açılır) */}
        {isBarracksOpen ? (
          <div className="absolute inset-0 z-20 flex items-center justify-end bg-slate-950/35 p-2 sm:p-3">
            <button
              type="button"
              aria-label="Kışla panelini kapat"
              onClick={() => setIsBarracksOpen(false)}
              className="absolute inset-0 cursor-default"
            />
            <section
              role="dialog"
              aria-label="Kışla asker üretimi"
              className="relative z-10 flex max-h-full w-full max-w-sm flex-col gap-2 overflow-y-auto rounded-2xl border border-amber-300/45 bg-slate-950/94 p-3 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex items-center gap-2">
                  <Swords className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <h2 className="font-display text-sm font-black text-white">
                    Kışla · Asker Üretimi
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-sky-200">
                    Nüfus {population.used}/{population.max}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsBarracksOpen(false)}
                    aria-label="Kışla panelini kapat"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {KINGDOM_WAR_UNIT_TYPES.map((unitType) => {
                  const spec = KINGDOM_WAR_UNIT_SPECS[unitType];
                  const affordable =
                    resources.food >= spec.food &&
                    resources.wood >= spec.wood &&
                    resources.gold >= spec.gold;
                  const queueHasSpace =
                    barracksQueue.length < (privateState?.maxBarracksQueue ?? 5);
                  const canTrain =
                    privateState !== null &&
                    hasPopRoom &&
                    affordable &&
                    queueHasSpace &&
                    !isActionPending;

                  return (
                    <div
                      key={unitType}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <UnitIcon unitType={unitType} className="h-4 w-4 text-amber-300" />
                          <span className="text-xs font-black text-white">{spec.name}</span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                            {unitCounts[unitType]} adet
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
                          {spec.food > 0 ? (
                            <span
                              className={
                                resources.food >= spec.food ? 'text-rose-200' : 'text-rose-400'
                              }
                            >
                              {spec.food} yiyecek
                            </span>
                          ) : null}
                          {spec.wood > 0 ? (
                            <span
                              className={
                                resources.wood >= spec.wood ? 'text-emerald-200' : 'text-rose-400'
                              }
                            >
                              {spec.wood} odun
                            </span>
                          ) : null}
                          {spec.gold > 0 ? (
                            <span
                              className={
                                resources.gold >= spec.gold ? 'text-amber-200' : 'text-rose-400'
                              }
                            >
                              {spec.gold} altın
                            </span>
                          ) : null}
                          <span className="text-slate-400">
                            · {Math.round(spec.trainMs / 1000)} sn
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canTrain}
                        onClick={() => handleTrainUnit(unitType)}
                        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-xs font-black text-slate-950 shadow transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                      >
                        Eğit
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Kışla Üretim Kuyruğu & İptal İadesi */}
              {barracksQueue.length > 0 ? (
                <div className="flex flex-col gap-1.5 rounded-xl border border-amber-300/25 bg-amber-500/10 p-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-amber-100">
                    <span>
                      Kışla Kuyruğu ({barracksQueue.length}/{privateState?.maxBarracksQueue ?? 5})
                    </span>
                    <span className="text-[10px] text-amber-200/80">İptalde tam iade</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {barracksQueue.map((item, idx) => {
                      const spec = KINGDOM_WAR_UNIT_SPECS[item.unitType];
                      const isHead = idx === 0;
                      const secLeft = Math.ceil(item.remainingMs / 1000);
                      return (
                        <div
                          key={item.id}
                          className="relative flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-white/12 bg-slate-950/75 px-2.5 py-1.5 text-xs"
                        >
                          {isHead ? (
                            <span
                              style={{ width: `${barracksPct}%` }}
                              className="pointer-events-none absolute inset-y-0 left-0 bg-amber-400/25 transition-[width] duration-300"
                            />
                          ) : null}
                          <div className="relative flex items-center gap-1.5 font-bold text-white">
                            <UnitIcon
                              unitType={item.unitType}
                              className="h-3.5 w-3.5 text-amber-300"
                            />
                            <span>{spec.name}</span>
                            <span className="text-[11px] font-semibold text-amber-200">
                              {isHead ? `${secLeft} sn` : 'Sırada'}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isActionPending}
                            onClick={() => handleCancelUnitTrain(item.id)}
                            aria-label={`${spec.name} eğitimini iptal et ve kaynakları iade al`}
                            className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/35"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </section>
          </div>
        ) : null}

        {/* Haritada köylü seçildiğinde hızlı atama şeridi */}
        {selectedVillager ? (
          <div className="absolute right-2.5 bottom-2 left-2.5 z-20 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-amber-300/50 bg-slate-950/90 px-3 py-1.5 text-xs shadow-xl backdrop-blur">
            <span className="font-bold text-amber-200">
              Seçili Köylü · Haritada kaynağa dokun ya da ata:
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {TASK_BUTTONS.map((btn) => (
                <button
                  key={btn.task}
                  type="button"
                  disabled={isActionPending}
                  onClick={() => handleQuickAssignSelected(btn.task)}
                  className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                    selectedVillager.task === btn.task
                      ? 'border-amber-300 bg-amber-400 text-slate-950'
                      : btn.accentClass
                  }`}
                >
                  <TaskIcon kind={btn.icon} className="h-3.5 w-3.5" />
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => handleQuickAssignSelected('idle')}
                className="inline-flex min-h-9 items-center rounded-lg border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold text-slate-200"
              >
                Boşta
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                aria-label="Köylü seçimini kapat"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </main>

      {/* ALT BÜYÜK DOKUNMATİK KOMUT ÇUBUĞU (Yalnızca 3 kaynak görevi + Köylü eğitimi) */}
      <footer className="z-20 shrink-0 border-t border-amber-300/20 bg-slate-950/92 px-2 py-1.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto">
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
            {TASK_BUTTONS.map((item) => {
              const count = taskCounts[item.task];
              const canAdd = taskCounts.idle > 0 && !isActionPending;
              const canRemove = count > 0 && !isActionPending;
              return (
                <div
                  key={item.task}
                  className={`flex min-h-12 items-center justify-between gap-1 rounded-xl border px-1.5 py-1 ${item.accentClass}`}
                >
                  <button
                    type="button"
                    disabled={!canRemove}
                    onClick={() => handleAdjustTask(item.task, -1)}
                    aria-label={`${item.label} görevinden 1 köylü çıkar`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-950/55 text-white transition active:scale-95 disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <div className="flex min-w-0 flex-col items-center leading-tight">
                    <div className="flex items-center gap-1 text-[11px] font-black">
                      <TaskIcon kind={item.icon} className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                    <div className="text-xs font-black text-white">
                      {count}
                      <span className="ml-1 hidden text-[10px] font-semibold opacity-75 sm:inline">
                        ({item.rateLabel})
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={() => handleAdjustTask(item.task, 1)}
                    aria-label={`${item.label} görevine 1 köylü ata`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white transition active:scale-95 disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* YENİ KÖYLÜ EĞİTİM BUTONU */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={!canTrainVillager || isActionPending}
              onClick={handleTrainVillager}
              aria-label="Yeni köylü eğit (50 yiyecek, 10 saniye)"
              className="relative flex min-h-12 min-w-[144px] flex-col items-center justify-center overflow-hidden rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1 text-slate-950 shadow-md transition active:scale-95 disabled:border-white/15 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-300 sm:min-w-[168px]"
            >
              {headTrain ? (
                <span
                  style={{ width: `${trainPct}%` }}
                  className="pointer-events-none absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-300"
                />
              ) : null}
              <span className="relative flex items-center gap-1.5 text-xs font-black">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>+ Köylü</span>
                {queue.length > 0 ? (
                  <span className="rounded-md bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                    {queue.length} · {trainSecLeft}s
                  </span>
                ) : null}
              </span>
              <span className="relative text-[10px] font-extrabold opacity-85">
                {privateState?.villagerCostFood ?? 50} yiyecek · 10 sn
              </span>
            </button>

            {queue.length > 0 ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() => handleCancelTrain()}
                aria-label="Son köylü eğitimini iptal et ve yiyeceği iade al"
                title="Eğitimi İptal Et (+50 yiyecek)"
                className="inline-flex h-12 w-10 items-center justify-center rounded-xl border border-rose-400/45 bg-rose-500/20 text-rose-200 transition active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      </footer>

      {/* MOBİL DİKEY EKRAN UYARISI */}
      {isPortraitMobile ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Telefonu yatay çevir uyarısı"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#071925]/96 px-6 text-center backdrop-blur-md"
        >
          <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-amber-300/40 bg-amber-400/15 text-amber-300 shadow-lg">
            <Smartphone className="h-12 w-12 -rotate-45 transition-transform" aria-hidden="true" />
            <RotateCw
              className="absolute -top-2 -right-2 h-7 w-7 animate-spin text-amber-200"
              style={{ animationDuration: '4s' }}
              aria-hidden="true"
            />
          </div>
          <h2 className="font-display text-2xl font-black text-white">Telefonunu Yatay Çevir</h2>
          <p className="max-w-xs text-sm font-medium text-sky-100/85">
            Krallıkların Savaşı haritası yatay ekran için tasarlandı. Telefonunu yan çevirdiğinde
            oyun otomatik olarak devam edecek.
          </p>
        </div>
      ) : null}
    </div>
  );
}
