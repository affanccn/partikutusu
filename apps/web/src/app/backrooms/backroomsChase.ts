export type ChaseCell = { x: number; z: number };

export interface EnemyChaseState {
  x: number;
  z: number;
  nextStep: ChaseCell | null;
  targetCell: string;
  pathElapsed: number;
  heading: number;
}

export interface StepSoloEnemyChaseParams {
  maze: boolean[][];
  enemy: EnemyChaseState;
  playerX: number;
  playerZ: number;
  flashlightOn: boolean;
  dt: number;
}

export interface StepSoloEnemyChaseResult {
  enemy: EnemyChaseState;
  movedDistance: number;
  distanceToPlayer: number;
}

function isEnemyWalkable(maze: boolean[][], x: number, z: number, radius = 0.12): boolean {
  const height = maze.length;
  const width = maze[0]?.length ?? 0;
  for (const [cx, cz] of [
    [x - radius, z - radius],
    [x + radius, z - radius],
    [x - radius, z + radius],
    [x + radius, z + radius],
  ] as Array<[number, number]>) {
    const gx = Math.floor(cx);
    const gz = Math.floor(cz);
    if (gx < 0 || gz < 0 || gx >= width || gz >= height || !maze[gz]?.[gx]) {
      return false;
    }
  }
  return true;
}

function findNextPathCell(maze: boolean[][], from: ChaseCell, to: ChaseCell): ChaseCell | null {
  const queue: ChaseCell[] = [from];
  const fromId = `${from.x},${from.z}`;
  const targetId = `${to.x},${to.z}`;
  const previous = new Map<string, ChaseCell | null>([[fromId, null]]);

  for (let qi = 0; qi < queue.length && !previous.has(targetId); qi++) {
    const at = queue[qi]!;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as Array<[number, number]>) {
      const next = { x: at.x + dx, z: at.z + dz };
      const id = `${next.x},${next.z}`;
      if (maze[next.z]?.[next.x] && !previous.has(id)) {
        previous.set(id, at);
        queue.push(next);
      }
    }
  }

  if (!previous.has(targetId)) {
    return null;
  }

  let step: ChaseCell | undefined = to;
  while (step) {
    const parent = previous.get(`${step.x},${step.z}`);
    if (!parent || (parent.x === from.x && parent.z === from.z)) {
      return step;
    }
    step = parent;
  }
  return null;
}

/**
 * Advances the solo Backrooms monster one frame toward the player via BFS and smooth steering.
 */
export function stepSoloEnemyChase({
  maze,
  enemy,
  playerX,
  playerZ,
  flashlightOn,
  dt,
}: StepSoloEnemyChaseParams): StepSoloEnemyChaseResult {
  const safeDt = Math.max(0, dt);
  const from = { x: Math.floor(enemy.x), z: Math.floor(enemy.z) };
  const to = { x: Math.floor(playerX), z: Math.floor(playerZ) };
  const sameCell = from.x === to.x && from.z === to.z;
  const targetId = `${to.x},${to.z}`;

  let nextStep = enemy.nextStep;
  let pathElapsed = enemy.pathElapsed + safeDt;
  let targetCell = enemy.targetCell;
  let tx = playerX;
  let tz = playerZ;

  if (sameCell) {
    nextStep = to;
    targetCell = targetId;
    pathElapsed = 0;
  } else {
    const stepDist = nextStep
      ? Math.hypot(enemy.x - (nextStep.x + 0.5), enemy.z - (nextStep.z + 0.5))
      : Infinity;
    if (
      !nextStep ||
      pathElapsed >= 0.3 ||
      targetCell !== targetId ||
      stepDist < 0.14 ||
      (nextStep.x === from.x && nextStep.z === from.z)
    ) {
      nextStep = findNextPathCell(maze, from, to);
      targetCell = targetId;
      pathElapsed = 0;
    }
    if (nextStep) {
      tx = nextStep.x + 0.5;
      tz = nextStep.z + 0.5;
    }
  }

  let nextX = enemy.x;
  let nextZ = enemy.z;
  let heading = enemy.heading;
  const distToPlayer = Math.hypot(playerX - enemy.x, playerZ - enemy.z);

  if ((sameCell || nextStep) && safeDt > 0) {
    const dx = tx - enemy.x;
    const dz = tz - enemy.z;
    const length = Math.hypot(dx, dz);
    if (length > (sameCell ? 0.001 : 0.02)) {
      const alerted = distToPlayer < 16 || (flashlightOn && distToPlayer < 23);
      const speed = distToPlayer >= 26 ? 3.8 : distToPlayer < 5 ? 3.45 : alerted ? 2.8 : 2.35;
      const step = Math.min(length, safeDt * speed);
      const moveX = (dx / length) * step;
      const moveZ = (dz / length) * step;

      if (isEnemyWalkable(maze, nextX + moveX, nextZ)) {
        nextX += moveX;
      }
      if (isEnemyWalkable(maze, nextX, nextZ + moveZ)) {
        nextZ += moveZ;
      }

      // If tight corner geometry pinched both axes, nudge gently toward current cell center first.
      if (Math.hypot(nextX - enemy.x, nextZ - enemy.z) < step * 0.2) {
        const cx = from.x + 0.5 - nextX;
        const cz = from.z + 0.5 - nextZ;
        const cLen = Math.hypot(cx, cz);
        if (cLen > 0.001) {
          const nudge = Math.min(cLen, step);
          const nx = nextX + (cx / cLen) * nudge;
          const nz = nextZ + (cz / cLen) * nudge;
          if (isEnemyWalkable(maze, nx, nextZ, 0.08)) nextX = nx;
          if (isEnemyWalkable(maze, nextX, nz, 0.08)) nextZ = nz;
        }
      }

      const mdx = nextX - enemy.x;
      const mdz = nextZ - enemy.z;
      if (Math.hypot(mdx, mdz) > 0.0001) {
        heading = Math.atan2(mdx, mdz);
      }
    }
  }

  const movedDistance = Math.hypot(nextX - enemy.x, nextZ - enemy.z);
  return {
    enemy: {
      x: nextX,
      z: nextZ,
      nextStep,
      targetCell,
      pathElapsed,
      heading,
    },
    movedDistance,
    distanceToPlayer: Math.hypot(playerX - nextX, playerZ - nextZ),
  };
}
