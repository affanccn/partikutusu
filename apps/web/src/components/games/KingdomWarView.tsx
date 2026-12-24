'use client';

import {
  KINGDOM_WAR_BARRACKS_LEVELS,
  KINGDOM_WAR_BARRACKS_MAX_LEVEL,
  KINGDOM_WAR_BATTLE_ORDERS,
  KINGDOM_WAR_COMMAND_SCOPES,
  KINGDOM_WAR_ECONOMY_BUILDING_KINDS,
  KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL,
  KINGDOM_WAR_ECONOMY_BUILDING_SPECS,
  KINGDOM_WAR_ELITE_REQUIRED_BARRACKS,
  KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL,
  KINGDOM_WAR_EXPANSION_ZONES,
  KINGDOM_WAR_EXPANSION_ZONE_IDS,
  KINGDOM_WAR_FACING_DIRS,
  KINGDOM_WAR_FORMATION_PRESETS,
  KINGDOM_WAR_KINGDOM_SPECS,
  KINGDOM_WAR_MAX_FORMATION_GROUPS,
  KINGDOM_WAR_MAX_POPULATION,
  KINGDOM_WAR_SCOUT_COST_GOLD,
  KINGDOM_WAR_TECH_BRANCHES,
  KINGDOM_WAR_TECH_IDS,
  KINGDOM_WAR_TECH_SPECS,
  KINGDOM_WAR_TOWN_HALL_LEVELS,
  KINGDOM_WAR_TOWN_HALL_MAX_LEVEL,
  KINGDOM_WAR_UNIT_SPECS,
  KINGDOM_WAR_UNIT_TYPES,
  getKingdomWarUnitCost,
  type KingdomWarBattleOrder,
  type KingdomWarCommandScope,
  type KingdomWarEconomyBuildingKind,
  type KingdomWarExpansionZoneId,
  type KingdomWarFacingDir,
  type KingdomWarFactionColor,
  type KingdomWarFormationPreset,
  type KingdomWarPrivateState,
  type KingdomWarPublicState,
  type KingdomWarTechBranch,
  type KingdomWarTechId,
  type KingdomWarUnitType,
  type KingdomWarVillagerTask,
} from '@parti/shared';
import {
  ArrowUpCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Compass,
  Crown,
  Crosshair,
  Eye,
  Flag,
  Hammer,
  Handshake,
  Heart,
  HelpCircle,
  Home,
  LocateFixed,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  Music,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Share,
  Shield,
  Skull,
  Smartphone,
  Sparkles,
  Swords,
  Target,
  Trees,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wheat,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type PhaserType from 'phaser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PlayerBadge } from '../PlayerBadge';
import { formatClock, useServerCountdown } from './partyGameUi';
import type { KingdomWarArenaSceneHandle } from './kingdomWar/KingdomWarArenaScene';
import { KingdomWarDebugPanel } from './kingdomWar/KingdomWarDebugPanel';
import type { KingdomWarSceneHandle } from './kingdomWar/KingdomWarScene';
import {
  isKingdomWarDebugEnabled,
  type DebugConsoleEntry,
  type DebugSceneSnapshot,
} from './kingdomWar/debugTypes';
import {
  isKingdomWarMusicMuted,
  isKingdomWarSfxMuted,
  playKingdomWarSfx,
  setKingdomWarMusicMuted,
  setKingdomWarMusicTrack,
  setKingdomWarSfxMuted,
  stopKingdomWarMusic,
} from './kingdomWar/kingdomWarAudio';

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
  onPlayAgain?: () => Promise<void>;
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

const PRESET_LABELS: Record<KingdomWarFormationPreset, string> = {
  balanced: 'Dengeli',
  defense: 'Savunma',
  offense: 'Hücum',
};

const FACING_META: Record<KingdomWarFacingDir, { arrow: string; label: string }> = {
  west: { arrow: '⬅', label: 'Batı' },
  north: { arrow: '⬆', label: 'Kuzey' },
  south: { arrow: '⬇', label: 'Güney' },
  east: { arrow: '➡', label: 'Doğu' },
};

const BATTLE_ORDER_META: Record<
  KingdomWarBattleOrder,
  { label: string; activeClass: string; idleClass: string }
> = {
  attack: {
    label: 'Saldır',
    activeClass: 'border-rose-200 bg-rose-500 text-white shadow-md shadow-rose-500/30',
    idleClass: 'border-rose-400/35 bg-rose-500/15 text-rose-100 hover:bg-rose-500/25',
  },
  defend: {
    label: 'Savun',
    activeClass: 'border-sky-200 bg-sky-500 text-slate-950 shadow-md shadow-sky-500/30',
    idleClass: 'border-sky-400/35 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25',
  },
  retreat: {
    label: 'Geri Çekil',
    activeClass: 'border-amber-200 bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30',
    idleClass: 'border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25',
  },
};

const TECH_BRANCH_META: Record<
  KingdomWarTechBranch,
  { label: string; emoji: string; accentClass: string }
> = {
  attack: {
    label: 'Saldırı',
    emoji: '⚔️',
    accentClass: 'border-rose-400/35 bg-rose-500/12 text-rose-100',
  },
  armor: {
    label: 'Zırh',
    emoji: '🛡️',
    accentClass: 'border-sky-400/35 bg-sky-500/12 text-sky-100',
  },
  range: {
    label: 'Menzil',
    emoji: '🏹',
    accentClass: 'border-amber-400/35 bg-amber-500/12 text-amber-100',
  },
  gather: {
    label: 'Toplama',
    emoji: '⛏️',
    accentClass: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-100',
  },
};

const COMMAND_SCOPE_LABELS: Record<KingdomWarCommandScope, string> = {
  all: 'Tümü',
  infantry: 'Piyade',
  archer: 'Okçu',
  lancer: 'Mızraklı',
  shieldbearer: 'Kalkanlı',
  monk: 'Keşiş',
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
  if (unitType === 'monk') return <Heart className={className} aria-hidden="true" />;
  if (unitType === 'shieldbearer') return <Shield className={className} aria-hidden="true" />;
  return <Crosshair className={className} aria-hidden="true" />;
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

export function buildKingdomWarPhaserConfig(options: {
  Phaser: typeof PhaserType;
  parent: HTMLElement;
  width: number;
  height: number;
  scene: PhaserType.Types.Scenes.SceneType;
}): PhaserType.Types.Core.GameConfig {
  const { Phaser, parent, width, height, scene } = options;
  return {
    type: Phaser.AUTO,
    parent,
    width,
    height,
    backgroundColor: '#1b6d85',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    // Krallıkların Savaşı Phaser ses motorunu kullanmıyor; iOS Safari'de AudioContext
    // açılış/odaklanma sırasında InvalidStateError üretmemesi için tamamen kapatılır.
    audio: {
      noAudio: true,
    },
    // Tüm tek/iki parmak jestleri doğrudan DOM Pointer Events ile cameraGestures.ts tarafından yönetilir;
    // Phaser'ın iOS'ta çakışabilen dahili touch/mouse yakalayıcısı kapatılır.
    input: {
      mouse: false,
      touch: false,
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width,
      height,
    },
    fps: {
      target: 60,
      smoothStep: true,
    },
    scene: [scene],
  };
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
  onPlayAgain,
}: KingdomWarViewProps) {
  const remainingMs = useServerCountdown(publicState.serverNow, publicState.phaseEndsAt);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const phaserGameRef = useRef<PhaserType.Game | null>(null);
  const prepSceneHandleRef = useRef<KingdomWarSceneHandle | null>(null);
  const arenaSceneHandleRef = useRef<KingdomWarArenaSceneHandle | null>(null);
  const latestPublicRef = useRef<KingdomWarPublicState>(publicState);
  const latestPrivateRef = useRef<KingdomWarPrivateState | null>(privateState);
  const onActionRef = useRef(onAction);
  const zoneWarnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [sceneReady, setSceneReady] = useState(false);
  const [selectedVillagerId, setSelectedVillagerId] = useState<string | null>(null);
  const [selectedUnitType, setSelectedUnitType] = useState<KingdomWarUnitType | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [battleScope, setBattleScope] = useState<KingdomWarCommandScope>('all');
  const [selectedBattleGroupId, setSelectedBattleGroupId] = useState<string | null>(null);
  const battleScopeRef = useRef<KingdomWarCommandScope>('all');
  const selectedBattleGroupIdRef = useRef<string | null>(null);
  const [isBarracksOpen, setIsBarracksOpen] = useState(false);
  const [isTownHallOpen, setIsTownHallOpen] = useState(false);
  const [isEconomyOpen, setIsEconomyOpen] = useState(false);
  const [isBlacksmithOpen, setIsBlacksmithOpen] = useState(false);
  const [isZonesOpen, setIsZonesOpen] = useState(false);
  const [isScoutOpen, setIsScoutOpen] = useState(false);
  const [isBuildMenuOpen, setIsBuildMenuOpen] = useState(false);
  const [buildMenuTab, setBuildMenuTab] = useState<'buildings' | 'tech' | 'zones'>('buildings');
  const [isAllianceOpen, setIsAllianceOpen] = useState(false);
  const lastModalOpenAtRef = useRef(0);
  const markModalOpened = () => {
    lastModalOpenAtRef.current = Date.now();
  };
  const canCloseModalFromBackdrop = () => Date.now() - lastModalOpenAtRef.current >= 350;
  const [hasOpenedBuildingOnce, setHasOpenedBuildingOnce] = useState(false);
  const [localZoneWarning, setLocalZoneWarning] = useState<string | null>(null);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [showIosA2hsHint, setShowIosA2hsHint] = useState(false);
  const [showQuickHelp, setShowQuickHelp] = useState(false);
  const [isBottomBarCollapsed, setIsBottomBarCollapsed] = useState(false);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<
    Array<{ id: string; message: string; tone: string }>
  >([]);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const lastUnderAttackRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<KingdomWarPublicState['phase']>(publicState.phase);
  const [debugMode, setDebugMode] = useState(false);
  const [debugInspectOnly, setDebugInspectOnly] = useState(false);
  const [debugSnapshot, setDebugSnapshot] = useState<DebugSceneSnapshot | null>(null);
  const [debugConsoleEntries, setDebugConsoleEntries] = useState<DebugConsoleEntry[]>([]);
  const debugLogSeqRef = useRef(0);

  latestPublicRef.current = publicState;
  latestPrivateRef.current = privateState;
  onActionRef.current = onAction;
  battleScopeRef.current = battleScope;
  selectedBattleGroupIdRef.current = selectedBattleGroupId;

  const phase = publicState.phase;
  const isPreparation = phase === 'PREPARATION';
  const isFormation = phase === 'FORMATION';
  const isBattle = phase === 'BATTLE';
  const isArenaPhase = isFormation || isBattle;
  const isGameOver = phase === 'GAME_OVER';
  const factionColor = privateState?.factionColor ?? 'blue';
  const isAnyFullscreen = isNativeFullscreen || isPseudoFullscreen;

  // İlk açılışta ?debug=1 kontrolü, ses tercihi, mobilde sahte tam ekran ve iPhone tek seferlik A2HS ipucu
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setSfxMuted(isKingdomWarSfxMuted());
    setMusicMuted(isKingdomWarMusicMuted());
    if (isKingdomWarDebugEnabled()) {
      setDebugMode(true);
    }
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
  }, []);

  // ?debug=1 aktifken konsol hata/uyarılarını ve yakalanmamış hataları ekranda topla
  useEffect(() => {
    if (!debugMode || typeof window === 'undefined') return;

    const pushLog = (level: 'error' | 'warn', args: unknown[]) => {
      const msg = args
        .map((a) => {
          if (a instanceof Error) return `${a.name}: ${a.message}`;
          if (typeof a === 'string') return a;
          try {
            return JSON.stringify(a);
          } catch {
            return String(a);
          }
        })
        .join(' ')
        .slice(0, 260);
      const now = new Date();
      const time = `${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      debugLogSeqRef.current += 1;
      const entry: DebugConsoleEntry = { id: debugLogSeqRef.current, level, time, message: msg };
      setDebugConsoleEntries((prev) => [entry, ...prev].slice(0, 30));
    };

    const origError = console.error;
    const origWarn = console.warn;

    console.error = (...args: unknown[]) => {
      origError.apply(console, args);
      pushLog('error', args);
    };
    console.warn = (...args: unknown[]) => {
      origWarn.apply(console, args);
      pushLog('warn', args);
    };

    const onWindowError = (event: ErrorEvent) => {
      pushLog('error', [`window.error: ${event.message}`]);
    };
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      pushLog('error', ['unhandledrejection:', event.reason]);
    };

    window.addEventListener('error', onWindowError);
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    return () => {
      console.error = origError;
      console.warn = origWarn;
      window.removeEventListener('error', onWindowError);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
    };
  }, [debugMode]);

  // Faz geçişinde açık tüm panelleri kapat, tam ekran modunu KORU; FORMATION'da ilk asker grubunu seç
  useEffect(() => {
    setIsBarracksOpen(false);
    setIsTownHallOpen(false);
    setIsEconomyOpen(false);
    setIsBlacksmithOpen(false);
    setIsZonesOpen(false);
    setIsScoutOpen(false);
    setIsBuildMenuOpen(false);
    setIsAllianceOpen(false);
    setSelectedVillagerId(null);
    setShowQuickHelp(false);
    setLocalZoneWarning(null);

    if (phase === 'FORMATION') {
      const groups = latestPrivateRef.current?.formationGroups ?? [];
      if (groups.length > 0) {
        setSelectedGroupId(groups[0]!.id);
        setSelectedUnitType(groups[0]!.unitType);
      } else {
        const counts = latestPrivateRef.current?.unitCounts;
        const firstOwned = KINGDOM_WAR_UNIT_TYPES.find((u) => (counts?.[u] ?? 0) > 0) ?? null;
        setSelectedUnitType(firstOwned);
        setSelectedGroupId(firstOwned ? `g-${firstOwned}-1` : null);
      }
    } else {
      setSelectedUnitType(null);
      setSelectedGroupId(null);
    }
    if (phase === 'BATTLE') {
      setBattleScope('all');
      setSelectedBattleGroupId(null);
    }

    if (prevPhaseRef.current !== phase) {
      if (phase === 'BATTLE') {
        playKingdomWarSfx('battle_horn');
      } else if (phase === 'GAME_OVER') {
        const isWinner = latestPublicRef.current.winnerIds.includes(currentPlayerId);
        playKingdomWarSfx(isWinner ? 'victory' : 'defeat');
      }
      prevPhaseRef.current = phase;
    }
  }, [phase, currentPlayerId]);

  // Fon müziği faz senkronizasyonu (Hazırlık/Dizilim = sakin, Savaş = savaş müziği, yumuşak geçiş)
  useEffect(() => {
    if (phase === 'PREPARATION' || phase === 'FORMATION') {
      setKingdomWarMusicTrack('prep');
    } else if (phase === 'BATTLE') {
      setKingdomWarMusicTrack('battle');
    } else {
      setKingdomWarMusicTrack('none');
    }
  }, [phase]);

  useEffect(() => {
    return () => {
      stopKingdomWarMusic();
    };
  }, []);

  // Üretim / yükseltme / araştırma tamamlandı ses efekti (PREPARATION)
  const prevProgressRef = useRef<{
    villagers: number;
    soldiers: number;
    townHall: number;
    barracks: number;
    farm: number;
    warehouse: number;
    techs: number;
    zones: number;
  } | null>(null);
  useEffect(() => {
    if (!privateState || phase !== 'PREPARATION') {
      prevProgressRef.current = null;
      return;
    }
    const cur = {
      villagers: privateState.villagers.length,
      soldiers: privateState.soldiers.length,
      townHall: privateState.townHallLevel,
      barracks: privateState.barracksLevel,
      farm: privateState.farmLevel,
      warehouse: privateState.warehouseLevel,
      techs: privateState.researchedTechs.length,
      zones: (privateState.expansionZones ?? []).filter((z) => z.unlocked).length,
    };
    const prev = prevProgressRef.current;
    prevProgressRef.current = cur;
    if (!prev) return;
    if (
      cur.villagers > prev.villagers ||
      cur.soldiers > prev.soldiers ||
      cur.townHall > prev.townHall ||
      cur.barracks > prev.barracks ||
      cur.farm > prev.farm ||
      cur.warehouse > prev.warehouse ||
      cur.techs > prev.techs ||
      cur.zones > prev.zones
    ) {
      playKingdomWarSfx('complete');
    }
  }, [phase, privateState]);

  // Savaş kılıç ve ok ses efektleri (kısa throttle ile)
  const seenProjectileIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (phase !== 'BATTLE' || !publicState.battle) {
      seenProjectileIdsRef.current.clear();
      return;
    }
    let firedArrow = false;
    for (const proj of publicState.battle.projectiles) {
      if (!seenProjectileIdsRef.current.has(proj.id)) {
        seenProjectileIdsRef.current.add(proj.id);
        firedArrow = true;
      }
    }
    if (seenProjectileIdsRef.current.size > 400) {
      seenProjectileIdsRef.current.clear();
    }
    if (firedArrow) {
      playKingdomWarSfx('arrow');
    }
    const hasMeleeAttack = publicState.battle.units.some(
      (u) => u.state === 'attacking' && u.unitType !== 'archer' && u.unitType !== 'monk',
    );
    if (hasMeleeAttack) {
      playKingdomWarSfx('sword');
    }
  }, [phase, publicState.battle]);

  // Kısa canlı bildirimler ("Saldırı altındasın!", "Krallık elendi!", ittifak duyuruları)
  const pushLiveAlert = useCallback((id: string, message: string, tone: 'danger' | 'info') => {
    setLiveAlerts((prev) => [...prev.slice(-1), { id, message, tone }]);
    window.setTimeout(() => {
      setLiveAlerts((prev) => prev.filter((item) => item.id !== id));
    }, 3_400);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    for (const alert of publicState.recentAlerts ?? []) {
      if (seenAlertIdsRef.current.has(alert.id)) continue;
      seenAlertIdsRef.current.add(alert.id);
      const tone = alert.kind === 'eliminated' || alert.kind === 'under_attack' ? 'danger' : 'info';
      pushLiveAlert(alert.id, alert.message, tone);
      if (alert.kind === 'eliminated') {
        playKingdomWarSfx('alert');
      } else if (alert.kind === 'alliance') {
        playKingdomWarSfx('alliance');
      }
    }
  }, [publicState.recentAlerts, pushLiveAlert]);

  useEffect(() => {
    if (typeof window === 'undefined' || phase !== 'BATTLE') return;
    const underAttackAt = privateState?.underAttackAt ?? null;
    if (underAttackAt !== null && underAttackAt !== lastUnderAttackRef.current) {
      lastUnderAttackRef.current = underAttackAt;
      pushLiveAlert(`ua-${underAttackAt}`, '⚠️ Saldırı altındasın!', 'danger');
      playKingdomWarSfx('alert');
    }
  }, [phase, privateState?.underAttackAt, pushLiveAlert]);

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

  // Sahte tam ekran (veya yerel tam ekran) aktifken TÜM fazlarda (PREPARATION, FORMATION, GAME_OVER) site başlığı/kartlarını gizle
  useEffect(() => {
    if (!isAnyFullscreen || typeof document === 'undefined') return;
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
  }, [isAnyFullscreen, isPseudoFullscreen]);

  // Oyun alanında iOS Safari sayfa zoom'unu (gesturestart/change/end) engelle
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const preventSafariZoom = (event: Event) => {
      event.preventDefault();
    };
    shell.addEventListener('gesturestart', preventSafariZoom, { passive: false });
    shell.addEventListener('gesturechange', preventSafariZoom, { passive: false });
    shell.addEventListener('gestureend', preventSafariZoom, { passive: false });
    return () => {
      shell.removeEventListener('gesturestart', preventSafariZoom);
      shell.removeEventListener('gesturechange', preventSafariZoom);
      shell.removeEventListener('gestureend', preventSafariZoom);
    };
  }, []);

  // Zone uyarı zamanlayıcısını temizle
  useEffect(() => {
    return () => {
      if (zoneWarnTimerRef.current) {
        clearTimeout(zoneWarnTimerRef.current);
      }
    };
  }, []);

  const triggerZoneWarning = useCallback(() => {
    setLocalZoneWarning('Kendi bölgene yerleştir');
    if (zoneWarnTimerRef.current) {
      clearTimeout(zoneWarnTimerRef.current);
    }
    zoneWarnTimerRef.current = setTimeout(() => {
      setLocalZoneWarning(null);
    }, 2_200);
  }, []);

  // Phaser 3'ü yalnızca harita fazlarında (PREPARATION / FORMATION / BATTLE) dinamik olarak yükle
  // FORMATION -> BATTLE geçişinde arena sahnesi kapatılmaz, kesintisiz devam eder.
  useEffect(() => {
    if (!isPreparation && !isArenaPhase) {
      prepSceneHandleRef.current = null;
      arenaSceneHandleRef.current = null;
      setSceneReady(false);
      return;
    }
    const container = canvasHostRef.current;
    if (!container) return;

    let cancelled = false;
    let phaserGame: PhaserType.Game | null = null;
    setSceneReady(false);

    async function mountPhaser() {
      const phaserMod = await import('phaser');
      if (cancelled || !container) return;
      const Phaser = phaserMod.default ?? phaserMod;

      let sceneClass: PhaserType.Types.Scenes.SceneType;

      if (isPreparation) {
        const sceneMod = await import('./kingdomWar/KingdomWarScene');
        if (cancelled || !container) return;
        sceneClass = sceneMod.createKingdomWarSceneClass(
          Phaser,
          {
            factionColor,
            debugMode,
            getInitialState: () => latestPrivateRef.current,
            onSelectVillager: (id) => {
              setSelectedVillagerId(id);
              if (id) {
                setIsBarracksOpen(false);
                setIsTownHallOpen(false);
                setIsEconomyOpen(false);
                setIsBlacksmithOpen(false);
                setIsZonesOpen(false);
                setIsScoutOpen(false);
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
              markModalOpened();
              setSelectedVillagerId(null);
              setShowQuickHelp(false);
              setIsTownHallOpen(false);
              setIsEconomyOpen(false);
              setIsBlacksmithOpen(false);
              setIsZonesOpen(false);
              setIsScoutOpen(false);
              setIsBarracksOpen(true);
              setHasOpenedBuildingOnce(true);
            },
            onOpenTownHall: () => {
              markModalOpened();
              setSelectedVillagerId(null);
              setShowQuickHelp(false);
              setIsBarracksOpen(false);
              setIsEconomyOpen(false);
              setIsBlacksmithOpen(false);
              setIsZonesOpen(false);
              setIsScoutOpen(false);
              setIsTownHallOpen(true);
              setHasOpenedBuildingOnce(true);
            },
            onOpenEconomy: () => {
              markModalOpened();
              setSelectedVillagerId(null);
              setShowQuickHelp(false);
              setIsBarracksOpen(false);
              setIsTownHallOpen(false);
              setIsBlacksmithOpen(false);
              setIsZonesOpen(false);
              setIsScoutOpen(false);
              setIsEconomyOpen(true);
              setHasOpenedBuildingOnce(true);
            },
            onOpenBlacksmith: () => {
              markModalOpened();
              setSelectedVillagerId(null);
              setShowQuickHelp(false);
              setIsBarracksOpen(false);
              setIsTownHallOpen(false);
              setIsEconomyOpen(false);
              setIsZonesOpen(false);
              setIsScoutOpen(false);
              setIsBlacksmithOpen(true);
              setHasOpenedBuildingOnce(true);
            },
            onOpenZones: () => {
              markModalOpened();
              setSelectedVillagerId(null);
              setShowQuickHelp(false);
              setIsBarracksOpen(false);
              setIsTownHallOpen(false);
              setIsEconomyOpen(false);
              setIsBlacksmithOpen(false);
              setIsScoutOpen(false);
              setIsZonesOpen(true);
              setHasOpenedBuildingOnce(true);
            },
            onOpenScout: () => {
              markModalOpened();
              setSelectedVillagerId(null);
              setShowQuickHelp(false);
              setIsBarracksOpen(false);
              setIsTownHallOpen(false);
              setIsEconomyOpen(false);
              setIsBlacksmithOpen(false);
              setIsZonesOpen(false);
              setIsScoutOpen(true);
              setHasOpenedBuildingOnce(true);
            },
            onDebugInspect: (snapshot) => {
              if (!cancelled) setDebugSnapshot(snapshot);
            },
            onReady: () => {
              if (!cancelled) setSceneReady(true);
            },
          },
          (handle) => {
            prepSceneHandleRef.current = handle;
            if (latestPrivateRef.current) {
              handle.syncState(latestPrivateRef.current);
            }
          },
        );
      } else {
        const arenaMod = await import('./kingdomWar/KingdomWarArenaScene');
        if (cancelled || !container) return;
        sceneClass = arenaMod.createKingdomWarArenaSceneClass(
          Phaser,
          {
            factionColor,
            currentPlayerId,
            debugMode,
            getInitialPublicState: () => latestPublicRef.current,
            getInitialPrivateState: () => latestPrivateRef.current,
            onPlaceGroup: (unitType, x, y, groupId) => {
              setLocalZoneWarning(null);
              void onActionRef.current({
                type: 'PLACE_FORMATION_GROUP',
                unitType,
                groupId,
                x,
                y,
              });
            },
            onOutOfZoneTap: () => {
              triggerZoneWarning();
            },
            onSelectBattleTarget: (targetPlayerId) => {
              const priv = latestPrivateRef.current;
              if (!priv || priv.isEliminated || priv.isSpectator) return;
              const gid = selectedBattleGroupIdRef.current;
              const scope = battleScopeRef.current;
              const refUnit: KingdomWarUnitType = scope === 'all' ? 'infantry' : scope;
              const currentOrder =
                (gid ? priv.battleGroupOrders?.[gid]?.order : undefined) ??
                priv.battleOrders?.[refUnit]?.order ??
                'attack';
              void onActionRef.current({
                type: 'SET_BATTLE_ORDER',
                scope,
                groupId: gid ?? undefined,
                order: currentOrder === 'retreat' ? 'attack' : currentOrder,
                targetPlayerId,
                moveTarget: null,
              });
            },
            onMoveBattleGroup: (x, y) => {
              const priv = latestPrivateRef.current;
              if (!priv || priv.isEliminated || priv.isSpectator) return;
              const gid = selectedBattleGroupIdRef.current;
              const scope = battleScopeRef.current;
              const refUnit: KingdomWarUnitType = scope === 'all' ? 'infantry' : scope;
              const currentOrder =
                (gid ? priv.battleGroupOrders?.[gid]?.order : undefined) ??
                priv.battleOrders?.[refUnit]?.order ??
                'attack';
              void onActionRef.current({
                type: 'SET_BATTLE_ORDER',
                scope,
                groupId: gid ?? undefined,
                order: currentOrder,
                moveTarget: { x, y },
              });
            },
            onDebugInspect: (snapshot) => {
              if (!cancelled) setDebugSnapshot(snapshot);
            },
            onReady: () => {
              if (!cancelled) setSceneReady(true);
            },
          },
          (handle) => {
            arenaSceneHandleRef.current = handle;
            handle.syncState(latestPublicRef.current, latestPrivateRef.current);
            const counts = latestPrivateRef.current?.unitCounts;
            const firstOwned = KINGDOM_WAR_UNIT_TYPES.find((u) => (counts?.[u] ?? 0) > 0) ?? null;
            handle.setSelectedUnitType(firstOwned);
          },
        );
      }

      const rect = container.getBoundingClientRect();
      const initW = Math.max(
        1,
        Math.round(rect.width || container.clientWidth || window.innerWidth),
      );
      const initH = Math.max(
        1,
        Math.round(rect.height || container.clientHeight || window.innerHeight),
      );
      phaserGame = new Phaser.Game(
        buildKingdomWarPhaserConfig({
          Phaser,
          parent: container,
          width: initW,
          height: initH,
          scene: sceneClass,
        }),
      );
      phaserGameRef.current = phaserGame;
    }

    void mountPhaser();

    return () => {
      cancelled = true;
      prepSceneHandleRef.current = null;
      arenaSceneHandleRef.current = null;
      phaserGameRef.current = null;
      setSceneReady(false);
      if (phaserGame) {
        phaserGame.destroy(true);
        phaserGame = null;
      }
    };
  }, [isPreparation, isArenaPhase, factionColor, currentPlayerId, debugMode, triggerZoneWarning]);

  useEffect(() => {
    prepSceneHandleRef.current?.setDebugInspectOnly(debugInspectOnly);
    arenaSceneHandleRef.current?.setDebugInspectOnly(debugInspectOnly);
  }, [debugInspectOnly, sceneReady]);

  const syncPhaserViewportSize = useCallback(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || host.clientWidth));
    const h = Math.max(1, Math.round(rect.height || host.clientHeight));
    if (w < 10 || h < 10) return;

    const game = phaserGameRef.current;
    if (game && game.scale) {
      if (Math.round(game.scale.width) !== w || Math.round(game.scale.height) !== h) {
        game.scale.resize(w, h);
      }
      if (game.canvas) {
        game.canvas.style.width = '100%';
        game.canvas.style.height = '100%';
        game.canvas.style.display = 'block';
        game.canvas.style.margin = '0';
      }
    }
    prepSceneHandleRef.current?.resizeViewport(w, h);
    arenaSceneHandleRef.current?.resizeViewport(w, h);
  }, []);

  // ResizeObserver + döndürme + tam ekran + visualViewport olaylarında Phaser scale & kamera viewport'unu yenile
  useEffect(() => {
    if (typeof window === 'undefined' || (!isPreparation && !isArenaPhase)) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncPhaserViewportSize();
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => scheduleSync()) : null;
    observer?.observe(host);

    const onOrientationOrFs = () => {
      scheduleSync();
      window.setTimeout(syncPhaserViewportSize, 140);
      window.setTimeout(syncPhaserViewportSize, 320);
    };

    window.addEventListener('resize', scheduleSync);
    window.addEventListener('orientationchange', onOrientationOrFs);
    document.addEventListener('fullscreenchange', onOrientationOrFs);
    document.addEventListener('webkitfullscreenchange', onOrientationOrFs);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);

    scheduleSync();
    const t1 = window.setTimeout(syncPhaserViewportSize, 120);
    const t2 = window.setTimeout(syncPhaserViewportSize, 300);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleSync);
      window.removeEventListener('orientationchange', onOrientationOrFs);
      document.removeEventListener('fullscreenchange', onOrientationOrFs);
      document.removeEventListener('webkitfullscreenchange', onOrientationOrFs);
      vv?.removeEventListener('resize', scheduleSync);
    };
  }, [
    isPreparation,
    isArenaPhase,
    isAnyFullscreen,
    isBottomBarCollapsed,
    sceneReady,
    syncPhaserViewportSize,
  ]);

  // Sunucudan gelen yeni durumları aktif Phaser sahnesine aktar
  useEffect(() => {
    if (isPreparation && privateState && prepSceneHandleRef.current) {
      prepSceneHandleRef.current.syncState(privateState);
    }
    if (isArenaPhase && arenaSceneHandleRef.current) {
      arenaSceneHandleRef.current.syncState(publicState, privateState);
    }
  }, [isPreparation, isArenaPhase, publicState, privateState]);

  // Seçili asker grubunu arena sahnesine aktar
  useEffect(() => {
    if (isFormation && arenaSceneHandleRef.current) {
      arenaSceneHandleRef.current.setSelectedUnitType(selectedUnitType);
      arenaSceneHandleRef.current.setSelectedGroupId(selectedGroupId);
    }
  }, [isFormation, selectedUnitType, selectedGroupId]);

  const handleClearSelection = useCallback(() => {
    setSelectedVillagerId(null);
    prepSceneHandleRef.current?.setSelectedVillager(null);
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

    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      return;
    }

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

    setIsPseudoFullscreen(true);
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 1);
    }
  }, [isPseudoFullscreen]);

  const handleCenterCamera = useCallback(() => {
    if (isPreparation) {
      prepSceneHandleRef.current?.centerOnCastle();
    } else if (isArenaPhase) {
      arenaSceneHandleRef.current?.centerOnMyZone();
    }
  }, [isPreparation, isArenaPhase]);

  const handleZoom = useCallback(
    (delta: number) => {
      if (isPreparation) {
        prepSceneHandleRef.current?.adjustZoom(delta);
      } else if (isArenaPhase) {
        arenaSceneHandleRef.current?.adjustZoom(delta);
      }
    },
    [isPreparation, isArenaPhase],
  );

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

  const handleBuildEconomyBuilding = useCallback(
    (kind: KingdomWarEconomyBuildingKind) => {
      void onAction({ type: 'BUILD_ECONOMY_BUILDING', kind });
    },
    [onAction],
  );

  const handleCancelEconomyBuilding = useCallback(() => {
    void onAction({ type: 'CANCEL_ECONOMY_BUILDING' });
  }, [onAction]);

  const handleResearchTech = useCallback(
    (techId: KingdomWarTechId) => {
      void onAction({ type: 'RESEARCH_TECH', techId });
    },
    [onAction],
  );

  const handleCancelTechResearch = useCallback(() => {
    void onAction({ type: 'CANCEL_TECH_RESEARCH' });
  }, [onAction]);

  const handleUnlockZone = useCallback(
    (zoneId: KingdomWarExpansionZoneId) => {
      const zSpec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
      void onAction({ type: 'UNLOCK_RESOURCE_ZONE', zoneId }).then(() => {
        setIsZonesOpen(false);
        setIsBuildMenuOpen(false);
        prepSceneHandleRef.current?.focusPoint(zSpec.markerX, zSpec.markerY);
        pushLiveAlert(
          `zone-unlock-${zoneId}-${Date.now()}`,
          `${zSpec.name} açıldı! +%${zSpec.gatherBonusPct} toplama & +${zSpec.passivePerMin}/dk`,
          'info',
        );
      });
    },
    [onAction, pushLiveAlert],
  );

  const handleTrainUnit = useCallback(
    (unitType: KingdomWarUnitType, isElite = false) => {
      void onAction({ type: 'TRAIN_UNIT', unitType, isElite: isElite || undefined });
    },
    [onAction],
  );

  const handleUpgradeBarracks = useCallback(() => {
    void onAction({ type: 'UPGRADE_BARRACKS' });
  }, [onAction]);

  const handleCancelBarracksUpgrade = useCallback(() => {
    void onAction({ type: 'CANCEL_BARRACKS_UPGRADE' });
  }, [onAction]);

  const handleScoutPlayer = useCallback(
    (targetPlayerId: string) => {
      void onAction({ type: 'SCOUT_PLAYER', targetPlayerId });
    },
    [onAction],
  );

  const handleCancelUnitTrain = useCallback(
    (itemId?: string) => {
      void onAction({ type: 'CANCEL_UNIT_TRAIN', itemId });
    },
    [onAction],
  );

  const handleApplyPreset = useCallback(
    (preset: KingdomWarFormationPreset) => {
      setLocalZoneWarning(null);
      void onAction({ type: 'APPLY_FORMATION_PRESET', preset });
    },
    [onAction],
  );

  const handleToggleFormationReady = useCallback(() => {
    const nextReady = !(privateState?.formationReady ?? false);
    void onAction({ type: 'SET_FORMATION_READY', ready: nextReady });
  }, [onAction, privateState?.formationReady]);

  const handleSplitFormationGroup = useCallback(
    (groupId: string) => {
      void onAction({ type: 'SPLIT_FORMATION_GROUP', groupId });
    },
    [onAction],
  );

  const handleMergeFormationGroups = useCallback(
    (unitType: KingdomWarUnitType) => {
      setSelectedGroupId(`g-${unitType}-1`);
      void onAction({ type: 'MERGE_FORMATION_GROUPS', unitType });
    },
    [onAction],
  );

  const handleSetGroupFacing = useCallback(
    (groupId: string, facing: KingdomWarFacingDir) => {
      void onAction({ type: 'SET_GROUP_FACING', groupId, facing });
    },
    [onAction],
  );

  const handleSetBattleOrder = useCallback(
    (order: KingdomWarBattleOrder) => {
      playKingdomWarSfx(order === 'attack' ? 'attack' : 'click');
      const refUnit: KingdomWarUnitType = battleScope === 'all' ? 'infantry' : battleScope;
      const currentTarget =
        (selectedBattleGroupId
          ? privateState?.battleGroupOrders?.[selectedBattleGroupId]?.targetPlayerId
          : undefined) ??
        privateState?.battleOrders?.[refUnit]?.targetPlayerId ??
        null;
      void onAction({
        type: 'SET_BATTLE_ORDER',
        scope: battleScope,
        groupId: selectedBattleGroupId ?? undefined,
        order,
        targetPlayerId: currentTarget,
        moveTarget: null,
      });
    },
    [
      onAction,
      battleScope,
      selectedBattleGroupId,
      privateState?.battleGroupOrders,
      privateState?.battleOrders,
    ],
  );

  const handleToggleSfxMuted = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      setKingdomWarSfxMuted(next);
      if (!next) {
        playKingdomWarSfx('click');
      }
      return next;
    });
  }, []);

  const handleToggleMusicMuted = useCallback(() => {
    setMusicMuted((prev) => {
      const next = !prev;
      setKingdomWarMusicMuted(next);
      return next;
    });
  }, []);

  const handleSelectBattleTarget = useCallback(
    (targetPlayerId: string | null) => {
      const refUnit: KingdomWarUnitType = battleScope === 'all' ? 'infantry' : battleScope;
      const currentOrder =
        (selectedBattleGroupId
          ? privateState?.battleGroupOrders?.[selectedBattleGroupId]?.order
          : undefined) ??
        privateState?.battleOrders?.[refUnit]?.order ??
        'attack';
      void onAction({
        type: 'SET_BATTLE_ORDER',
        scope: battleScope,
        groupId: selectedBattleGroupId ?? undefined,
        order: currentOrder === 'retreat' && targetPlayerId ? 'attack' : currentOrder,
        targetPlayerId,
        moveTarget: null,
      });
    },
    [
      onAction,
      battleScope,
      selectedBattleGroupId,
      privateState?.battleGroupOrders,
      privateState?.battleOrders,
    ],
  );

  const handleProposeAlliance = useCallback(
    (targetPlayerId: string) => {
      void onAction({ type: 'PROPOSE_ALLIANCE', targetPlayerId });
    },
    [onAction],
  );

  const handleRespondAlliance = useCallback(
    (fromPlayerId: string, accept: boolean) => {
      void onAction({ type: 'RESPOND_ALLIANCE', fromPlayerId, accept });
    },
    [onAction],
  );

  const handleBreakAlliance = useCallback(
    (targetPlayerId: string) => {
      void onAction({ type: 'BREAK_ALLIANCE', targetPlayerId });
    },
    [onAction],
  );

  // Ortak türetilmiş veriler
  const resources = privateState?.resources ?? { wood: 0, gold: 0, food: 0 };
  const rates = privateState?.ratesPerMin ?? { wood: 0, gold: 0, food: 0 };
  const taskCounts = privateState?.taskCounts ?? { idle: 0, wood: 0, gold: 0, food: 0 };
  const unitCounts = privateState?.unitCounts ?? {
    infantry: 0,
    archer: 0,
    lancer: 0,
    shieldbearer: 0,
    monk: 0,
  };
  const scoutReports = privateState?.scoutReports ?? [];
  const scoutCooldownSec =
    privateState?.scoutCooldownEndsAt && privateState.scoutCooldownEndsAt > publicState.serverNow
      ? Math.ceil((privateState.scoutCooldownEndsAt - publicState.serverNow) / 1000)
      : 0;
  const scoutTargets = publicState.players.filter((p) => p.id !== currentPlayerId && !p.isRemoved);
  const townHallLevel = privateState?.townHallLevel ?? 1;
  const barracksLevel = privateState?.barracksLevel ?? 1;
  const barracksUpgrade = privateState?.barracksUpgrade ?? null;
  const nextBarracksSpec =
    barracksLevel < KINGDOM_WAR_BARRACKS_MAX_LEVEL
      ? KINGDOM_WAR_BARRACKS_LEVELS[(barracksLevel + 1) as 2 | 3]
      : null;
  const canAffordBarracksUpgrade =
    nextBarracksSpec !== null &&
    townHallLevel >= nextBarracksSpec.requiredTownHall &&
    resources.wood >= nextBarracksSpec.upgradeWoodCost &&
    resources.gold >= nextBarracksSpec.upgradeGoldCost;
  const gatherBonusPct = privateState?.gatherBonusPct ?? 0;
  const trainSpeedBonusPct = privateState?.trainSpeedBonusPct ?? 0;
  const farmLevel = privateState?.farmLevel ?? 0;
  const warehouseLevel = privateState?.warehouseLevel ?? 0;
  const economyBuild = privateState?.economyBuild ?? null;
  const expansionZones = privateState?.expansionZones ?? [];
  const researchedTechs = privateState?.researchedTechs ?? [];
  const maxTechPicks = privateState?.maxTechPicks ?? 3;
  const activeTechResearch = privateState?.activeTechResearch ?? null;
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
      ? KINGDOM_WAR_TOWN_HALL_LEVELS[(townHallLevel + 1) as 2 | 3 | 4]
      : null;

  const activeNodesByKind = { wood: 0, gold: 0, food: 0 };
  const remainingReservesByKind = { wood: 0, gold: 0, food: 0 };
  for (const n of privateState?.resourceNodes ?? []) {
    if (!n.depleted) {
      activeNodesByKind[n.kind] += 1;
      remainingReservesByKind[n.kind] += n.remaining;
    }
  }
  const hasLowResourceAlert =
    activeNodesByKind.wood <= 1 || activeNodesByKind.gold <= 1 || activeNodesByKind.food <= 1;
  const lockedZonesCount = expansionZones.filter((z) => !z.unlocked).length;
  const villagerTrainSec = Math.max(
    1,
    Math.round(((privateState?.villagerTrainMs ?? 10_000) / 1000) * 10) / 10,
  );
  const canUpgradeTownHall =
    privateState !== null &&
    nextTownHallSpec !== null &&
    townHallUpgrade === null &&
    resources.wood >= nextTownHallSpec.upgradeWoodCost &&
    resources.gold >= nextTownHallSpec.upgradeGoldCost &&
    !isActionPending;
  const readyBuildCount = (() => {
    if (!privateState || !isPreparation) return 0;
    let count = 0;
    if (
      nextTownHallSpec !== null &&
      townHallUpgrade === null &&
      resources.wood >= nextTownHallSpec.upgradeWoodCost &&
      resources.gold >= nextTownHallSpec.upgradeGoldCost
    ) {
      count += 1;
    }
    if (nextBarracksSpec !== null && barracksUpgrade === null && canAffordBarracksUpgrade) {
      count += 1;
    }
    if (economyBuild === null) {
      for (const kind of KINGDOM_WAR_ECONOMY_BUILDING_KINDS) {
        const curLv = kind === 'farm' ? farmLevel : warehouseLevel;
        if (curLv < KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL) {
          const nxt = KINGDOM_WAR_ECONOMY_BUILDING_SPECS[kind].levels[(curLv + 1) as 1 | 2 | 3];
          if (
            nxt &&
            townHallLevel >= nxt.requiredTownHall &&
            resources.wood >= nxt.woodCost &&
            resources.gold >= nxt.goldCost
          ) {
            count += 1;
          }
        }
      }
    }
    if (activeTechResearch === null && researchedTechs.length < maxTechPicks) {
      for (const tid of KINGDOM_WAR_TECH_IDS) {
        if (researchedTechs.includes(tid)) continue;
        const tSpec = KINGDOM_WAR_TECH_SPECS[tid];
        const prereqOk = !tSpec.prerequisite || researchedTechs.includes(tSpec.prerequisite);
        if (
          prereqOk &&
          townHallLevel >= tSpec.requiredTownHall &&
          resources.wood >= tSpec.woodCost &&
          resources.gold >= tSpec.goldCost
        ) {
          count += 1;
        }
      }
    }
    return count;
  })();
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
  const remainingSec = Math.ceil(safeRemainingMs / 1000);
  const isLowTime = safeRemainingMs <= 30_000;
  const showPrepFinalCountdown = isPreparation && safeRemainingMs > 0 && safeRemainingMs <= 30_000;
  const factionInfo = FACTION_META[factionColor];
  const myKingdomSpec = KINGDOM_WAR_KINGDOM_SPECS[privateState?.kingdomId ?? 'merchant'];
  const selectedVillager = selectedVillagerId
    ? (privateState?.villagers.find((v) => v.id === selectedVillagerId) ?? null)
    : null;
  const isSpectator = privateState?.isSpectator ?? false;
  const isEliminated = privateState?.isEliminated ?? false;
  const isFormationReady = privateState?.formationReady ?? false;
  const activePreset = privateState?.activePreset ?? null;

  // Savaş sırasında oyuncunun kendi yaşayan birim sayıları (birim tipine göre)
  const myAliveBattleCounts: Record<KingdomWarUnitType, number> = {
    infantry: 0,
    archer: 0,
    lancer: 0,
    shieldbearer: 0,
    monk: 0,
  };
  const myAliveByGroupId = new Map<string, number>();
  if (isBattle && publicState.battle) {
    for (const u of publicState.battle.units) {
      if (u.ownerId === currentPlayerId) {
        myAliveBattleCounts[u.unitType] += 1;
        myAliveByGroupId.set(u.groupId, (myAliveByGroupId.get(u.groupId) ?? 0) + 1);
      }
    }
  }
  const myTotalAliveBattleUnits =
    myAliveBattleCounts.infantry +
    myAliveBattleCounts.archer +
    myAliveBattleCounts.lancer +
    myAliveBattleCounts.shieldbearer +
    myAliveBattleCounts.monk;

  const formationGroups = privateState?.formationGroups ?? [];
  const activeFormationGroup =
    formationGroups.find((g) => g.id === selectedGroupId) ?? formationGroups[0] ?? null;
  const activeFormationTypeGroupCount = activeFormationGroup
    ? formationGroups.filter((g) => g.unitType === activeFormationGroup.unitType).length
    : 0;

  const activeBattleRefUnit: KingdomWarUnitType = battleScope === 'all' ? 'infantry' : battleScope;
  const activeBattleOrderState = (selectedBattleGroupId
    ? privateState?.battleGroupOrders?.[selectedBattleGroupId]
    : undefined) ??
    privateState?.battleOrders?.[activeBattleRefUnit] ?? {
      order: 'attack' as KingdomWarBattleOrder,
      targetPlayerId: null,
    };
  const alliedPlayerIds = privateState?.alliedPlayerIds ?? [];
  const alliedSet = new Set(alliedPlayerIds);
  const incomingAllianceProposals = privateState?.incomingAllianceProposals ?? [];
  const outgoingAllianceProposals = privateState?.outgoingAllianceProposals ?? [];
  const canUseAlliances =
    isArenaPhase &&
    (publicState.maxAllianceSize ?? 1) >= 2 &&
    publicState.players.length >= 3 &&
    !isSpectator &&
    !isEliminated;

  const livingEnemyPlayers = publicState.players.filter(
    (p) =>
      p.id !== currentPlayerId &&
      !alliedSet.has(p.id) &&
      !p.isEliminated &&
      !p.isRemoved &&
      p.aliveUnits > 0,
  );
  const allianceCandidates = publicState.players.filter(
    (p) => p.id !== currentPlayerId && !p.isRemoved && !p.isSpectator && !p.isEliminated,
  );
  const firstIncomingProposal = incomingAllianceProposals[0] ?? null;
  const firstIncomingSender = firstIncomingProposal
    ? publicState.players.find((p) => p.id === firstIncomingProposal.fromPlayerId)
    : null;

  const summary = publicState.finalSummary ?? [];
  const winnerSet = new Set(publicState.winnerIds);

  const sfxToggleButton = (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={handleToggleMusicMuted}
        aria-label={musicMuted ? 'Fon müziğini aç' : 'Fon müziğini kapat'}
        title={musicMuted ? 'Müzik Kapalı' : 'Müzik Açık'}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
          musicMuted
            ? 'border-white/15 bg-white/5 text-slate-400 hover:bg-white/15'
            : 'border-sky-400/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
        }`}
      >
        <Music className={`h-4 w-4 ${musicMuted ? 'opacity-45' : ''}`} />
      </button>
      <button
        type="button"
        onClick={handleToggleSfxMuted}
        aria-label={sfxMuted ? 'Ses efektlerini aç' : 'Ses efektlerini kapat'}
        title={sfxMuted ? 'Efektler Kapalı' : 'Efektler Açık'}
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
          sfxMuted
            ? 'border-white/15 bg-white/5 text-slate-400 hover:bg-white/15'
            : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
        }`}
      >
        {sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </div>
  );

  const fullscreenToggleButton = (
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
  );

  return (
    <div
      ref={shellRef}
      className={
        isAnyFullscreen
          ? 'fixed inset-0 z-[100] flex h-[100dvh] w-[100dvw] flex-col overflow-hidden overscroll-none bg-[#1b6d85] text-white select-none'
          : 'relative flex h-[min(78dvh,720px)] min-h-[340px] w-full flex-col overflow-hidden rounded-2xl border border-amber-300/30 bg-[#1b6d85] text-white shadow-2xl select-none'
      }
    >
      {/* ==================== GAME_OVER SKOR EKRANI (Tam ekran & sahte tam ekran destekli) ==================== */}
      {isGameOver ? (
        <>
          <header
            style={
              isAnyFullscreen
                ? {
                    paddingTop: 'env(safe-area-inset-top)',
                    paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
                    paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
                  }
                : undefined
            }
            className="z-20 flex min-h-11 shrink-0 items-center justify-between gap-2 border-b border-amber-300/20 bg-slate-950/90 px-3 backdrop-blur-md"
          >
            <div className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span className="font-display text-sm font-black text-white">
                Krallıkların Savaşı · Sonuç Özeti
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {sfxToggleButton}
              {fullscreenToggleButton}
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-[#0b0917] p-3 sm:p-5">
            <section className="party-card flex flex-col items-center gap-2 border-amber-400/35 bg-gradient-to-b from-amber-500/15 to-[#120e2e]/95 p-4 text-center">
              <Crown className="h-8 w-8 text-amber-300" aria-hidden="true" />
              <h2 className="font-display text-xl font-black text-white sm:text-2xl">
                {publicState.winnerIds.length > 1
                  ? '🤝 İttifak Zaferi!'
                  : publicState.winnerIds.length === 1
                    ? `👑 Zafer: ${
                        summary.find((r) => r.playerId === publicState.winnerIds[0])?.nickname ??
                        'Kazanan'
                      }`
                    : 'Krallıkların Savaşı — Tamamlandı!'}
              </h2>
              {publicState.statusMessage ? (
                <p className="max-w-lg text-sm font-medium text-amber-100/90">
                  {publicState.statusMessage}
                </p>
              ) : null}
            </section>

            <section className="party-card flex flex-col gap-2.5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-300">
                <span>Krallık Sıralaması ve Savaş İstatistikleri</span>
                <span>Öldürülen · Kayıp · Toplanan Kaynaklar</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {summary.map((row, index) => {
                  const faction = FACTION_META[row.factionColor];
                  const isWinner = winnerSet.has(row.playerId);
                  const isSelf = row.playerId === currentPlayerId;

                  return (
                    <div
                      key={row.playerId}
                      className={`flex flex-col gap-2 rounded-2xl border p-3 ${
                        isWinner
                          ? 'border-amber-400/60 bg-amber-500/15'
                          : 'border-white/15 bg-white/5'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 font-display text-sm font-black text-amber-200">
                            {isWinner ? '👑' : index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <PlayerBadge
                              playerId={row.playerId}
                              nickname={row.nickname}
                              isSelf={isSelf}
                              size="sm"
                              subtitle={`${faction.label} · ${KINGDOM_WAR_KINGDOM_SPECS[row.kingdomId].emoji} ${KINGDOM_WAR_KINGDOM_SPECS[row.kingdomId].name} · Sv.${row.townHallLevel}${
                                row.isEliminated ? ' · Elendi' : ''
                              }`}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
                          <span
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-1 text-emerald-200"
                            title="Öldürülen düşman askeri"
                          >
                            <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{row.kills} öldürülen</span>
                          </span>
                          <span
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-rose-200"
                            title="Kaybedilen asker"
                          >
                            <Skull className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{row.losses} kayıp</span>
                          </span>
                          {row.aliveUnits > 0 ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-sky-100"
                              title="Hayatta kalan asker ve toplam can"
                            >
                              <span>
                                {row.aliveUnits} kalan ({row.remainingHp} can)
                              </span>
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] font-bold text-slate-300">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-400">Toplanan:</span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                            <Trees className="h-3 w-3" aria-hidden="true" />
                            {row.totalWoodGathered} odun
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-200">
                            <Coins className="h-3 w-3" aria-hidden="true" />
                            {row.totalGoldGathered} altın
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-rose-200">
                            <Wheat className="h-3 w-3" aria-hidden="true" />
                            {row.totalFoodGathered} yiyecek
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-white/10 px-2 py-0.5 text-slate-200">
                            Üretilen: {row.unitCounts.infantry}P / {row.unitCounts.archer}O /{' '}
                            {row.unitCounts.lancer}M / {row.unitCounts.shieldbearer ?? 0}K /{' '}
                            {row.unitCounts.monk ?? 0}Ş
                            {row.eliteCount > 0 ? ` · ⭐${row.eliteCount} Elit` : ''}
                          </span>
                          <span className="rounded-md bg-white/15 px-2 py-0.5 font-black text-white">
                            {row.score} puan
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {isHost ? (
              <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2">
                {onPlayAgain ? (
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void onPlayAgain()}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 font-display text-base font-black text-slate-950 shadow-lg transition hover:brightness-105 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Tekrar Oyna
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => void onReturnToLobby()}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 font-display text-base font-black shadow-lg transition hover:brightness-105 disabled:opacity-50 ${
                    onPlayAgain
                      ? 'border border-white/20 bg-white/10 text-white hover:bg-white/15'
                      : 'col-span-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Lobiye Dön
                </button>
              </div>
            ) : (
              <p className="text-center text-xs font-semibold text-slate-300">
                Host yeni maç başlatabilir veya lobiye dönebilir.
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          {/* ==================== ÜST İNCE ÇUBUK (TINY SWORDS ORTAÇAĞ OYUN HUD'U) ==================== */}
          <header
            style={{
              backgroundImage:
                'linear-gradient(180deg, rgba(35, 22, 13, 0.94) 0%, rgba(20, 13, 9, 0.96) 100%), url(/images/games/kingdom-war/ui/wood-table.png)',
              backgroundSize: 'auto, 160px 160px',
              ...(isAnyFullscreen
                ? {
                    paddingTop: 'env(safe-area-inset-top)',
                    paddingLeft: 'max(0.625rem, env(safe-area-inset-left))',
                    paddingRight: 'max(0.625rem, env(safe-area-inset-right))',
                  }
                : {}),
            }}
            className="z-20 flex min-h-11 shrink-0 items-center justify-between gap-2 border-b-2 border-amber-500/45 px-2.5 shadow-[0_4px_18px_rgba(0,0,0,0.55)] backdrop-blur-md [@media(max-height:480px)]:min-h-9"
          >
            {isPreparation ? (
              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
                <span
                  className={`hidden items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold shadow-inner md:inline-flex ${factionInfo.badgeClass}`}
                  title={myKingdomSpec.bonusSummary}
                >
                  <img
                    src={`/images/games/kingdom-war/ui/avatar-${factionColor}.png`}
                    alt=""
                    aria-hidden="true"
                    className="h-5 w-5 rounded border border-amber-300/60 bg-slate-900/70 object-cover [image-rendering:pixelated]"
                  />
                  {myKingdomSpec.emoji} {myKingdomSpec.name}
                </span>

                <div
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/12 px-2 py-0.5 text-xs font-black text-emerald-200"
                  title="Odun ve dakikalık üretim"
                >
                  <Trees className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>{resources.wood}</span>
                  <span className="text-[10px] font-semibold text-emerald-300/80">
                    +{rates.wood}/dk
                  </span>
                </div>

                <div
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-xs font-black text-amber-200"
                  title="Altın ve dakikalık üretim"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>{resources.gold}</span>
                  <span className="text-[10px] font-semibold text-amber-300/80">
                    +{rates.gold}/dk
                  </span>
                </div>

                <div
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/25 bg-rose-500/12 px-2 py-0.5 text-xs font-black text-rose-200"
                  title="Yiyecek ve dakikalık üretim"
                >
                  <Wheat className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                  <span>{resources.food}</span>
                  <span className="text-[10px] font-semibold text-rose-300/80">
                    +{rates.food}/dk
                  </span>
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
            ) : isFormation ? (
              /* FORMATION ÜST ÇUBUK */
              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-950/80 px-2.5 py-0.5 text-xs font-black text-amber-100 shadow-inner">
                  <img
                    src="/images/games/kingdom-war/ui/swords.png"
                    alt=""
                    aria-hidden="true"
                    className="h-4 w-4 object-contain [image-rendering:pixelated]"
                  />
                  Ordu Dizilimi
                </span>
                <span
                  className={`hidden items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold sm:inline-flex ${factionInfo.badgeClass}`}
                >
                  <img
                    src={`/images/games/kingdom-war/ui/avatar-${factionColor}.png`}
                    alt=""
                    aria-hidden="true"
                    className="h-4 w-4 rounded border border-amber-300/50 object-cover [image-rendering:pixelated]"
                  />
                  {factionInfo.label}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-xs font-black text-emerald-200">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Hazır {publicState.formationReadyCount}/{publicState.formationActiveCount}
                </span>
                {isSpectator ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-400/40 bg-slate-500/20 px-2 py-0.5 text-xs font-bold text-slate-200">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    İzleyici
                  </span>
                ) : null}
              </div>
            ) : (
              /* BATTLE ÜST ÇUBUK: Canlı ordu durumları + Tiny Swords kılıç & komutan portreleri */
              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-400/65 bg-rose-950/85 px-2 py-0.5 text-xs font-black text-rose-100 shadow-inner">
                  <img
                    src="/images/games/kingdom-war/ui/swords.png"
                    alt=""
                    aria-hidden="true"
                    className="h-4 w-4 object-contain [image-rendering:pixelated]"
                  />
                  Savaş
                </span>
                {publicState.players.map((p) => {
                  const meta = FACTION_META[p.factionColor];
                  const isSelf = p.id === currentPlayerId;
                  const isAlly = alliedSet.has(p.id);
                  return (
                    <span
                      key={p.id}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${
                        p.isEliminated || p.aliveUnits <= 0
                          ? 'border-white/10 bg-slate-900/70 text-slate-400 line-through'
                          : isSelf
                            ? `${meta.badgeClass} ring-1 ring-amber-300/60`
                            : isAlly
                              ? `${meta.badgeClass} ring-1 ring-emerald-300/70`
                              : meta.badgeClass
                      }`}
                    >
                      <img
                        src={`/images/games/kingdom-war/ui/avatar-${p.factionColor}.png`}
                        alt=""
                        aria-hidden="true"
                        className="h-4 w-4 rounded border border-white/25 object-cover [image-rendering:pixelated]"
                      />
                      {isAlly ? <span aria-label="Müttefik">🤝</span> : null}
                      <span className="max-w-[72px] truncate">{p.nickname}</span>
                      {p.isEliminated || p.aliveUnits <= 0 ? (
                        <Skull className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      ) : (
                        <span className="font-mono text-white">⚔{p.aliveUnits}</span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1.5">
              <div
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-xs font-black ${
                  isLowTime
                    ? 'animate-pulse border-rose-400/60 bg-rose-500/25 text-rose-100'
                    : 'border-white/20 bg-white/10 text-white'
                }`}
                aria-label="Kalan süre"
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{formatClock(safeRemainingMs)}</span>
              </div>

              {isPreparation || isFormation ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsTownHallOpen(false);
                    setIsBarracksOpen(false);
                    setIsEconomyOpen(false);
                    setIsBlacksmithOpen(false);
                    setIsZonesOpen(false);
                    setIsAllianceOpen(false);
                    setIsScoutOpen((prev) => !prev);
                    setHasOpenedBuildingOnce(true);
                  }}
                  aria-label="Keşif ve gözcü raporları panelini aç"
                  title={`Keşif (${KINGDOM_WAR_SCOUT_COST_GOLD} Altın)`}
                  className={`relative inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-1.5 text-[11px] font-extrabold transition ${
                    isScoutOpen
                      ? 'border-violet-300/70 bg-violet-500/25 text-violet-100'
                      : scoutReports.length > 0
                        ? 'border-violet-400/45 bg-violet-500/15 text-violet-100 hover:bg-violet-500/25'
                        : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                  }`}
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden lg:inline">Keşif</span>
                  {scoutReports.length > 0 ? (
                    <span className="rounded bg-violet-400/30 px-1 text-[10px] font-black text-violet-100">
                      {scoutReports.length}
                    </span>
                  ) : null}
                </button>
              ) : null}

              {canUseAlliances ? (
                <button
                  type="button"
                  onClick={() => setIsAllianceOpen((prev) => !prev)}
                  aria-label="İttifak panelini aç"
                  title="İttifak Yönetimi"
                  className={`relative inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-extrabold transition ${
                    isAllianceOpen || incomingAllianceProposals.length > 0
                      ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
                      : alliedPlayerIds.length > 0
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                  }`}
                >
                  <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">İttifak</span>
                  {incomingAllianceProposals.length > 0 ? (
                    <span className="flex h-4 min-w-4 animate-pulse items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-950">
                      {incomingAllianceProposals.length}
                    </span>
                  ) : alliedPlayerIds.length > 0 ? (
                    <span className="rounded bg-emerald-400/30 px-1 text-[10px] font-black text-emerald-100">
                      {alliedPlayerIds.length}
                    </span>
                  ) : null}
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleCenterCamera}
                aria-label={
                  isPreparation
                    ? 'Kamerayı kaleye ortala'
                    : isBattle
                      ? 'Kamerayı savaş meydanına ortala'
                      : 'Kamerayı bölgeme ortala'
                }
                title={
                  isPreparation ? 'Kaleye Ortala' : isBattle ? 'Arenayı Ortala' : 'Bölgeme Ortala'
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-100 hover:bg-white/20"
              >
                <LocateFixed className="h-4 w-4" />
              </button>

              {isPreparation ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTownHallOpen(false);
                      setIsBarracksOpen(false);
                      setIsBlacksmithOpen(false);
                      setIsZonesOpen(false);
                      setIsEconomyOpen((prev) => !prev);
                      setHasOpenedBuildingOnce(true);
                    }}
                    aria-label="Çiftlik ve Depo panelini aç"
                    title="Çiftlik & Depo"
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-1.5 text-[11px] font-extrabold transition ${
                      isEconomyOpen || economyBuild
                        ? 'border-emerald-300/65 bg-emerald-500/25 text-emerald-100'
                        : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                    }`}
                  >
                    <Home className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">Ekonomi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTownHallOpen(false);
                      setIsBarracksOpen(false);
                      setIsEconomyOpen(false);
                      setIsZonesOpen(false);
                      setIsBlacksmithOpen((prev) => !prev);
                      setHasOpenedBuildingOnce(true);
                    }}
                    aria-label="Demirci teknoloji panelini aç"
                    title="Demirci Teknolojileri"
                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-1.5 text-[11px] font-extrabold transition ${
                      isBlacksmithOpen || activeTechResearch
                        ? 'border-orange-300/65 bg-orange-500/25 text-orange-100'
                        : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                    }`}
                  >
                    <Hammer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="text-[10px]">
                      {researchedTechs.length}/{maxTechPicks}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTownHallOpen(false);
                      setIsBarracksOpen(false);
                      setIsEconomyOpen(false);
                      setIsBlacksmithOpen(false);
                      setIsZonesOpen((prev) => !prev);
                      setHasOpenedBuildingOnce(true);
                    }}
                    aria-label="Yeni kaynak alanları panelini aç"
                    title="Yeni Kaynak Alanları"
                    className={`relative inline-flex h-8 items-center justify-center gap-1 rounded-lg border px-1.5 text-[11px] font-extrabold transition ${
                      isZonesOpen
                        ? 'border-amber-300/65 bg-amber-500/25 text-amber-100'
                        : hasLowResourceAlert && lockedZonesCount > 0
                          ? 'animate-pulse border-rose-400/70 bg-rose-500/25 text-rose-100'
                          : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden lg:inline">Alanlar</span>
                  </button>
                </>
              ) : null}

              {isPreparation ? (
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
              ) : null}

              {sfxToggleButton}

              {fullscreenToggleButton}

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

          {/* ==================== HARİTA ALANI ==================== */}
          <main className="relative min-h-0 flex-1 overflow-hidden">
            <div
              ref={canvasHostRef}
              className="h-full w-full touch-none"
              aria-label={isPreparation ? 'Krallık haritası' : 'Ortak savaş arenası'}
            />

            {!sceneReady ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0d3b52]/90">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-300 border-t-transparent" />
                <p className="text-sm font-bold text-amber-100">
                  {isPreparation ? 'Krallık haritası yükleniyor…' : 'Ortak arena hazırlanıyor…'}
                </p>
              </div>
            ) : null}

            {/* Geçici ?debug=1 dokunma nesne denetleyicisi & konsol hata paneli */}
            {debugMode ? (
              <KingdomWarDebugPanel
                snapshot={debugSnapshot}
                consoleEntries={debugConsoleEntries}
                inspectOnly={debugInspectOnly}
                isPseudoFullscreen={isPseudoFullscreen}
                isNativeFullscreen={isNativeFullscreen}
                onToggleInspectOnly={() => setDebugInspectOnly((prev) => !prev)}
                onClearConsole={() => setDebugConsoleEntries([])}
              />
            ) : null}

            {/* Hazırlığın son 30 saniyesinde "Orduyu topla!" geri sayım şeridi */}
            {showPrepFinalCountdown ? (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-rose-300/70 bg-rose-950/92 px-4 py-1 text-xs font-black text-amber-100 shadow-lg backdrop-blur animate-pulse"
              >
                <Swords className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>Orduyu topla! · {remainingSec} sn</span>
              </div>
            ) : null}

            {/* İlk kez bina ipucu (PREPARATION) */}
            {isPreparation &&
            sceneReady &&
            !hasOpenedBuildingOnce &&
            !isBarracksOpen &&
            !isTownHallOpen &&
            !isEconomyOpen &&
            !isBlacksmithOpen &&
            !isZonesOpen &&
            !showQuickHelp &&
            !showPrepFinalCountdown ? (
              <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-xl border border-amber-300/35 bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow backdrop-blur">
                Binalara dokun: 👑 Yönetim · ⚔️ Kışla · 🌾 Çiftlik · 📦 Depo · ⚒️ Demirci
              </div>
            ) : null}

            {/* FORMATION seçili grup yönlendirme ipucu */}
            {isFormation && sceneReady && !isSpectator && !localZoneWarning ? (
              <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 rounded-xl border border-amber-300/40 bg-slate-950/78 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow backdrop-blur">
                {selectedUnitType
                  ? `${KINGDOM_WAR_UNIT_SPECS[selectedUnitType].name} grubu seçili · Kendi bölgene dokunarak yerleştir`
                  : 'Yerleştirmek için alttan bir asker grubu seç'}
              </div>
            ) : null}

            {/* Sağ üst kompakt yakınlaştırma tuşları (safe-area yalnızca buton konumunda) */}
            <div
              style={
                isAnyFullscreen ? { right: 'max(0.625rem, env(safe-area-inset-right))' } : undefined
              }
              className="pointer-events-auto absolute top-2.5 right-2.5 z-10 flex flex-col gap-1.5"
            >
              <button
                type="button"
                onClick={() => handleZoom(0.2)}
                aria-label="Haritayı yakınlaştır"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white shadow backdrop-blur hover:bg-slate-900"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoom(-0.2)}
                aria-label="Haritayı uzaklaştır"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/75 text-white shadow backdrop-blur hover:bg-slate-900"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
            </div>

            {/* PREPARATION — Yönetim Binası yükseltme rozeti */}
            {isPreparation && townHallUpgrade && !isTownHallOpen ? (
              <button
                type="button"
                style={
                  isAnyFullscreen ? { left: 'max(0.625rem, env(safe-area-inset-left))' } : undefined
                }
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
                <ArrowUpCircle
                  className="relative h-3.5 w-3.5 text-emerald-300"
                  aria-hidden="true"
                />
                <span className="relative">
                  Yönetim Sv.{townHallUpgrade.targetLevel} · {upgradeSecLeft}s
                </span>
              </button>
            ) : null}

            {/* PREPARATION — Kışla üretim rozeti */}
            {isPreparation && headBarracks && !isBarracksOpen ? (
              <button
                type="button"
                style={
                  isAnyFullscreen
                    ? { right: 'max(0.625rem, env(safe-area-inset-right))' }
                    : undefined
                }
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
                className="absolute bottom-2.5 left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-sky-300/50 bg-slate-950/92 px-3 py-1.5 text-[11px] font-bold text-sky-100 shadow-lg backdrop-blur"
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

            {/* Kısa canlı savaş / ittifak bildirim şeritleri (dokunuşları engellemez) */}
            {liveAlerts.length > 0 && !firstIncomingProposal ? (
              <div
                aria-live="polite"
                className="pointer-events-none absolute top-2.5 left-1/2 z-25 flex -translate-x-1/2 flex-col items-center gap-1"
              >
                {liveAlerts.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-full border px-3.5 py-1 text-xs font-black shadow-lg backdrop-blur ${
                      item.tone === 'danger'
                        ? 'border-rose-300/70 bg-rose-950/92 text-rose-100'
                        : 'border-emerald-300/60 bg-slate-950/90 text-emerald-100'
                    }`}
                  >
                    {item.message}
                  </div>
                ))}
              </div>
            ) : null}

            {/* Gelen İttifak Teklifi Anlık Şeridi (FORMATION / BATTLE, 3+ oyuncu) */}
            {canUseAlliances && firstIncomingProposal && firstIncomingSender && !isAllianceOpen ? (
              <div
                role="status"
                aria-live="polite"
                className="absolute top-2.5 left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-2xl border border-emerald-300/65 bg-slate-950/94 px-3 py-1.5 text-xs font-extrabold text-emerald-100 shadow-2xl backdrop-blur-md"
              >
                <Handshake className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                <span className="truncate">
                  {firstIncomingSender.nickname} ittifak teklif ediyor!
                </span>
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => handleRespondAlliance(firstIncomingProposal.fromPlayerId, true)}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-xl bg-emerald-400 px-3 text-xs font-black text-slate-950 transition active:scale-95 disabled:opacity-50"
                >
                  Kabul
                </button>
                <button
                  type="button"
                  disabled={isActionPending}
                  onClick={() => handleRespondAlliance(firstIncomingProposal.fromPlayerId, false)}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-xl border border-rose-400/50 bg-rose-500/20 px-2.5 text-xs font-black text-rose-100 transition active:scale-95 disabled:opacity-50"
                >
                  Reddet
                </button>
              </div>
            ) : null}

            {/* İTTİFAK YÖNETİM PANELİ (FORMATION & BATTLE, 3+ oyuncu) */}
            {canUseAlliances && isAllianceOpen ? (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/45 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="İttifak panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsAllianceOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsAllianceOpen(false);
                  }}
                  className="absolute inset-0 cursor-default"
                />
                <section
                  role="dialog"
                  aria-label="İttifak yönetimi"
                  className="relative z-10 flex max-h-full w-full max-w-sm flex-col gap-2.5 overflow-y-auto rounded-2xl border border-emerald-300/45 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Handshake className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      <h2 className="font-display text-sm font-black text-white">
                        İttifak (Maks. {publicState.maxAllianceSize} Krallık)
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAllianceOpen(false)}
                      aria-label="İttifak panelini kapat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-[11px] font-medium text-slate-300">
                    Müttefik ordular birbirine vurmaz ve ayakta kalan tek ittifak ortak kazanır.
                  </p>

                  <div className="flex flex-col gap-1.5">
                    {allianceCandidates.map((other) => {
                      const meta = FACTION_META[other.factionColor];
                      const isAlly = alliedSet.has(other.id);
                      const hasIncoming = incomingAllianceProposals.some(
                        (p) => p.fromPlayerId === other.id,
                      );
                      const hasOutgoing = outgoingAllianceProposals.some(
                        (p) => p.toPlayerId === other.id,
                      );
                      const otherAlliedCount = publicState.alliances.filter(
                        ([a, b]) => a === other.id || b === other.id,
                      ).length;
                      const mySize = alliedPlayerIds.length + 1;
                      const otherSize = otherAlliedCount + 1;
                      const capReached = mySize + otherSize > publicState.maxAllianceSize;

                      return (
                        <div
                          key={other.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-black text-white">
                                {other.nickname}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-300">
                                {isAlly
                                  ? '🤝 Müttefik'
                                  : hasIncoming
                                    ? 'Teklif gönderdi'
                                    : hasOutgoing
                                      ? 'Yanıt bekleniyor…'
                                      : meta.label}
                              </div>
                            </div>
                          </div>

                          {isAlly ? (
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={() => handleBreakAlliance(other.id)}
                              className="inline-flex min-h-10 shrink-0 items-center rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 text-xs font-black text-rose-100 hover:bg-rose-500/35 disabled:opacity-45"
                            >
                              Boz
                            </button>
                          ) : hasIncoming ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={isActionPending || capReached}
                                onClick={() => handleRespondAlliance(other.id, true)}
                                className="inline-flex min-h-10 items-center rounded-xl bg-emerald-400 px-2.5 text-xs font-black text-slate-950 disabled:opacity-45"
                              >
                                Kabul
                              </button>
                              <button
                                type="button"
                                disabled={isActionPending}
                                onClick={() => handleRespondAlliance(other.id, false)}
                                className="inline-flex min-h-10 items-center rounded-xl border border-rose-400/50 bg-rose-500/20 px-2 text-xs font-black text-rose-100 disabled:opacity-45"
                              >
                                Ret
                              </button>
                            </div>
                          ) : hasOutgoing ? (
                            <span className="rounded-lg border border-amber-300/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                              Gönderildi
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={isActionPending || capReached}
                              onClick={() => handleProposeAlliance(other.id)}
                              className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                            >
                              {capReached ? 'Sınır Dolu' : 'Teklif Et'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : null}

            {/* Bölge dışı dokunma uyarısı ("Kendi bölgene yerleştir") veya sunucu hatası */}
            {localZoneWarning || actionError ? (
              <div
                role="alert"
                className="absolute top-2.5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-400/60 bg-rose-950/94 px-3.5 py-1.5 text-xs font-extrabold text-rose-100 shadow-lg backdrop-blur"
              >
                <span>{localZoneWarning ?? actionError}</span>
                {!localZoneWarning && onClearError ? (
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

            {/* Kısa yardım kartı (PREPARATION) */}
            {isPreparation && showQuickHelp ? (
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
                  <li>
                    Kaynaklar (ağaç, altın, sürü) tükenir — bitmeden Kuzey Ormanı, Doğu Madeni ve
                    Güney Ovası alanlarını aç.
                  </li>
                  <li>
                    👑 Yönetim Binası Sv.1-4: her seviye üretim hızını +%15 artırır; Çiftlik, Depo
                    ve Demirci (sınırlı teknoloji seçimi) ile ekonomini özelleştir.
                  </li>
                  <li>
                    ⚔️ Kışla: Piyade, Okçu, Mızraklı, Sv.2 Kalkanlı (oklara dayanıklı), Sv.3 Keşiş
                    (iyileştirir) ve Sv.3 Elit birimler. 🔭 Gözcü Kulesinden altınla rakibi keşfet.
                  </li>
                  <li>
                    Ortak arenada grupları böl, cephe yönü ver; Okçu Tepesi (+menzil/+hasar) ve
                    Orman (yavaşlatır) kullan. Yandan +%25, arkadan +%50 hasar!
                  </li>
                </ul>
              </div>
            ) : null}

            {/* YÖNETİM BİNASI PANELİ (PREPARATION) */}
            {isPreparation && isTownHallOpen ? (
              <div className="absolute inset-0 z-20 flex items-center justify-start bg-slate-950/35 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="Yönetim Binası panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsTownHallOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsTownHallOpen(false);
                  }}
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
                        {privateState?.villagerCostFood ?? 50} yiyecek · {villagerTrainSec} sn
                        {trainSpeedBonusPct > 0 ? ` (%${trainSpeedBonusPct} hızlı)` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsTownHallOpen(false);
                        setIsBarracksOpen(false);
                        setIsBlacksmithOpen(false);
                        setIsEconomyOpen(false);
                        setIsZonesOpen(false);
                        setIsScoutOpen(false);
                        setSelectedVillagerId(null);
                        setIsBuildMenuOpen(true);
                      }}
                      aria-label="İnşa ve Araştır menüsünü aç"
                      className="relative flex min-h-11 min-w-[116px] flex-col items-center justify-center rounded-xl border border-emerald-300/55 bg-gradient-to-r from-emerald-500/25 to-teal-500/25 px-2.5 py-0.5 text-emerald-100 shadow-md transition active:scale-95 hover:from-emerald-500/35 hover:to-teal-500/35 sm:min-w-[138px] [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:min-w-[104px] [@media(max-height:480px)]:px-2"
                    >
                      <span className="flex items-center gap-1 text-xs font-black [@media(max-height:480px)]:text-[11px]">
                        <Hammer className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        <span>İnşa / Araştır</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-200/85 [@media(max-height:480px)]:hidden">
                        Bina · Yükseltme · Tech
                      </span>
                      {readyBuildCount > 0 ? (
                        <span
                          aria-label={`${readyBuildCount} hazır yükseltme veya araştırma`}
                          className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-emerald-200 bg-emerald-400 px-1 text-[10px] font-black text-slate-950 shadow"
                        >
                          ⬆{readyBuildCount}
                        </span>
                      ) : null}
                    </button>

                    <button
                      type="button"
                      disabled={!canTrainVillager || isActionPending}
                      onClick={handleTrainVillager}
                      className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 text-xs font-black text-slate-950 shadow transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                    >
                      Eğit
                    </button>
                  </div>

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
                        İptal Et (+{townHallUpgrade.woodCost} odun, +{townHallUpgrade.goldCost}{' '}
                        altın)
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
                        Nüfus {population.max} → {population.max + 10} · Toplama +%
                        {nextTownHallSpec.gatherBonusPct} · Üretim %
                        {nextTownHallSpec.trainSpeedBonusPct} hızlı
                      </p>
                      <p className="text-[10px] font-medium text-slate-300">
                        {nextTownHallSpec.unlocksSummary}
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
                      👑 Maksimum Seviye (Sv.4) · Nüfus +
                      {KINGDOM_WAR_TOWN_HALL_LEVELS[4].populationBonus} · Üretim %45 Hızlı
                    </div>
                  )}
                </section>
              </div>
            ) : null}

            {/* ÇİFTLİK & DEPO EKONOMİ BİNALARI PANELİ (PREPARATION) */}
            {isPreparation && isEconomyOpen ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="Ekonomi binaları panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsEconomyOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsEconomyOpen(false);
                  }}
                  className="absolute inset-0 cursor-default"
                />
                <section
                  role="dialog"
                  aria-label="Çiftlik ve Depo"
                  className="relative z-10 flex max-h-full w-full max-w-sm flex-col gap-2.5 overflow-y-auto rounded-2xl border border-emerald-300/45 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      <h2 className="font-display text-sm font-black text-white">
                        Çiftlik &amp; Depo
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEconomyOpen(false)}
                      aria-label="Ekonomi binaları panelini kapat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {economyBuild ? (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 p-2.5">
                      <div className="flex items-center justify-between text-xs font-black text-emerald-100">
                        <span>
                          {KINGDOM_WAR_ECONOMY_BUILDING_SPECS[economyBuild.kind].emoji}{' '}
                          {KINGDOM_WAR_ECONOMY_BUILDING_SPECS[economyBuild.kind].name} Sv.
                          {economyBuild.targetLevel} inşa ediliyor…
                        </span>
                        <span className="font-mono">
                          {Math.ceil(economyBuild.remainingMs / 1000)} sn
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isActionPending}
                        onClick={handleCancelEconomyBuilding}
                        className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 text-xs font-extrabold text-rose-100 hover:bg-rose-500/35"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        İptal Et (+{economyBuild.woodCost} odun, +{economyBuild.goldCost} altın)
                      </button>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2">
                    {KINGDOM_WAR_ECONOMY_BUILDING_KINDS.map((kind) => {
                      const meta = KINGDOM_WAR_ECONOMY_BUILDING_SPECS[kind];
                      const currentLvl = kind === 'farm' ? farmLevel : warehouseLevel;
                      const nextLvl =
                        currentLvl < KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL
                          ? ((currentLvl + 1) as 1 | 2 | 3)
                          : null;
                      const nextSpec = nextLvl ? meta.levels[nextLvl] : null;
                      const currentSpec =
                        currentLvl > 0 ? meta.levels[currentLvl as 1 | 2 | 3] : null;
                      const thLocked =
                        nextSpec !== null && townHallLevel < nextSpec.requiredTownHall;
                      const affordable =
                        nextSpec !== null &&
                        resources.wood >= nextSpec.woodCost &&
                        resources.gold >= nextSpec.goldCost;
                      const canBuild =
                        nextSpec !== null &&
                        economyBuild === null &&
                        !thLocked &&
                        affordable &&
                        !isActionPending;

                      return (
                        <div
                          key={kind}
                          className="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-white/5 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-white">
                              {meta.emoji} {meta.name} ·{' '}
                              <span className="text-emerald-300">
                                {currentLvl > 0 ? `Sv.${currentLvl}` : 'İnşa Edilmedi'}
                              </span>
                            </span>
                            {currentSpec ? (
                              <span className="text-[10px] font-bold text-slate-300">
                                {currentSpec.summary}
                              </span>
                            ) : null}
                          </div>

                          {nextSpec ? (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-col gap-0.5 text-[11px]">
                                <span className="font-semibold text-emerald-200">
                                  Sv.{nextSpec.level}: {nextSpec.summary}
                                </span>
                                <span className="text-[10px] font-bold text-slate-300">
                                  <span
                                    className={
                                      resources.wood >= nextSpec.woodCost
                                        ? 'text-emerald-200'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {nextSpec.woodCost} odun
                                  </span>{' '}
                                  ·{' '}
                                  <span
                                    className={
                                      resources.gold >= nextSpec.goldCost
                                        ? 'text-amber-200'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {nextSpec.goldCost} altın
                                  </span>{' '}
                                  · {Math.round(nextSpec.buildMs / 1000)} sn
                                  {thLocked
                                    ? ` · Yönetim Sv.${nextSpec.requiredTownHall} şart`
                                    : ''}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={!canBuild}
                                onClick={() => handleBuildEconomyBuilding(kind)}
                                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-xs font-black text-slate-950 transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                              >
                                {currentLvl === 0 ? 'İnşa Et' : `Sv.${nextSpec.level}`}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-200">
                              ✓ Maksimum Seviye (Sv.3)
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : null}

            {/* DEMİRCİ TEKNOLOJİ PANELİ (PREPARATION) */}
            {isPreparation && isBlacksmithOpen ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/40 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="Demirci panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsBlacksmithOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsBlacksmithOpen(false);
                  }}
                  className="absolute inset-0 cursor-default"
                />
                <section
                  role="dialog"
                  aria-label="Demirci Teknolojileri"
                  className="relative z-10 flex max-h-full w-full max-w-md flex-col gap-2 overflow-y-auto rounded-2xl border border-orange-300/45 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Hammer className="h-4 w-4 text-orange-300" aria-hidden="true" />
                      <h2 className="font-display text-sm font-black text-white">
                        Demirci · Teknolojiler ({researchedTechs.length}/{maxTechPicks})
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBlacksmithOpen(false)}
                      aria-label="Demirci panelini kapat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-[11px] font-semibold text-orange-100/90">
                    Bu maçta en fazla <strong>{maxTechPicks}</strong> teknoloji seçebilirsin — tüm
                    dallar aynı anda alınamaz, stratejini seç!
                  </p>

                  {activeTechResearch ? (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-orange-400/45 bg-orange-500/15 p-2">
                      <div className="flex items-center justify-between text-xs font-black text-orange-100">
                        <span>⚒️ {KINGDOM_WAR_TECH_SPECS[activeTechResearch.techId].name}…</span>
                        <span className="font-mono">
                          {Math.ceil(activeTechResearch.remainingMs / 1000)} sn
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isActionPending}
                        onClick={handleCancelTechResearch}
                        className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 text-xs font-extrabold text-rose-100"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        İptal Et (Tam İade)
                      </button>
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {KINGDOM_WAR_TECH_BRANCHES.map((branch) => {
                      const bMeta = TECH_BRANCH_META[branch];
                      const techs = KINGDOM_WAR_TECH_IDS.filter(
                        (id) => KINGDOM_WAR_TECH_SPECS[id].branch === branch,
                      );
                      return (
                        <div
                          key={branch}
                          className={`flex flex-col gap-1.5 rounded-xl border p-2 ${bMeta.accentClass}`}
                        >
                          <div className="text-xs font-black">
                            {bMeta.emoji} {bMeta.label}
                          </div>
                          {techs.map((techId) => {
                            const spec = KINGDOM_WAR_TECH_SPECS[techId];
                            const owned = researchedTechs.includes(techId);
                            const capFull = researchedTechs.length >= maxTechPicks;
                            const missingPrereq =
                              spec.prerequisite !== null &&
                              !researchedTechs.includes(spec.prerequisite);
                            const thLocked = townHallLevel < spec.requiredTownHall;
                            const affordable =
                              resources.wood >= spec.woodCost &&
                              resources.gold >= spec.goldCost &&
                              resources.food >= spec.foodCost;
                            const canStart =
                              !owned &&
                              !capFull &&
                              !missingPrereq &&
                              !thLocked &&
                              affordable &&
                              activeTechResearch === null &&
                              !isActionPending;

                            return (
                              <div
                                key={techId}
                                className="flex flex-col gap-1 rounded-lg border border-white/12 bg-slate-950/75 p-2"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-black text-white">
                                    {spec.name}
                                  </span>
                                  {owned ? (
                                    <span className="rounded bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                                      ✓ Alındı
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!canStart}
                                      onClick={() => handleResearchTech(techId)}
                                      className="inline-flex min-h-8 shrink-0 items-center rounded-lg bg-amber-400 px-2 text-[10px] font-black text-slate-950 disabled:bg-slate-700 disabled:text-slate-400"
                                    >
                                      {capFull
                                        ? 'Sınır'
                                        : thLocked
                                          ? `Sv.${spec.requiredTownHall}`
                                          : 'Araştır'}
                                    </button>
                                  )}
                                </div>
                                <span className="text-[10px] font-medium text-slate-300">
                                  {spec.description}
                                </span>
                                {!owned ? (
                                  <span className="text-[10px] font-bold text-slate-400">
                                    {spec.woodCost}o · {spec.goldCost}a
                                    {spec.foodCost > 0 ? ` · ${spec.foodCost}y` : ''} ·{' '}
                                    {Math.round(spec.researchMs / 1000)}s
                                  </span>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : null}

            {/* YENİ KAYNAK ALANLARI PANELİ (PREPARATION) */}
            {isPreparation && isZonesOpen ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/40 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="Yeni kaynak alanları panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsZonesOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsZonesOpen(false);
                  }}
                  className="absolute inset-0 cursor-default"
                />
                <section
                  role="dialog"
                  aria-label="Yeni Kaynak Alanları"
                  className="relative z-10 flex max-h-full w-full max-w-sm flex-col gap-2.5 overflow-y-auto rounded-2xl border border-amber-300/45 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Compass className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <h2 className="font-display text-sm font-black text-white">
                        Kaynak Rezervleri &amp; Yeni Alanlar
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsZonesOpen(false)}
                      aria-label="Yeni kaynak alanları panelini kapat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center text-[11px] font-bold">
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/12 p-1.5 text-emerald-200">
                      <div>🌲 Odun</div>
                      <div className="text-xs font-black text-white">
                        {remainingReservesByKind.wood}
                      </div>
                      <div className="text-[10px] opacity-80">{activeNodesByKind.wood} ağaç</div>
                    </div>
                    <div className="rounded-xl border border-amber-400/30 bg-amber-500/12 p-1.5 text-amber-200">
                      <div>🪙 Altın</div>
                      <div className="text-xs font-black text-white">
                        {remainingReservesByKind.gold}
                      </div>
                      <div className="text-[10px] opacity-80">{activeNodesByKind.gold} damar</div>
                    </div>
                    <div className="rounded-xl border border-rose-400/30 bg-rose-500/12 p-1.5 text-rose-200">
                      <div>🐑 Sürü</div>
                      <div className="text-xs font-black text-white">
                        {remainingReservesByKind.food}
                      </div>
                      <div className="text-[10px] opacity-80">{activeNodesByKind.food} sürü</div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {KINGDOM_WAR_EXPANSION_ZONE_IDS.map((zoneId) => {
                      const zSpec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
                      const unlocked =
                        expansionZones.find((z) => z.id === zoneId)?.unlocked ?? false;
                      const affordable =
                        resources.wood >= zSpec.woodCost &&
                        resources.gold >= zSpec.goldCost &&
                        resources.food >= zSpec.foodCost;
                      return (
                        <div
                          key={zoneId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2"
                        >
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="flex items-center gap-1 text-xs font-black text-white">
                              {!unlocked ? (
                                <Lock className="h-3 w-3 text-amber-300" aria-hidden="true" />
                              ) : (
                                <Check className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                              )}
                              {zSpec.name}
                            </span>
                            <span className="text-[10px] font-medium text-slate-300">
                              {zSpec.description}
                            </span>
                            {!unlocked ? (
                              <span className="text-[10px] font-bold text-amber-200/90">
                                {[
                                  zSpec.woodCost > 0 ? `${zSpec.woodCost} odun` : null,
                                  zSpec.goldCost > 0 ? `${zSpec.goldCost} altın` : null,
                                  zSpec.foodCost > 0 ? `${zSpec.foodCost} yiyecek` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' + ')}
                              </span>
                            ) : null}
                          </div>

                          {unlocked ? (
                            <span className="rounded-lg bg-emerald-400/20 px-2 py-1 text-[11px] font-black text-emerald-200">
                              Açık
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!affordable || isActionPending}
                              onClick={() => handleUnlockZone(zoneId)}
                              className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                            >
                              Aç
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : null}

            {/* KEŞİF / GÖZCÜ PANELİ (PREPARATION & FORMATION) */}
            {(isPreparation || isFormation) && isScoutOpen ? (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/45 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="Keşif panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsScoutOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsScoutOpen(false);
                  }}
                  className="absolute inset-0 cursor-default"
                />
                <section
                  role="dialog"
                  aria-label="Gözcü ve Keşif Raporları"
                  className="relative z-10 flex max-h-full w-full max-w-md flex-col gap-2.5 overflow-y-auto rounded-2xl border border-violet-300/45 bg-slate-950/95 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Search className="h-4 w-4 text-violet-300" aria-hidden="true" />
                      <h2 className="font-display text-sm font-black text-white">
                        🔭 Gözcü Kulesi · Keşif ({KINGDOM_WAR_SCOUT_COST_GOLD} Altın)
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsScoutOpen(false)}
                      aria-label="Keşif panelini kapat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-[11px] font-medium text-slate-300">
                    {KINGDOM_WAR_SCOUT_COST_GOLD} altın harcayarak rakibin o anki ordu bileşimini,
                    elit sayısını ve Yönetim Binası seviyesini yalnızca sen görürsün.
                    {scoutCooldownSec > 0 ? ` (Hazırlık: ${scoutCooldownSec} sn)` : ''}
                  </p>

                  <div className="flex flex-col gap-2">
                    {scoutTargets.map((enemy) => {
                      const meta = FACTION_META[enemy.factionColor];
                      const kMeta = KINGDOM_WAR_KINGDOM_SPECS[enemy.kingdomId];
                      const report = scoutReports.find((r) => r.targetPlayerId === enemy.id);
                      const canScout =
                        resources.gold >= KINGDOM_WAR_SCOUT_COST_GOLD &&
                        scoutCooldownSec === 0 &&
                        !isActionPending;

                      return (
                        <div
                          key={enemy.id}
                          className="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-white/5 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`}
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-black text-white">
                                  {enemy.nickname}
                                </div>
                                <div className="text-[10px] font-semibold text-slate-300">
                                  {kMeta.emoji} {kMeta.name} · {meta.label}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!canScout}
                              onClick={() => handleScoutPlayer(enemy.id)}
                              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-violet-400 to-fuchsia-400 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                            >
                              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                              {scoutCooldownSec > 0
                                ? `${scoutCooldownSec}s`
                                : `${KINGDOM_WAR_SCOUT_COST_GOLD} Gözcü`}
                            </button>
                          </div>

                          {report ? (
                            <div className="flex flex-col gap-1 rounded-lg border border-violet-400/30 bg-violet-500/12 px-2 py-1.5 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-1 font-bold text-violet-100">
                                <span>
                                  Yönetim Sv.{report.townHallLevel} · Toplam {report.totalSoldiers}{' '}
                                  asker
                                  {report.eliteCount > 0 ? ` (⭐${report.eliteCount} Elit)` : ''}
                                </span>
                                <span className="text-[10px] text-violet-200/80">
                                  {report.researchedTechCount} teknoloji
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5 text-[10px] font-extrabold text-slate-100">
                                <span className="rounded bg-slate-950/60 px-1.5 py-0.5">
                                  Piyade: {report.unitCounts.infantry}
                                </span>
                                <span className="rounded bg-slate-950/60 px-1.5 py-0.5">
                                  Okçu: {report.unitCounts.archer}
                                </span>
                                <span className="rounded bg-slate-950/60 px-1.5 py-0.5">
                                  Mızraklı: {report.unitCounts.lancer}
                                </span>
                                <span className="rounded bg-slate-950/60 px-1.5 py-0.5">
                                  Kalkanlı: {report.unitCounts.shieldbearer}
                                </span>
                                <span className="rounded bg-slate-950/60 px-1.5 py-0.5">
                                  Keşiş: {report.unitCounts.monk}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-400">
                              Henüz keşif raporu yok.
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            ) : null}

            {/* BİRLEŞİK İNŞA & ARAŞTIR MENÜSÜ (PREPARATION) */}
            {isPreparation && isBuildMenuOpen ? (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="İnşa ve Araştır menüsünü kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsBuildMenuOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsBuildMenuOpen(false);
                  }}
                  className="absolute inset-0 cursor-default"
                />
                <section
                  role="dialog"
                  aria-label="İnşa ve Araştır Menüsü"
                  className="relative z-10 flex max-h-full w-full max-w-xl flex-col gap-2.5 overflow-hidden rounded-2xl border border-emerald-300/45 bg-slate-950/96 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="flex items-center gap-2">
                      <Hammer className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      <h2 className="font-display text-sm font-black text-white">
                        ⚒️ İnşa & Araştır
                      </h2>
                      {readyBuildCount > 0 ? (
                        <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                          ⬆ {readyBuildCount} hazır
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBuildMenuOpen(false)}
                      aria-label="İnşa ve Araştır menüsünü kapat"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Sekmeler */}
                  <div
                    role="tablist"
                    aria-label="İnşa ve Araştır sekmeleri"
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {(
                      [
                        { id: 'buildings', label: '🏰 Binalar & Yükseltme' },
                        {
                          id: 'tech',
                          label: `⚒️ Teknolojiler (${researchedTechs.length}/${maxTechPicks})`,
                        },
                        { id: 'zones', label: '🗺️ Alanlar & Keşif' },
                      ] as const
                    ).map((tab) => {
                      const active = buildMenuTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setBuildMenuTab(tab.id)}
                          className={`min-h-10 rounded-xl border px-2 py-1 text-[11px] font-black transition ${
                            active
                              ? 'border-emerald-300/70 bg-emerald-400/20 text-emerald-100'
                              : 'border-white/12 bg-white/5 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Sekme İçeriği */}
                  <div className="flex flex-1 flex-col gap-2 overflow-y-auto pr-0.5">
                    {buildMenuTab === 'buildings' ? (
                      <>
                        {/* 1. Yönetim Binası Sv.1-4 */}
                        <div className="flex flex-col gap-1.5 rounded-xl border border-amber-300/35 bg-amber-500/10 p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
                              <span className="text-xs font-black text-white">
                                Yönetim Binası · Sv.{townHallLevel}/
                                {KINGDOM_WAR_TOWN_HALL_MAX_LEVEL}
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-amber-200">
                              Nüfus {population.max} · Eğitim +%{trainSpeedBonusPct}
                            </span>
                          </div>
                          {townHallUpgrade ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-300/35 bg-slate-950/60 px-2.5 py-1.5 text-[11px]">
                              <span className="font-black text-amber-200">
                                ⬆ Sv.{townHallUpgrade.targetLevel} yükseltiliyor · {upgradeSecLeft}{' '}
                                sn ({upgradePct}%)
                              </span>
                              <button
                                type="button"
                                disabled={isActionPending}
                                onClick={handleCancelTownHallUpgrade}
                                className="rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-200"
                              >
                                İptal
                              </button>
                            </div>
                          ) : nextTownHallSpec ? (
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[11px] font-semibold text-slate-200">
                                <div>
                                  Sv.{nextTownHallSpec.level}: {nextTownHallSpec.upgradeWoodCost}{' '}
                                  odun + {nextTownHallSpec.upgradeGoldCost} altın ·{' '}
                                  {Math.round(nextTownHallSpec.upgradeMs / 1000)} sn
                                </div>
                                <div className="text-[10px] text-amber-200/90">
                                  {nextTownHallSpec.unlocksSummary}
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={!canUpgradeTownHall}
                                onClick={handleUpgradeTownHall}
                                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                              >
                                <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Sv.{nextTownHallSpec.level}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-300">
                              ✓ En yüksek seviye (Sv.{KINGDOM_WAR_TOWN_HALL_MAX_LEVEL})
                            </span>
                          )}
                        </div>

                        {/* 2. Kışla Sv.1-3 */}
                        <div className="flex flex-col gap-1.5 rounded-xl border border-sky-300/35 bg-sky-500/10 p-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Swords className="h-4 w-4 text-sky-300" aria-hidden="true" />
                              <span className="text-xs font-black text-white">
                                Kışla · Sv.{barracksLevel}/{KINGDOM_WAR_BARRACKS_MAX_LEVEL}
                              </span>
                            </div>
                            <span className="text-[10px] font-bold text-sky-200">
                              Asker Eğitimi +%
                              {KINGDOM_WAR_BARRACKS_LEVELS[barracksLevel].trainSpeedBonusPct}
                            </span>
                          </div>
                          {barracksUpgrade ? (
                            <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-300/35 bg-slate-950/60 px-2.5 py-1.5 text-[11px]">
                              <span className="font-black text-sky-200">
                                ⬆ Sv.{barracksUpgrade.targetLevel} yükseltiliyor ·{' '}
                                {Math.ceil(barracksUpgrade.remainingMs / 1000)} sn
                              </span>
                              <button
                                type="button"
                                disabled={isActionPending}
                                onClick={handleCancelBarracksUpgrade}
                                className="rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-200"
                              >
                                İptal
                              </button>
                            </div>
                          ) : nextBarracksSpec ? (
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[11px] font-semibold text-slate-200">
                                <div>
                                  Sv.{nextBarracksSpec.level}: {nextBarracksSpec.upgradeWoodCost}{' '}
                                  odun + {nextBarracksSpec.upgradeGoldCost} altın ·{' '}
                                  {Math.round(nextBarracksSpec.upgradeMs / 1000)} sn
                                </div>
                                <div className="text-[10px] text-sky-200/90">
                                  {nextBarracksSpec.unlocksSummary}
                                </div>
                                {townHallLevel < nextBarracksSpec.requiredTownHall ? (
                                  <div className="flex items-center gap-1 text-[10px] font-bold text-rose-300">
                                    <Lock className="h-3 w-3" aria-hidden="true" />
                                    Yönetim Binası Sv.{nextBarracksSpec.requiredTownHall} gerekli
                                  </div>
                                ) : null}
                              </div>
                              <button
                                type="button"
                                disabled={!canAffordBarracksUpgrade || isActionPending}
                                onClick={handleUpgradeBarracks}
                                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-400 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                              >
                                <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Sv.{nextBarracksSpec.level}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-300">
                              ✓ En yüksek seviye (Sv.{KINGDOM_WAR_BARRACKS_MAX_LEVEL} · Kalkanlı,
                              Keşiş & Elit açık)
                            </span>
                          )}
                        </div>

                        {/* 3. Çiftlik & Depo */}
                        {economyBuild ? (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px]">
                            <span className="font-black text-emerald-200">
                              🔨 {economyBuild.kind === 'farm' ? 'Çiftlik' : 'Depo'} Sv.
                              {economyBuild.targetLevel} inşa ediliyor ·{' '}
                              {Math.ceil(economyBuild.remainingMs / 1000)} sn
                            </span>
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={handleCancelEconomyBuilding}
                              className="rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-200"
                            >
                              İptal
                            </button>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {KINGDOM_WAR_ECONOMY_BUILDING_KINDS.map((kind) => {
                            const curLv = kind === 'farm' ? farmLevel : warehouseLevel;
                            const nextSpec =
                              curLv < KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL
                                ? KINGDOM_WAR_ECONOMY_BUILDING_SPECS[kind].levels[
                                    (curLv + 1) as 1 | 2 | 3
                                  ]
                                : null;
                            const thLocked =
                              nextSpec !== null && townHallLevel < nextSpec.requiredTownHall;
                            const affordable =
                              nextSpec !== null &&
                              !thLocked &&
                              economyBuild === null &&
                              resources.wood >= nextSpec.woodCost &&
                              resources.gold >= nextSpec.goldCost;

                            return (
                              <div
                                key={kind}
                                className="flex flex-col justify-between gap-1.5 rounded-xl border border-white/12 bg-white/5 p-2.5"
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-black text-white">
                                    {kind === 'farm' ? '🌾 Çiftlik' : '📦 Depo'} · Sv.{curLv}/
                                    {KINGDOM_WAR_ECONOMY_BUILDING_MAX_LEVEL}
                                  </span>
                                </div>
                                {nextSpec ? (
                                  <>
                                    <div className="text-[10px] font-semibold text-slate-300">
                                      {nextSpec.summary}
                                    </div>
                                    <div className="text-[10px] font-bold text-amber-200">
                                      {nextSpec.woodCost} odun
                                      {nextSpec.goldCost > 0
                                        ? ` + ${nextSpec.goldCost} altın`
                                        : ''}{' '}
                                      · {Math.round(nextSpec.buildMs / 1000)} sn
                                    </div>
                                    {thLocked ? (
                                      <div className="flex items-center gap-1 text-[10px] font-bold text-rose-300">
                                        <Lock className="h-3 w-3" aria-hidden="true" />
                                        Yönetim Binası Sv.{nextSpec.requiredTownHall} gerekli
                                      </div>
                                    ) : null}
                                    <button
                                      type="button"
                                      disabled={!affordable || isActionPending}
                                      onClick={() => handleBuildEconomyBuilding(kind)}
                                      className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                                    >
                                      {curLv === 0 ? 'İnşa Et' : `Sv.${nextSpec.level} Yükselt`}
                                    </button>
                                  </>
                                ) : (
                                  <span className="text-[11px] font-bold text-emerald-300">
                                    ✓ En yüksek seviye
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : buildMenuTab === 'tech' ? (
                      <>
                        <div className="flex items-center justify-between rounded-xl border border-orange-300/30 bg-orange-500/10 px-2.5 py-1.5 text-[11px]">
                          <span className="font-bold text-orange-100">
                            Demirci Teknolojileri · Seçilen: {researchedTechs.length}/{maxTechPicks}
                          </span>
                          {researchedTechs.length >= maxTechPicks ? (
                            <span className="font-black text-amber-300">Sınır doldu</span>
                          ) : null}
                        </div>

                        {activeTechResearch ? (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-orange-300/45 bg-orange-500/15 px-2.5 py-1.5 text-[11px]">
                            <span className="font-black text-orange-100">
                              ⚒️ {KINGDOM_WAR_TECH_SPECS[activeTechResearch.techId].name}{' '}
                              araştırılıyor · {Math.ceil(activeTechResearch.remainingMs / 1000)} sn
                            </span>
                            <button
                              type="button"
                              disabled={isActionPending}
                              onClick={handleCancelTechResearch}
                              className="rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 py-1 text-[10px] font-black text-rose-200"
                            >
                              İptal
                            </button>
                          </div>
                        ) : null}

                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {KINGDOM_WAR_TECH_IDS.map((tid) => {
                            const tSpec = KINGDOM_WAR_TECH_SPECS[tid];
                            const done = researchedTechs.includes(tid);
                            const thLocked = townHallLevel < tSpec.requiredTownHall;
                            const prereqLocked = Boolean(
                              tSpec.prerequisite && !researchedTechs.includes(tSpec.prerequisite),
                            );
                            const capReached = !done && researchedTechs.length >= maxTechPicks;
                            const affordable =
                              !done &&
                              !thLocked &&
                              !prereqLocked &&
                              !capReached &&
                              activeTechResearch === null &&
                              resources.wood >= tSpec.woodCost &&
                              resources.gold >= tSpec.goldCost;

                            const lockReason = thLocked
                              ? `Yönetim Binası Sv.${tSpec.requiredTownHall} gerekli`
                              : prereqLocked && tSpec.prerequisite
                                ? `Önce ${KINGDOM_WAR_TECH_SPECS[tSpec.prerequisite].name} gerekli`
                                : capReached
                                  ? `Maç teknoloji sınırı doldu (${researchedTechs.length}/${maxTechPicks})`
                                  : null;

                            return (
                              <div
                                key={tid}
                                className={`flex flex-col justify-between gap-1 rounded-xl border p-2 ${
                                  done
                                    ? 'border-emerald-400/40 bg-emerald-500/12'
                                    : 'border-white/12 bg-white/5'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-black text-white">
                                    ⚒️ {tSpec.name}
                                  </span>
                                  {done ? (
                                    <span className="rounded bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                                      ✓ Açık
                                    </span>
                                  ) : null}
                                </div>
                                <div className="text-[10px] font-medium text-slate-300">
                                  {tSpec.description}
                                </div>
                                {!done ? (
                                  <>
                                    <div className="text-[10px] font-bold text-amber-200">
                                      {tSpec.woodCost > 0 ? `${tSpec.woodCost} odun + ` : ''}
                                      {tSpec.goldCost} altın · {Math.round(tSpec.researchMs / 1000)}{' '}
                                      sn
                                    </div>
                                    {lockReason ? (
                                      <div className="flex items-center gap-1 text-[10px] font-bold text-rose-300">
                                        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                                        <span>{lockReason}</span>
                                      </div>
                                    ) : null}
                                    <button
                                      type="button"
                                      disabled={!affordable || isActionPending}
                                      onClick={() => handleResearchTech(tid)}
                                      className="inline-flex min-h-9 items-center justify-center rounded-xl bg-gradient-to-r from-orange-400 to-amber-400 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                                    >
                                      Araştır
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      /* Alanlar & Keşif */
                      <>
                        <div className="flex flex-col gap-1.5">
                          {KINGDOM_WAR_EXPANSION_ZONE_IDS.map((zoneId) => {
                            const zSpec = KINGDOM_WAR_EXPANSION_ZONES[zoneId];
                            const unlocked =
                              expansionZones.find((z) => z.id === zoneId)?.unlocked ?? false;
                            const affordable =
                              resources.wood >= zSpec.woodCost &&
                              resources.gold >= zSpec.goldCost &&
                              resources.food >= zSpec.foodCost;
                            return (
                              <div
                                key={zoneId}
                                className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2"
                              >
                                <div className="flex min-w-0 flex-col gap-0.5">
                                  <span className="flex items-center gap-1 text-xs font-black text-white">
                                    {!unlocked ? (
                                      <Lock className="h-3 w-3 text-amber-300" aria-hidden="true" />
                                    ) : (
                                      <Check
                                        className="h-3 w-3 text-emerald-300"
                                        aria-hidden="true"
                                      />
                                    )}
                                    {zSpec.name}
                                  </span>
                                  <span className="text-[10px] font-medium text-slate-300">
                                    {zSpec.description}
                                  </span>
                                  {!unlocked ? (
                                    <span className="text-[10px] font-bold text-amber-200/90">
                                      {[
                                        zSpec.woodCost > 0 ? `${zSpec.woodCost} odun` : null,
                                        zSpec.goldCost > 0 ? `${zSpec.goldCost} altın` : null,
                                        zSpec.foodCost > 0 ? `${zSpec.foodCost} yiyecek` : null,
                                      ]
                                        .filter(Boolean)
                                        .join(' + ')}
                                    </span>
                                  ) : null}
                                </div>
                                {unlocked ? (
                                  <span className="rounded-lg bg-emerald-400/20 px-2 py-1 text-[11px] font-black text-emerald-200">
                                    Açık
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!affordable || isActionPending}
                                    onClick={() => handleUnlockZone(zoneId)}
                                    className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 text-xs font-black text-slate-950 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                                  >
                                    Aç
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between rounded-xl border border-violet-300/35 bg-violet-500/12 px-3 py-2">
                          <div className="text-[11px] font-bold text-violet-100">
                            🔭 Gözcü Kulesi ({KINGDOM_WAR_SCOUT_COST_GOLD} altın · Rakip ordusunu
                            gör)
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setIsBuildMenuOpen(false);
                              setIsScoutOpen(true);
                            }}
                            className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-violet-400 px-3 text-xs font-black text-slate-950"
                          >
                            <Search className="h-3.5 w-3.5" aria-hidden="true" />
                            Gözcü Aç
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </section>
              </div>
            ) : null}

            {/* KIŞLA ÜRETİM PANELİ (PREPARATION) */}
            {isPreparation && isBarracksOpen ? (
              <div className="absolute inset-0 z-20 flex items-center justify-end bg-slate-950/35 p-2 sm:p-3">
                <button
                  type="button"
                  aria-label="Kışla panelini kapat"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsBarracksOpen(false);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (canCloseModalFromBackdrop()) setIsBarracksOpen(false);
                  }}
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
                        Kışla · Sv.{barracksLevel}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          hasPopRoom ? 'bg-white/10 text-sky-200' : 'bg-rose-500/30 text-rose-200'
                        }`}
                      >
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

                  {/* Kışla Sv.1-3 Yükseltme Kartı */}
                  {barracksUpgrade ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-2.5 py-2 text-xs">
                      <div className="flex flex-col">
                        <span className="font-black text-sky-100">
                          ⬆ Kışla Sv.{barracksUpgrade.targetLevel} yükseltiliyor ·{' '}
                          {Math.ceil(barracksUpgrade.remainingMs / 1000)}s
                        </span>
                        <span className="text-[10px] text-sky-200/80">
                          {KINGDOM_WAR_BARRACKS_LEVELS[barracksUpgrade.targetLevel].unlocksSummary}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isActionPending}
                        onClick={handleCancelBarracksUpgrade}
                        className="inline-flex min-h-8 shrink-0 items-center rounded-lg border border-rose-400/45 bg-rose-500/20 px-2 text-[11px] font-bold text-rose-100"
                      >
                        İptal
                      </button>
                    </div>
                  ) : nextBarracksSpec ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-sky-300/30 bg-sky-500/10 px-2.5 py-2">
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-xs font-black text-sky-100">
                          ⬆ Kışla Sv.{nextBarracksSpec.level} Yükselt
                        </span>
                        <span className="text-[10px] font-semibold text-slate-300">
                          {nextBarracksSpec.unlocksSummary}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                          <span
                            className={
                              resources.wood >= nextBarracksSpec.upgradeWoodCost
                                ? 'text-emerald-200'
                                : 'text-rose-400'
                            }
                          >
                            {nextBarracksSpec.upgradeWoodCost}o
                          </span>
                          <span
                            className={
                              resources.gold >= nextBarracksSpec.upgradeGoldCost
                                ? 'text-amber-200'
                                : 'text-rose-400'
                            }
                          >
                            {nextBarracksSpec.upgradeGoldCost}a
                          </span>
                          <span className="text-slate-400">
                            · {Math.round(nextBarracksSpec.upgradeMs / 1000)}s
                          </span>
                        </div>
                        {townHallLevel < nextBarracksSpec.requiredTownHall ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black text-rose-300">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Yönetim Binası Sv.{nextBarracksSpec.requiredTownHall} gerekli
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={!canAffordBarracksUpgrade || isActionPending}
                        onClick={handleUpgradeBarracks}
                        className="inline-flex min-h-9 shrink-0 items-center rounded-xl bg-gradient-to-r from-sky-400 to-cyan-400 px-3 text-xs font-black text-slate-950 shadow transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                      >
                        {townHallLevel < nextBarracksSpec.requiredTownHall ? 'Kilitli' : 'Yükselt'}
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200">
                      ✓ Kışla Maksimum Seviye (Sv.{KINGDOM_WAR_BARRACKS_MAX_LEVEL} · +%30 eğitim
                      hızı)
                    </div>
                  )}

                  {!hasPopRoom ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/45 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-100">
                      <span>
                        Nüfus dolu ({population.used}/{population.max})!
                        {townHallLevel < KINGDOM_WAR_TOWN_HALL_MAX_LEVEL
                          ? ` Yönetim Binasını Sv.${townHallLevel + 1}'e yükselt.`
                          : ' Maksimum nüfusa ulaşıldı.'}
                      </span>
                      {townHallLevel < KINGDOM_WAR_TOWN_HALL_MAX_LEVEL ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsBarracksOpen(false);
                            setIsTownHallOpen(true);
                          }}
                          className="shrink-0 rounded-lg bg-amber-400 px-2 py-1 text-[10px] font-black text-slate-950"
                        >
                          Yönetim
                        </button>
                      ) : null}
                    </div>
                  ) : barracksQueue.length >= (privateState?.maxBarracksQueue ?? 5) ? (
                    <div className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-bold text-sky-100">
                      Kışla kuyruğu dolu ({barracksQueue.length}/
                      {privateState?.maxBarracksQueue ?? 5}) — sıradaki asker bitince yeni emir
                      verebilirsin.
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-1.5">
                    {KINGDOM_WAR_UNIT_TYPES.map((unitType) => {
                      const spec = KINGDOM_WAR_UNIT_SPECS[unitType];
                      const thLocked = townHallLevel < spec.requiredTownHall;
                      const barLocked = barracksLevel < spec.requiredBarracks;
                      const unitLocked = thLocked || barLocked;
                      const unitLockReason = thLocked
                        ? `Yönetim Binası Sv.${spec.requiredTownHall} gerekli`
                        : barLocked
                          ? `Kışla Sv.${spec.requiredBarracks} gerekli`
                          : null;
                      const baseCost = getKingdomWarUnitCost(
                        unitType,
                        false,
                        privateState?.kingdomId,
                      );
                      const affordable =
                        resources.food >= baseCost.food &&
                        resources.wood >= baseCost.wood &&
                        resources.gold >= baseCost.gold;
                      const queueHasSpace =
                        barracksQueue.length < (privateState?.maxBarracksQueue ?? 5);
                      const canTrain =
                        privateState !== null &&
                        !unitLocked &&
                        hasPopRoom &&
                        affordable &&
                        queueHasSpace &&
                        !isActionPending;

                      const eliteCost = spec.supportsElite
                        ? getKingdomWarUnitCost(unitType, true, privateState?.kingdomId)
                        : null;
                      const eliteThLocked = townHallLevel < KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL;
                      const eliteBarLocked = barracksLevel < KINGDOM_WAR_ELITE_REQUIRED_BARRACKS;
                      const eliteUnlocked = spec.supportsElite && !eliteThLocked && !eliteBarLocked;
                      const eliteLockReason = eliteThLocked
                        ? `Yönetim Binası Sv.${KINGDOM_WAR_ELITE_REQUIRED_TOWN_HALL} gerekli`
                        : eliteBarLocked
                          ? `Kışla Sv.${KINGDOM_WAR_ELITE_REQUIRED_BARRACKS} gerekli`
                          : null;
                      const eliteAffordable =
                        eliteCost !== null &&
                        resources.food >= eliteCost.food &&
                        resources.wood >= eliteCost.wood &&
                        resources.gold >= eliteCost.gold;
                      const canTrainElite =
                        privateState !== null &&
                        eliteUnlocked &&
                        hasPopRoom &&
                        eliteAffordable &&
                        queueHasSpace &&
                        !isActionPending;

                      return (
                        <div
                          key={unitType}
                          className="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <UnitIcon unitType={unitType} className="h-4 w-4 text-amber-300" />
                                <span className="text-xs font-black text-white">{spec.name}</span>
                                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                                  {unitCounts[unitType]} adet
                                </span>
                                {unitLockReason ? (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                    {unitLockReason}
                                  </span>
                                ) : spec.requiredTownHall > 1 ? (
                                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
                                    Sv.{spec.requiredTownHall}
                                  </span>
                                ) : null}
                              </div>
                              <span className="text-[10px] font-medium text-slate-300">
                                {spec.roleSummary}
                              </span>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-300">
                                {baseCost.food > 0 ? (
                                  <span
                                    className={
                                      resources.food >= baseCost.food
                                        ? 'text-rose-200'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {baseCost.food}y
                                  </span>
                                ) : null}
                                {baseCost.wood > 0 ? (
                                  <span
                                    className={
                                      resources.wood >= baseCost.wood
                                        ? 'text-emerald-200'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {baseCost.wood}o
                                  </span>
                                ) : null}
                                {baseCost.gold > 0 ? (
                                  <span
                                    className={
                                      resources.gold >= baseCost.gold
                                        ? 'text-amber-200'
                                        : 'text-rose-400'
                                    }
                                  >
                                    {baseCost.gold}a
                                  </span>
                                ) : null}
                                <span className="text-slate-400">
                                  · {Math.round(spec.trainMs / 1000)}s
                                </span>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={!canTrain}
                                title={unitLockReason ?? `${spec.name} eğit`}
                                onClick={() => handleTrainUnit(unitType, false)}
                                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 text-xs font-black text-slate-950 shadow transition active:scale-95 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-400"
                              >
                                {unitLocked ? 'Kilitli' : 'Eğit'}
                              </button>
                              {spec.supportsElite ? (
                                <button
                                  type="button"
                                  disabled={!canTrainElite}
                                  title={
                                    eliteUnlocked && eliteCost
                                      ? `Elit ${spec.name} (+%35 Can, +%30 Hasar): ${eliteCost.food}y ${eliteCost.wood}o ${eliteCost.gold}a`
                                      : `Elit sürüm için ${eliteLockReason}`
                                  }
                                  onClick={() => handleTrainUnit(unitType, true)}
                                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-0.5 rounded-xl border border-yellow-300/60 bg-gradient-to-r from-yellow-300 to-amber-400 px-2.5 text-[11px] font-black text-slate-950 shadow transition active:scale-95 disabled:border-white/10 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-400"
                                >
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  <span>{eliteUnlocked ? 'Elit' : 'Kilitli'}</span>
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {barracksQueue.length > 0 ? (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-amber-300/25 bg-amber-500/10 p-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-amber-100">
                        <span>
                          Kışla Kuyruğu ({barracksQueue.length}/
                          {privateState?.maxBarracksQueue ?? 5})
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
                                <span>{item.isElite ? `⭐ Elit ${spec.name}` : spec.name}</span>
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

            {/* Haritada köylü seçildiğinde hızlı atama şeridi (PREPARATION) */}
            {isPreparation && selectedVillager ? (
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
            {/* Alt çubuk gizliyken haritanın alt ortasında tek dokunuşla geri açma kulakçığı */}
            {isBottomBarCollapsed ? (
              <button
                type="button"
                style={
                  isAnyFullscreen
                    ? { bottom: 'max(0.5rem, env(safe-area-inset-bottom))' }
                    : undefined
                }
                onClick={() => setIsBottomBarCollapsed(false)}
                aria-label="Alt komut çubuğunu göster"
                className="absolute bottom-2 left-1/2 z-20 inline-flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-300/55 bg-slate-950/90 px-3.5 py-1 text-xs font-black text-amber-100 shadow-lg backdrop-blur transition active:scale-95"
              >
                <ChevronUp className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>
                  {isPreparation ? 'Komutlar' : isBattle ? 'Savaş Emirleri' : 'Dizilim Çubuğu'}
                </span>
                {isPreparation && taskCounts.idle > 0 ? (
                  <span className="rounded bg-amber-400 px-1.5 text-[10px] font-black text-slate-950">
                    {taskCounts.idle} boşta
                  </span>
                ) : null}
              </button>
            ) : null}
          </main>

          {/* ==================== ALT KOMUT ÇUBUĞU (Yatay telefonda ince + gizlenebilir + safe-area yalnızca butonlarda) ==================== */}
          {!isBottomBarCollapsed ? (
            <footer
              style={
                isAnyFullscreen
                  ? {
                      paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))',
                      paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
                      paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
                    }
                  : undefined
              }
              className="z-20 shrink-0 border-t border-amber-300/20 bg-slate-950/92 px-2 py-1.5 backdrop-blur-md [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:py-1"
            >
              {isPreparation ? (
                <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto [@media(max-height:480px)]:gap-1">
                  <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5 [@media(max-height:480px)]:gap-1">
                    {TASK_BUTTONS.map((item) => {
                      const count = taskCounts[item.task];
                      const canAdd = taskCounts.idle > 0 && !isActionPending;
                      const canRemove = count > 0 && !isActionPending;
                      return (
                        <div
                          key={item.task}
                          className={`flex min-h-11 items-center justify-between gap-1 rounded-xl border px-1.5 py-0.5 [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:px-1 ${item.accentClass}`}
                        >
                          <button
                            type="button"
                            disabled={!canRemove}
                            onClick={() => handleAdjustTask(item.task, -1)}
                            aria-label={`${item.label} görevinden 1 köylü çıkar`}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-950/55 text-white transition active:scale-95 disabled:opacity-35 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>

                          <div className="flex min-w-0 flex-col items-center leading-tight">
                            <div className="flex items-center gap-1 text-[11px] font-black [@media(max-height:480px)]:text-[10px]">
                              <TaskIcon kind={item.icon} className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{item.label}</span>
                            </div>
                            <div className="text-xs font-black text-white [@media(max-height:480px)]:text-[11px]">
                              {count}
                              <span className="ml-1 hidden text-[10px] font-semibold opacity-75 sm:inline [@media(max-height:480px)]:hidden">
                                ({item.rateLabel})
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!canAdd}
                            onClick={() => handleAdjustTask(item.task, 1)}
                            aria-label={`${item.label} görevine 1 köylü ata`}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white transition active:scale-95 disabled:opacity-35 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsTownHallOpen(false);
                        setIsBarracksOpen(false);
                        setIsBlacksmithOpen(false);
                        setIsEconomyOpen(false);
                        setIsZonesOpen(false);
                        setIsScoutOpen(false);
                        setSelectedVillagerId(null);
                        setIsBuildMenuOpen(true);
                      }}
                      aria-label="İnşa ve Araştır menüsünü aç"
                      className="relative flex min-h-11 min-w-[116px] flex-col items-center justify-center rounded-xl border border-emerald-300/55 bg-gradient-to-r from-emerald-500/25 to-teal-500/25 px-2.5 py-0.5 text-emerald-100 shadow-md transition active:scale-95 hover:from-emerald-500/35 hover:to-teal-500/35 sm:min-w-[138px] [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:min-w-[104px] [@media(max-height:480px)]:px-2"
                    >
                      <span className="flex items-center gap-1 text-xs font-black [@media(max-height:480px)]:text-[11px]">
                        <Hammer className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                        <span>İnşa / Araştır</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-200/85 [@media(max-height:480px)]:hidden">
                        Bina · Yükseltme · Tech
                      </span>
                      {readyBuildCount > 0 ? (
                        <span
                          aria-label={`${readyBuildCount} hazır yükseltme veya araştırma`}
                          className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-emerald-200 bg-emerald-400 px-1 text-[10px] font-black text-slate-950 shadow"
                        >
                          ⬆{readyBuildCount}
                        </span>
                      ) : null}
                    </button>

                    <button
                      type="button"
                      disabled={!canTrainVillager || isActionPending}
                      onClick={handleTrainVillager}
                      aria-label="Yeni köylü eğit (50 yiyecek, 10 saniye)"
                      className="relative flex min-h-11 min-w-[132px] flex-col items-center justify-center overflow-hidden rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-0.5 text-slate-950 shadow-md transition active:scale-95 disabled:border-white/15 disabled:from-slate-700 disabled:to-slate-800 disabled:text-slate-300 sm:min-w-[156px] [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:min-w-[116px] [@media(max-height:480px)]:px-2"
                    >
                      {headTrain ? (
                        <span
                          style={{ width: `${trainPct}%` }}
                          className="pointer-events-none absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-300"
                        />
                      ) : null}
                      <span className="relative flex items-center gap-1 text-xs font-black [@media(max-height:480px)]:text-[11px]">
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>+ Köylü</span>
                        {queue.length > 0 ? (
                          <span className="rounded-md bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                            {queue.length} · {trainSecLeft}s
                          </span>
                        ) : null}
                      </span>
                      <span className="relative text-[10px] font-extrabold opacity-85 [@media(max-height:480px)]:hidden">
                        {privateState?.villagerCostFood ?? 50} yiyecek · {villagerTrainSec} sn
                      </span>
                    </button>

                    {queue.length > 0 ? (
                      <button
                        type="button"
                        disabled={isActionPending}
                        onClick={() => handleCancelTrain()}
                        aria-label="Son köylü eğitimini iptal et ve yiyeceği iade al"
                        title="Eğitimi İptal Et (+50 yiyecek)"
                        className="inline-flex h-11 w-9 items-center justify-center rounded-xl border border-rose-400/45 bg-rose-500/20 text-rose-200 transition active:scale-95 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-8"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => setIsBottomBarCollapsed(true)}
                      aria-label="Alt komut çubuğunu gizle"
                      title="Çubuğu Gizle"
                      className="inline-flex h-11 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-8"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : isBattle ? (
                isEliminated || isSpectator ? (
                  /* BATTLE İZLEYİCİ ÇUBUĞU */
                  <div className="mx-auto flex min-h-10 max-w-4xl items-center justify-between gap-2 px-2 text-xs font-bold text-slate-200 [@media(max-height:480px)]:min-h-8">
                    <div className="flex items-center gap-2">
                      <Eye className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                      <span>
                        Ordun elendiği için izleyici modundasın · Kalan krallıkların savaşını
                        izleyebilirsin.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsBottomBarCollapsed(true)}
                      aria-label="Alt çubuğu gizle"
                      title="Çubuğu Gizle"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  /* BATTLE SAVAŞ EMİR ÇUBUĞU: Kapsam + Saldır/Savun/Geri Çekil + Hedef */
                  <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto [@media(max-height:480px)]:gap-1">
                    {/* Kapsam: Tümü + Grup bazlı seçim (Piyade 1, Piyade 2, Okçu, Kalkanlı, Keşiş...) */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={selectedBattleGroupId === null && battleScope === 'all'}
                        onClick={() => {
                          setSelectedBattleGroupId(null);
                          setBattleScope('all');
                        }}
                        className={`inline-flex min-h-10 items-center gap-1 rounded-xl border px-2 text-[11px] font-black transition active:scale-95 [@media(max-height:480px)]:min-h-8 [@media(max-height:480px)]:px-1.5 ${
                          selectedBattleGroupId === null && battleScope === 'all'
                            ? 'border-amber-200 bg-amber-400 text-slate-950 shadow'
                            : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        <span>{COMMAND_SCOPE_LABELS.all}</span>
                        <span
                          className={`rounded px-1 text-[10px] font-black ${
                            selectedBattleGroupId === null && battleScope === 'all'
                              ? 'bg-slate-950/20 text-slate-950'
                              : 'bg-slate-950/60 text-amber-200'
                          }`}
                        >
                          {myTotalAliveBattleUnits}
                        </span>
                      </button>

                      {formationGroups.length > 0
                        ? formationGroups.map((grp) => {
                            const count = myAliveByGroupId.get(grp.id) ?? 0;
                            const isSelected = selectedBattleGroupId === grp.id;
                            return (
                              <button
                                key={grp.id}
                                type="button"
                                disabled={count <= 0}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setSelectedBattleGroupId(grp.id);
                                  setBattleScope(grp.unitType);
                                }}
                                className={`inline-flex min-h-10 items-center gap-1 rounded-xl border px-2 text-[11px] font-black transition active:scale-95 disabled:opacity-35 [@media(max-height:480px)]:min-h-8 [@media(max-height:480px)]:px-1.5 ${
                                  isSelected
                                    ? 'border-amber-200 bg-amber-400 text-slate-950 shadow'
                                    : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                                }`}
                              >
                                <UnitIcon unitType={grp.unitType} className="h-3 w-3" />
                                <span>{grp.label}</span>
                                <span
                                  className={`rounded px-1 text-[10px] font-black ${
                                    isSelected
                                      ? 'bg-slate-950/20 text-slate-950'
                                      : 'bg-slate-950/60 text-amber-200'
                                  }`}
                                >
                                  {count}
                                </span>
                              </button>
                            );
                          })
                        : KINGDOM_WAR_COMMAND_SCOPES.filter((s) => s !== 'all').map((scope) => {
                            const count = myAliveBattleCounts[scope];
                            const isSelected =
                              selectedBattleGroupId === null && battleScope === scope;
                            return (
                              <button
                                key={scope}
                                type="button"
                                disabled={count <= 0}
                                aria-pressed={isSelected}
                                onClick={() => {
                                  setSelectedBattleGroupId(null);
                                  setBattleScope(scope);
                                }}
                                className={`inline-flex min-h-10 items-center gap-1 rounded-xl border px-2 text-[11px] font-black transition active:scale-95 disabled:opacity-35 [@media(max-height:480px)]:min-h-8 [@media(max-height:480px)]:px-1.5 ${
                                  isSelected
                                    ? 'border-amber-200 bg-amber-400 text-slate-950 shadow'
                                    : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                                }`}
                              >
                                <UnitIcon unitType={scope} className="h-3 w-3" />
                                <span>{COMMAND_SCOPE_LABELS[scope]}</span>
                                <span
                                  className={`rounded px-1 text-[10px] font-black ${
                                    isSelected
                                      ? 'bg-slate-950/20 text-slate-950'
                                      : 'bg-slate-950/60 text-amber-200'
                                  }`}
                                >
                                  {count}
                                </span>
                              </button>
                            );
                          })}
                    </div>

                    {/* Emirler: Saldır / Savun / Geri Çekil */}
                    <div className="flex shrink-0 items-center gap-1 border-x border-white/15 px-1.5">
                      {KINGDOM_WAR_BATTLE_ORDERS.map((order) => {
                        const meta = BATTLE_ORDER_META[order];
                        const isActive = activeBattleOrderState.order === order;
                        return (
                          <button
                            key={order}
                            type="button"
                            disabled={isActionPending}
                            aria-pressed={isActive}
                            onClick={() => handleSetBattleOrder(order)}
                            className={`inline-flex min-h-10 items-center gap-1 rounded-xl border px-2.5 text-xs font-black transition active:scale-95 disabled:opacity-50 [@media(max-height:480px)]:min-h-8 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:text-[11px] ${
                              isActive ? meta.activeClass : meta.idleClass
                            }`}
                          >
                            {order === 'attack' ? (
                              <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : order === 'defend' ? (
                              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{meta.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Hedef Seçimi: En Yakın (Oto) veya belirli rakip krallık */}
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                      <Crosshair
                        className="hidden h-3.5 w-3.5 shrink-0 text-amber-300 sm:block"
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        disabled={isActionPending}
                        aria-pressed={activeBattleOrderState.targetPlayerId === null}
                        onClick={() => handleSelectBattleTarget(null)}
                        className={`inline-flex min-h-10 shrink-0 items-center rounded-xl border px-2 text-[11px] font-extrabold transition [@media(max-height:480px)]:min-h-8 ${
                          activeBattleOrderState.targetPlayerId === null
                            ? 'border-emerald-300 bg-emerald-400/25 text-emerald-100'
                            : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                        }`}
                      >
                        Oto
                      </button>
                      {livingEnemyPlayers.map((enemy) => {
                        const meta = FACTION_META[enemy.factionColor];
                        const isTargeted = activeBattleOrderState.targetPlayerId === enemy.id;
                        return (
                          <button
                            key={enemy.id}
                            type="button"
                            disabled={isActionPending}
                            aria-pressed={isTargeted}
                            onClick={() => handleSelectBattleTarget(enemy.id)}
                            className={`inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border px-2 text-[11px] font-extrabold transition [@media(max-height:480px)]:min-h-8 ${
                              isTargeted
                                ? 'border-rose-200 bg-rose-500/35 text-white ring-1 ring-rose-300'
                                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                            }`}
                          >
                            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                            <span className="max-w-[68px] truncate">{enemy.nickname}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsBottomBarCollapsed(true)}
                      aria-label="Alt savaş çubuğunu gizle"
                      title="Çubuğu Gizle"
                      className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                )
              ) : isSpectator ? (
                /* FORMATION İZLEYİCİ ÇUBUĞU */
                <div className="mx-auto flex min-h-10 max-w-4xl items-center justify-between gap-2 px-2 text-xs font-bold text-slate-200 [@media(max-height:480px)]:min-h-8">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                    <span>
                      Askerin olmadığı için izleyici modundasın · Diğer oyuncular dizilimlerini
                      ayarlıyor ({publicState.formationReadyCount}/
                      {publicState.formationActiveCount} hazır)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsBottomBarCollapsed(true)}
                    aria-label="Alt çubuğu gizle"
                    title="Çubuğu Gizle"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                /* FORMATION ORDU DİZİLİM ÇUBUĞU: Çoklu Grup + Böl/Birleştir + Cephe Yönü + Hazır Dizilim */
                <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto [@media(max-height:480px)]:gap-1">
                  {/* Grup Seçicisi (aynı tipten bölünmüş gruplar dahil) */}
                  <div className="flex shrink-0 items-center gap-1 [@media(max-height:480px)]:gap-1">
                    {formationGroups.map((grp) => {
                      const isSelected = activeFormationGroup?.id === grp.id;
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedGroupId(grp.id);
                            setSelectedUnitType(grp.unitType);
                          }}
                          className={`inline-flex min-h-11 items-center gap-1 rounded-xl border px-2 text-xs font-black transition active:scale-95 [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:px-1.5 [@media(max-height:480px)]:text-[11px] ${
                            isSelected
                              ? 'scale-[1.02] border-amber-200 bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/35 ring-2 ring-amber-200'
                              : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                          }`}
                        >
                          <UnitIcon unitType={grp.unitType} className="h-3.5 w-3.5" />
                          <span>{grp.label}</span>
                          <span
                            className={`rounded-md px-1 py-0.5 text-[10px] font-black ${
                              isSelected
                                ? 'bg-slate-950/20 text-slate-950'
                                : 'bg-slate-950/60 text-amber-200'
                            }`}
                          >
                            {grp.unitCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Seçili Grup İşlemleri: Böl / Birleştir / Cephe Yönü */}
                  {activeFormationGroup ? (
                    <div className="flex shrink-0 items-center gap-1 border-l border-white/15 pl-1.5">
                      <button
                        type="button"
                        disabled={
                          isActionPending ||
                          activeFormationGroup.unitCount < 2 ||
                          formationGroups.length >= KINGDOM_WAR_MAX_FORMATION_GROUPS
                        }
                        title="Seçili grubu iki ayrı kanat grubuna böl"
                        onClick={() => handleSplitFormationGroup(activeFormationGroup.id)}
                        className="inline-flex min-h-10 items-center rounded-xl border border-sky-400/40 bg-sky-500/15 px-2 text-[11px] font-extrabold text-sky-100 disabled:opacity-35 [@media(max-height:480px)]:min-h-8"
                      >
                        Böl
                      </button>
                      {activeFormationTypeGroupCount > 1 ? (
                        <button
                          type="button"
                          disabled={isActionPending}
                          title="Bu birim tipinin tüm gruplarını birleştir"
                          onClick={() => handleMergeFormationGroups(activeFormationGroup.unitType)}
                          className="inline-flex min-h-10 items-center rounded-xl border border-violet-400/40 bg-violet-500/15 px-2 text-[11px] font-extrabold text-violet-100 disabled:opacity-35 [@media(max-height:480px)]:min-h-8"
                        >
                          Birleştir
                        </button>
                      ) : null}
                      <div
                        className="flex items-center gap-0.5 rounded-xl border border-white/15 bg-slate-900/80 p-0.5"
                        role="group"
                        aria-label="Cephe yönü seç"
                      >
                        {KINGDOM_WAR_FACING_DIRS.map((dir) => {
                          const active = activeFormationGroup.facing === dir;
                          return (
                            <button
                              key={dir}
                              type="button"
                              disabled={isActionPending}
                              aria-label={`Cephe: ${FACING_META[dir].label}`}
                              title={`Cephe: ${FACING_META[dir].label}`}
                              onClick={() => handleSetGroupFacing(activeFormationGroup.id, dir)}
                              className={`inline-flex h-8 w-7 items-center justify-center rounded-lg text-xs font-black transition [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-6 ${
                                active
                                  ? 'bg-amber-400 text-slate-950'
                                  : 'text-slate-300 hover:bg-white/10'
                              }`}
                            >
                              {FACING_META[dir].arrow}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* Hazır Dizilimler */}
                  <div className="flex flex-1 items-center justify-center gap-1 border-x border-white/10 px-1.5">
                    {KINGDOM_WAR_FORMATION_PRESETS.map((preset) => {
                      const isActive = activePreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={isActionPending}
                          onClick={() => handleApplyPreset(preset)}
                          className={`inline-flex min-h-10 items-center justify-center rounded-xl border px-2.5 text-[11px] font-extrabold transition active:scale-95 [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:px-2 ${
                            isActive
                              ? 'border-sky-300 bg-sky-400/25 text-sky-100'
                              : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15'
                          }`}
                        >
                          {PRESET_LABELS[preset]}
                        </button>
                      );
                    })}
                  </div>

                  {/* Hazırım Butonu + Gizle */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={handleToggleFormationReady}
                      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-black shadow-md transition active:scale-95 disabled:opacity-50 [@media(max-height:480px)]:min-h-9 [@media(max-height:480px)]:px-3 [@media(max-height:480px)]:text-[11px] ${
                        isFormationReady
                          ? 'border-emerald-200 bg-emerald-400 text-slate-950 ring-2 ring-emerald-200/70'
                          : 'border-emerald-400/60 bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 hover:brightness-105'
                      }`}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>{isFormationReady ? 'Hazırsın ✓' : 'Hazırım'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsBottomBarCollapsed(true)}
                      aria-label="Alt dizilim çubuğunu gizle"
                      title="Çubuğu Gizle"
                      className="inline-flex h-11 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20 [@media(max-height:480px)]:h-9 [@media(max-height:480px)]:w-8"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </footer>
          ) : null}
        </>
      )}

      {/* MOBİL DİKEY EKRAN UYARISI (Harita fazlarında) */}
      {(isPreparation || isArenaPhase) && isPortraitMobile ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Telefonu yatay çevir uyarısı"
          className="fixed inset-0 z-[110] flex flex-col items-center justify-center gap-4 bg-[#071925]/96 px-6 text-center backdrop-blur-md"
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
