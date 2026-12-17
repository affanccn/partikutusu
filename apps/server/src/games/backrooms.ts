import crypto from 'node:crypto';
import {
  BACKROOMS_GAME_ID,
  BACKROOMS_MAX_PLAYERS,
  BACKROOMS_MIN_PLAYERS,
  BACKROOMS_MAP_SIZE,
  backroomsActionSchema,
  backroomsStreamSchema,
  createBackroomsItems,
  createBackroomsMaze,
  type BackroomsAction,
  type BackroomsCell,
  type BackroomsPlayerState,
  type BackroomsPublicState,
  type BackroomsStream,
  type GameModule,
  type GamePlayerInfo,
} from '@parti/shared';

export interface BackroomsState extends BackroomsPublicState {
  maze: boolean[][];
  enemyNextStep: BackroomsCell | null;
  enemyPathElapsed: number;
  enemyPathTargetCell: string;
}

const randomInt = (min: number, max: number) => crypto.randomInt(min, max + 1);
const cellId = (cell: BackroomsCell) => `${cell.x},${cell.z}`;
const centerDistance = (x: number, z: number, cell: BackroomsCell) =>
  Math.hypot(x - cell.x - 0.5, z - cell.z - 0.5);

function isWalkable(maze: boolean[][], x: number, z: number) {
  const gx = Math.floor(x),
    gz = Math.floor(z);
  return Boolean(maze[gz]?.[gx]);
}

function shortestPath(maze: boolean[][], from: BackroomsCell, to: BackroomsCell) {
  const queue = [from];
  const previous = new Map<string, BackroomsCell | null>([[cellId(from), null]]);
  for (let index = 0; index < queue.length && !previous.has(cellId(to)); index++) {
    const at = queue[index]!;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as Array<[number, number]>) {
      const next = { x: at.x + dx, z: at.z + dz },
        id = cellId(next);
      if (maze[next.z]?.[next.x] && !previous.has(id)) {
        previous.set(id, at);
        queue.push(next);
      }
    }
  }
  if (!previous.has(cellId(to))) return null;
  let step = to;
  while (true) {
    const parent = previous.get(cellId(step));
    if (!parent || cellId(parent) === cellId(from)) return step;
    step = parent;
  }
}

function publicSnapshot(state: BackroomsState): BackroomsPublicState {
  return {
    seed: state.seed,
    items: state.items,
    players: state.players,
    enemy: state.enemy,
    exitOpen: state.exitOpen,
    finished: state.finished,
  };
}

function finishIfEveryoneIsOut(state: BackroomsState): BackroomsState {
  const finished = state.players.every((player) => player.status !== 'playing');
  return finished === state.finished ? state : { ...state, finished };
}

function collectItems(state: BackroomsState, player: BackroomsPlayerState) {
  const items = state.items.filter((item) => centerDistance(player.x, player.z, item) >= 1.05);
  return items.length === state.items.length ? state : { ...state, items };
}

function advancePlayer(state: BackroomsState, player: BackroomsPlayerState, dt: number) {
  if (player.status !== 'playing' || player.paused) return player;
  const distance = Math.hypot(player.x - state.enemy.x - 0.5, player.z - state.enemy.z - 0.5);
  const sanityLoss = distance < 7 ? dt * (7 - distance) * 0.42 : 0;
  if (distance < 0.58 || player.sanity - sanityLoss <= 0) {
    return {
      ...player,
      sanity: Math.max(0, player.sanity - sanityLoss),
      status: 'spectator' as const,
    };
  }
  return {
    ...player,
    sanity: Math.min(100, player.sanity - sanityLoss + (distance > 8 ? dt * 0.35 : 0)),
  };
}

export const backroomsGame: GameModule<
  BackroomsState,
  BackroomsPublicState,
  null,
  BackroomsAction,
  undefined,
  BackroomsStream
> = {
  id: BACKROOMS_GAME_ID,
  name: 'Son Kat: Backrooms',
  description:
    '1–4 kişi geniş Backrooms alanlarını keşfedin, sinyal parçalarını toplayıp birlikte kaçın.',
  minPlayers: BACKROOMS_MIN_PLAYERS,
  maxPlayers: BACKROOMS_MAX_PLAYERS,
  tickIntervalMs: 100,
  actionSchema: backroomsActionSchema,
  streamSchema: backroomsStreamSchema,

  createInitialState(players: GamePlayerInfo[]): BackroomsState {
    const seed = randomInt(1, 0xffffff);
    const maze = createBackroomsMaze(seed);
    const openCells: BackroomsCell[] = [];
    for (let z = 1; z < BACKROOMS_MAP_SIZE - 1; z++) {
      for (let x = 1; x < BACKROOMS_MAP_SIZE - 1; x++) {
        if (maze[z]![x]) openCells.push({ x, z });
      }
    }
    const spawns = openCells
      .filter((cell) => cell.x < 5 && cell.z < 5)
      .sort((a, b) => a.x + a.z - (b.x + b.z));
    const playerStates: BackroomsPlayerState[] = players.map((player, index) => {
      const spawn = spawns[index % spawns.length] ?? { x: 1, z: 1 };
      return {
        id: player.id,
        nickname: player.nickname,
        x: spawn.x + 0.5,
        z: spawn.z + 0.5,
        yaw: 0,
        battery: 100,
        stamina: 100,
        sanity: 100,
        flashlightOn: true,
        paused: false,
        status: 'playing',
      };
    });
    const enemy = openCells.find(
      (cell) => cell.x > BACKROOMS_MAP_SIZE - 5 && cell.z > BACKROOMS_MAP_SIZE - 5,
    ) ??
      openCells[openCells.length - 1] ?? { x: BACKROOMS_MAP_SIZE - 2, z: BACKROOMS_MAP_SIZE - 2 };
    return {
      seed,
      maze,
      items: createBackroomsItems(seed, maze),
      players: playerStates,
      enemy,
      enemyNextStep: null,
      enemyPathElapsed: 0,
      enemyPathTargetCell: '',
      exitOpen: false,
      finished: false,
    };
  },

  handleAction(state, playerId, _action) {
    if (!state.players.some((player) => player.id === playerId)) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', message: 'Bu oyunda kayıtlı değilsin.' };
    }
    return { ok: true, state };
  },

  handleStream(state, playerId, stream) {
    const index = state.players.findIndex((player) => player.id === playerId);
    if (index < 0 || state.finished) return { ok: false };
    const player = state.players[index]!;
    if (player.status !== 'playing') return { ok: false };

    if (stream.type === 'DIE') {
      const players = [...state.players];
      players[index] = { ...player, status: 'spectator' };
      const next = finishIfEveryoneIsOut({ ...state, players });
      return { ok: true, state: next, broadcast: publicSnapshot(next) };
    }

    if (stream.type === 'PAUSE') {
      const players = [...state.players];
      players[index] = { ...player, paused: stream.paused };
      const next = { ...state, players };
      return { ok: true, state: next, broadcast: publicSnapshot(next) };
    }

    if (player.paused) return { ok: false };

    if (!isWalkable(state.maze, stream.x, stream.z)) return { ok: false };
    // Reject teleport-sized updates while allowing network jitter and normal sprint movement.
    if (Math.hypot(stream.x - player.x, stream.z - player.z) > 1.8) return { ok: false };
    let players = [...state.players];
    let next: BackroomsState = { ...state, players };
    players[index] = {
      ...player,
      x: stream.x,
      z: stream.z,
      yaw: stream.yaw,
      battery: stream.battery,
      stamina: stream.stamina,
      flashlightOn: stream.flashlightOn && stream.battery > 0,
    };
    next = { ...next, players };
    const updatedPlayer = players[index]!;
    next = collectItems(next, updatedPlayer);
    const exit = { x: BACKROOMS_MAP_SIZE - 2, z: BACKROOMS_MAP_SIZE - 2 };
    if (next.exitOpen && centerDistance(updatedPlayer.x, updatedPlayer.z, exit) < 1.25) {
      players = [...next.players];
      players[index] = { ...updatedPlayer, status: 'escaped' };
      next = { ...next, players };
    }
    next = { ...next, exitOpen: next.items.length === 0 };
    next = finishIfEveryoneIsOut(next);
    return { ok: true, state: next, broadcast: publicSnapshot(next) };
  },

  onTick(state, dtMs) {
    if (state.finished) return state;
    const dt = Math.min(dtMs, 500) / 1000;
    let players = state.players.map((player) => advancePlayer(state, player, dt));
    const active = players.filter((player) => player.status === 'playing' && !player.paused);
    let enemy = state.enemy;
    let enemyNextStep = state.enemyNextStep;
    let enemyPathElapsed = state.enemyPathElapsed + dt;
    let enemyPathTargetCell = state.enemyPathTargetCell;
    if (active.length > 0) {
      const target = active.sort(
        (a, b) =>
          Math.hypot(a.x - enemy.x - 0.5, a.z - enemy.z - 0.5) -
          Math.hypot(b.x - enemy.x - 0.5, b.z - enemy.z - 0.5),
      )[0];
      if (target) {
        const enemyWorldX = enemy.x + 0.5;
        const enemyWorldZ = enemy.z + 0.5;
        const from = { x: Math.floor(enemyWorldX), z: Math.floor(enemyWorldZ) };
        const to = { x: Math.floor(target.x), z: Math.floor(target.z) };
        const sameCell = from.x === to.x && from.z === to.z;
        let tx = target.x;
        let tz = target.z;
        if (sameCell) {
          enemyNextStep = to;
          enemyPathTargetCell = cellId(to);
          enemyPathElapsed = 0;
        } else {
          const targetCell = cellId(to);
          const stepPosition = enemyNextStep
            ? Math.hypot(
                enemyWorldX - (enemyNextStep.x + 0.5),
                enemyWorldZ - (enemyNextStep.z + 0.5),
              )
            : Infinity;
          if (
            !enemyNextStep ||
            enemyPathElapsed >= 0.3 ||
            enemyPathTargetCell !== targetCell ||
            stepPosition < 0.14 ||
            (enemyNextStep.x === from.x && enemyNextStep.z === from.z)
          ) {
            enemyNextStep = shortestPath(state.maze, from, to);
            enemyPathTargetCell = targetCell;
            enemyPathElapsed = 0;
          }
          if (enemyNextStep) {
            tx = enemyNextStep.x + 0.5;
            tz = enemyNextStep.z + 0.5;
          }
        }
        if (sameCell || enemyNextStep) {
          const dx = tx - enemyWorldX,
            dz = tz - enemyWorldZ,
            length = Math.hypot(dx, dz);
          if (length > (sameCell ? 0.001 : 0.02)) {
            const distance = Math.hypot(target.x - enemyWorldX, target.z - enemyWorldZ);
            const alerted = distance < 16 || (target.flashlightOn && distance < 23);
            const speed = distance >= 26 ? 3.8 : distance < 5 ? 3.45 : alerted ? 2.8 : 2.35;
            const amount = Math.min(length, dt * speed);
            enemy = { x: enemy.x + (dx / length) * amount, z: enemy.z + (dz / length) * amount };
          }
        }
      }
    } else {
      enemyNextStep = null;
      enemyPathElapsed = 0;
      enemyPathTargetCell = '';
    }
    const provisional = {
      ...state,
      players,
      enemy,
      enemyNextStep,
      enemyPathElapsed,
      enemyPathTargetCell,
    };
    players = players.map((player) => advancePlayer(provisional, player, 0));
    const next = finishIfEveryoneIsOut({ ...provisional, players });
    return next;
  },

  onPlayerLeave(state, playerId, permanent = false) {
    if (!permanent) return state;
    const players = state.players.map((player) =>
      player.id === playerId ? { ...player, status: 'spectator' as const } : player,
    );
    return finishIfEveryoneIsOut({ ...state, players });
  },

  getPublicState: publicSnapshot,
  getPrivateState: () => null,
  getStreamSnapshot: (state) => publicSnapshot(state),
  getSnapshotKey: (state) =>
    JSON.stringify({
      players: state.players.map(
        ({ id, x, z, yaw, status, battery, stamina, sanity, flashlightOn, paused }) => [
          id,
          x.toFixed(1),
          z.toFixed(1),
          yaw.toFixed(2),
          status,
          Math.round(battery),
          Math.round(stamina),
          Math.round(sanity),
          flashlightOn,
          paused,
        ],
      ),
      enemy: [state.enemy.x.toFixed(1), state.enemy.z.toFixed(1)],
      items: state.items,
      finished: state.finished,
    }),
  isFinished: (state) => state.finished,
  getFinalStandings: (state) =>
    state.players
      .slice()
      .sort((a, b) => (a.status === 'escaped' ? -1 : 1) - (b.status === 'escaped' ? -1 : 1))
      .map((player, index) => ({
        playerId: player.id,
        rank: index + 1,
        points: player.status === 'escaped' ? 1 : 0,
      })),
};
