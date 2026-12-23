import {
  KINGDOM_WAR_GAME_ID,
  KINGDOM_WAR_KINGDOM_IDS,
  KINGDOM_WAR_MATCH_MODE_SPECS,
  type KingdomWarKingdomId,
  type KingdomWarMatchMode,
  type KingdomWarUnitType,
} from '@parti/shared';
import { decideBotDecision } from '../apps/server/src/bots/botAI';
import { createKingdomWarGame } from '../apps/server/src/games/kingdomWarGame';

type Strategy = 'eco_boom' | 'rush_army' | 'tech_elite' | 'balanced_fort';
type UnitFocus =
  'infantry' | 'archer' | 'lancer' | 'shieldbearer' | 'monk' | 'mixed' | 'elite_heavy';

const STRATEGIES: readonly Strategy[] = ['eco_boom', 'rush_army', 'tech_elite', 'balanced_fort'];
const UNIT_FOCUSES: readonly UnitFocus[] = [
  'infantry',
  'archer',
  'lancer',
  'shieldbearer',
  'monk',
  'mixed',
  'elite_heavy',
];

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface StatBucket {
  played: number;
  wins: number;
}

function recordWin(map: Record<string, StatBucket>, key: string, won: boolean): void {
  const entry = (map[key] ??= { played: 0, wins: 0 });
  entry.played += 1;
  if (won) entry.wins += 1;
}

function simulateMatch(params: {
  seed: number;
  matchMode: KingdomWarMatchMode;
  entries: Array<{
    id: string;
    kingdomId: KingdomWarKingdomId;
    strategy: Strategy;
    unitFocus: UnitFocus;
  }>;
}): {
  winnerIds: string[];
  battleDurationSec: number;
  totalUnitsAtBattleStart: number;
  timedOut: boolean;
} {
  const rng = createMulberry32(params.seed);
  let clock = 100_000;
  const game = createKingdomWarGame({ now: () => clock, rng });

  let state = game.createInitialState(
    params.entries.map((e) => ({
      id: e.id,
      nickname: `${e.kingdomId}-${e.id}`,
      kingdomId: e.kingdomId,
    })),
    { matchMode: params.matchMode },
  );

  const memories = new Map<string, Map<string, unknown>>();
  for (const e of params.entries) {
    const mem = new Map<string, unknown>();
    mem.set(`kw:strategy:${e.id}`, e.strategy);
    mem.set(`kw:unitFocus:${e.id}`, e.unitFocus);
    memories.set(e.id, mem);
  }

  // 1) PREPARATION — 2 sn'lik hızlı simülasyon adımları (bot kararları her 2 sn)
  const prepDurationMs = KINGDOM_WAR_MATCH_MODE_SPECS[params.matchMode].prepDurationSeconds * 1000;
  const prepSteps = Math.ceil(prepDurationMs / 2_000);
  for (let s = 0; s < prepSteps && state.phase === 'PREPARATION'; s += 1) {
    for (const e of params.entries) {
      for (let burst = 0; burst < 3; burst += 1) {
        const decision = decideBotDecision({
          gameId: KINGDOM_WAR_GAME_ID,
          botId: e.id,
          publicState: game.getPublicState(state),
          privateState: game.getPrivateState(state, e.id),
          now: clock,
          rng,
          memory: memories.get(e.id)!,
          fastMode: true,
        });
        if (decision?.kind === 'action') {
          const res = game.handleAction(state, e.id, decision.action as never);
          if (res.ok) state = res.state;
        } else {
          break;
        }
      }
    }
    clock += 2_000;
    state = game.onTick!(state, 2_000);
  }

  // 2) FORMATION — botlar dizilim + grup bölme + hazır
  for (let f = 0; f < 10 && state.phase === 'FORMATION'; f += 1) {
    for (const e of params.entries) {
      const decision = decideBotDecision({
        gameId: KINGDOM_WAR_GAME_ID,
        botId: e.id,
        publicState: game.getPublicState(state),
        privateState: game.getPrivateState(state, e.id),
        now: clock,
        rng,
        memory: memories.get(e.id)!,
        fastMode: true,
      });
      if (decision?.kind === 'action') {
        const res = game.handleAction(state, e.id, decision.action as never);
        if (res.ok) state = res.state;
      }
    }
    clock += 2_000;
    if (state.phase === 'FORMATION') {
      state = game.onTick!(state, 2_000);
    }
  }
  if (state.phase === 'FORMATION') {
    clock += 200_000;
    state = game.onTick!(state, 200_000);
  }

  // 3) BATTLE — gerçek 250ms tick'lerle tam çözünürlüklü savaş
  const battleStartClock = clock;
  const totalUnitsAtBattleStart = state.battleUnits.length;
  let battleTicks = 0;
  while (state.phase === 'BATTLE' && battleTicks < 1_250) {
    if (battleTicks % 16 === 0) {
      for (const e of params.entries) {
        const decision = decideBotDecision({
          gameId: KINGDOM_WAR_GAME_ID,
          botId: e.id,
          publicState: game.getPublicState(state),
          privateState: game.getPrivateState(state, e.id),
          now: clock,
          rng,
          memory: memories.get(e.id)!,
          fastMode: true,
        });
        if (decision?.kind === 'action') {
          const res = game.handleAction(state, e.id, decision.action as never);
          if (res.ok) state = res.state;
        }
      }
    }
    clock += 250;
    state = game.onTick!(state, 250);
    battleTicks += 1;
  }

  const battleDurationSec = (clock - battleStartClock) / 1000;
  const pub = game.getPublicState(state);
  return {
    winnerIds: pub.winnerIds,
    battleDurationSec,
    totalUnitsAtBattleStart,
    timedOut: battleDurationSec >= 299.5,
  };
}

function printTable(
  title: string,
  buckets: Record<string, StatBucket>,
  expectedBaselinePct: number,
): string[] {
  const over60: string[] = [];
  console.log(`\n=== ${title} (beklenen taban ~%${expectedBaselinePct}) ===`);
  for (const [key, b] of Object.entries(buckets).sort((a, b2) => {
    const ra = a[1].played ? a[1].wins / a[1].played : 0;
    const rb = b2[1].played ? b2[1].wins / b2[1].played : 0;
    return rb - ra;
  })) {
    const pct = b.played > 0 ? (b.wins / b.played) * 100 : 0;
    const flag = pct > 60 ? '  <-- >%60 UYARI!' : '';
    if (pct > 60) over60.push(`${title}/${key}=${pct.toFixed(1)}%`);
    console.log(
      `  ${key.padEnd(16)} ${String(b.wins).padStart(4)}/${String(b.played).padEnd(4)}  (%${pct.toFixed(1)})${flag}`,
    );
  }
  return over60;
}

function runServer4x100Benchmark(): void {
  let clock = 100_000;
  const game = createKingdomWarGame({ now: () => clock });
  let state = game.createInitialState(
    [
      { id: 'p1', nickname: 'Mavi', kingdomId: 'iron' },
      { id: 'p2', nickname: 'Kizil', kingdomId: 'forest' },
      { id: 'p3', nickname: 'Altin', kingdomId: 'guardian' },
      { id: 'p4', nickname: 'Mor', kingdomId: 'swarm' },
    ],
    { matchMode: 'long', prepDurationSeconds: 60 },
  );

  const unitTypes: readonly KingdomWarUnitType[] = [
    'infantry',
    'archer',
    'lancer',
    'shieldbearer',
    'monk',
  ];
  for (const pid of ['p1', 'p2', 'p3', 'p4']) {
    const k = state.kingdomsByPlayerId[pid]!;
    k.townHallLevel = 4;
    k.soldiers = Array.from({ length: 100 }, (_, i) => ({
      id: `${pid}-u-${i}`,
      unitType: unitTypes[i % unitTypes.length]!,
      isElite: i % 5 === 0 && i % 5 < 3 ? true : undefined,
      activity: 'idle' as const,
      x: 1000,
      y: 700,
      targetX: 1000,
      targetY: 700,
      facingLeft: false,
    }));
  }

  clock += 60_000;
  state = game.onTick!(state, 60_000);
  for (const pid of ['p1', 'p2', 'p3', 'p4']) {
    const r = game.handleAction(state, pid, { type: 'SET_FORMATION_READY', ready: true });
    if (r.ok) state = r.state;
  }

  const startUnits = state.battleUnits.length;
  const tickTimesMs: number[] = [];
  let maxPayloadBytes = 0;

  for (let t = 0; t < 1_200 && state.phase === 'BATTLE'; t += 1) {
    const t0 = performance.now();
    clock += 250;
    state = game.onTick!(state, 250);
    tickTimesMs.push(performance.now() - t0);
    if (t === 0 || t === 20 || t === 60) {
      const bytes = Buffer.byteLength(JSON.stringify(game.getPublicState(state)), 'utf8');
      if (bytes > maxPayloadBytes) maxPayloadBytes = bytes;
    }
  }

  const sorted = [...tickTimesMs].sort((a, b) => a - b);
  const avg = tickTimesMs.reduce((s, v) => s + v, 0) / Math.max(1, tickTimesMs.length);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;

  console.log('\n=== SUNUCU 4 x 100 = 400 BİRİM SAVAŞ BENCHMARK ===');
  console.log(`  Başlangıç birimi : ${startUnits}`);
  console.log(
    `  Savaş süresi     : ${(tickTimesMs.length * 0.25).toFixed(1)} sn (${tickTimesMs.length} tick)`,
  );
  console.log(`  Ortalama tick    : ${avg.toFixed(2)} ms (bütçe: 250 ms)`);
  console.log(`  p95 tick         : ${p95.toFixed(2)} ms`);
  console.log(`  Maks tick        : ${max.toFixed(2)} ms`);
  console.log(`  Maks publicState : ${(maxPayloadBytes / 1024).toFixed(1)} KB`);
}

function main(): void {
  const tStart = performance.now();

  const k2p: Record<string, StatBucket> = {};
  const s2p: Record<string, StatBucket> = {};
  const u2p: Record<string, StatBucket> = {};
  const k4p: Record<string, StatBucket> = {};
  const s4p: Record<string, StatBucket> = {};
  const battleDurations2p: number[] = [];
  const battleDurations4p: number[] = [];
  let timeouts2p = 0;
  let timeouts4p = 0;

  // 400 x 2-oyunculu maç (tüm krallık çiftleri + stratejiler + birim odakları, Hızlı ve Normal)
  const MATCHES_2P = 400;
  for (let i = 0; i < MATCHES_2P; i += 1) {
    const mode: KingdomWarMatchMode = i % 2 === 0 ? 'normal' : 'long';
    const k1 = KINGDOM_WAR_KINGDOM_IDS[i % KINGDOM_WAR_KINGDOM_IDS.length]!;
    const k2 =
      KINGDOM_WAR_KINGDOM_IDS[(i + 1 + Math.floor(i / 5)) % KINGDOM_WAR_KINGDOM_IDS.length]!;
    const st1 = STRATEGIES[i % STRATEGIES.length]!;
    const st2 = STRATEGIES[(i + 1 + Math.floor(i / 4)) % STRATEGIES.length]!;
    const uf1 = UNIT_FOCUSES[i % UNIT_FOCUSES.length]!;
    const uf2 = UNIT_FOCUSES[(i + 2 + Math.floor(i / 7)) % UNIT_FOCUSES.length]!;

    const res = simulateMatch({
      seed: 10_000 + i * 37,
      matchMode: mode,
      entries: [
        { id: 'p1', kingdomId: k1, strategy: st1, unitFocus: uf1 },
        { id: 'p2', kingdomId: k2, strategy: st2, unitFocus: uf2 },
      ],
    });
    battleDurations2p.push(res.battleDurationSec);
    if (res.timedOut) timeouts2p += 1;

    const p1Won = res.winnerIds.includes('p1');
    const p2Won = res.winnerIds.includes('p2');
    recordWin(k2p, k1, p1Won);
    recordWin(k2p, k2, p2Won);
    recordWin(s2p, st1, p1Won);
    recordWin(s2p, st2, p2Won);
    recordWin(u2p, uf1, p1Won);
    recordWin(u2p, uf2, p2Won);
  }

  // 200 x 4-oyunculu maç (Hızlı ve Normal)
  const MATCHES_4P = 200;
  for (let i = 0; i < MATCHES_4P; i += 1) {
    const mode: KingdomWarMatchMode = i % 2 === 0 ? 'normal' : 'long';
    const entries = Array.from({ length: 4 }, (_, slot) => ({
      id: `p${slot + 1}`,
      kingdomId: KINGDOM_WAR_KINGDOM_IDS[(i + slot) % KINGDOM_WAR_KINGDOM_IDS.length]!,
      strategy: STRATEGIES[(i + slot) % STRATEGIES.length]!,
      unitFocus: UNIT_FOCUSES[(i * 3 + slot) % UNIT_FOCUSES.length]!,
    }));

    const res = simulateMatch({
      seed: 50_000 + i * 53,
      matchMode: mode,
      entries,
    });
    battleDurations4p.push(res.battleDurationSec);
    if (res.timedOut) timeouts4p += 1;

    for (const e of entries) {
      const won = res.winnerIds.includes(e.id);
      recordWin(k4p, e.kingdomId, won);
      recordWin(s4p, e.strategy, won);
    }
  }

  const summarizeDur = (arr: number[]) => {
    const s = [...arr].sort((a, b) => a - b);
    const avg = arr.reduce((sum, v) => sum + v, 0) / Math.max(1, arr.length);
    const p10 = s[Math.floor(s.length * 0.1)] ?? 0;
    const med = s[Math.floor(s.length * 0.5)] ?? 0;
    const p90 = s[Math.floor(s.length * 0.9)] ?? 0;
    return `ort ${avg.toFixed(1)}s | medyan ${med.toFixed(1)}s | p10-p90 ${p10.toFixed(1)}-${p90.toFixed(1)}s`;
  };

  console.log(
    `\nTOPLAM SİMÜLASYON: ${MATCHES_2P + MATCHES_4P} maç (${((performance.now() - tStart) / 1000).toFixed(1)} sn sürdü)`,
  );
  console.log(
    `  2P savaş süresi: ${summarizeDur(battleDurations2p)} | süre dolumu: ${timeouts2p}/${MATCHES_2P}`,
  );
  console.log(
    `  4P savaş süresi: ${summarizeDur(battleDurations4p)} | süre dolumu: ${timeouts4p}/${MATCHES_4P}`,
  );

  const violations = [
    ...printTable('2P Krallık Kazanma Oranı', k2p, 50),
    ...printTable('2P Strateji Kazanma Oranı', s2p, 50),
    ...printTable('2P Birim Odağı Kazanma Oranı', u2p, 50),
    ...printTable('4P Krallık Kazanma Oranı (ittifak ortak zafer dahil)', k4p, 35),
    ...printTable('4P Strateji Kazanma Oranı (ittifak ortak zafer dahil)', s4p, 35),
  ];

  runServer4x100Benchmark();

  if (violations.length > 0) {
    console.log(`\n⚠️ %60 ÜSTÜ AŞIMLAR: ${violations.join(', ')}`);
  } else {
    console.log('\n✅ TÜM KRALLIK, STRATEJİ VE BİRİM ODAKLARI %60 ALTINDA DENGELİ!');
  }
}

main();
