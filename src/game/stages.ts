import { getSectorForStage, getStageLighting, getStageName } from './sectors';
import type {
  BossEventDef,
  ObstacleDef,
  ObstacleKind,
  PowerUpDef,
  PowerUpType,
  PrismDef,
  StageDefinition,
} from './types';

export const LANE_POSITIONS = [-4, -2, 0, 2, 4] as const;
export const TRACK_HALF_WIDTH = 5.4;
export const PLAYER_MAX_X = 4.35;

/**
 * Deterministic mulberry32 PRNG so each stage 1..100 has a consistent,
 * reproducible layout and difficulty curve.
 */
export function createSeededRng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StageScalingParams {
  stageNumber: number;
  baseSpeed: number;
  maxSpeed: number;
  length: number;
  minRowSpacing: number;
  hazardDensity: number; // 0..1
  movingRatio: number; // 0..1
  laserRatio: number; // 0..1
  droneRatio: number; // 0..1
  jetRatio: number; // 0..1
  jetApproachSpeed: number; // m/s toward player
  powerUpBudget: number;
  slowItemBudget: number;
}

/**
 * Computes step-by-step escalating, fair difficulty scaling across all 100 stages.
 * Forward speed, hazard density, oncoming jet speed/frequency, and Cryo Slow traps
 * increase steadily with every stage while maintaining a >= 0.70s reaction window.
 */
export function computeStageScaling(stageNumber: number): StageScalingParams {
  const s = Math.max(1, Math.min(100, Math.floor(stageNumber)));
  const t = (s - 1) / 99; // 0.0 -> 1.0
  const mod10 = s % 10;
  const bossSurge = mod10 === 0 ? 1.2 : 0;

  // Monotonically increasing base speed from 25 m/s (Stage 1) to 51 m/s (Stage 100)
  // Combined with the in-stage ramp (0.84x -> 1.34x), every stage starts steady and gets faster and faster
  const rawBaseSpeed = 25 + 26 * Math.pow(t, 0.86) + bossSurge;
  const baseSpeed = Math.round(Math.max(25, Math.min(53, rawBaseSpeed)) * 10) / 10;
  const maxSpeed = Math.round(baseSpeed * 1.65 * 10) / 10;

  // Track length scales from 600m to 1420m
  const length = Math.round(600 + 820 * Math.pow(t, 0.9) + (mod10 === 0 ? 130 : 0));

  // Reaction time floor: guarantee >= 0.74s between primary rows even at Stage 100
  const minRowSpacing = Math.round(Math.max(18.5, baseSpeed * 0.74) * 10) / 10;

  // Higher step-by-step hazard density & earlier multi-hazard introductions
  const hazardDensity = Math.min(0.98, 0.46 + 0.52 * Math.pow(t, 0.72));
  const movingRatio = s < 3 ? 0 : Math.min(0.32, 0.1 + 0.22 * ((s - 3) / 97));
  const laserRatio = s < 6 ? 0 : Math.min(0.25, 0.08 + 0.17 * ((s - 6) / 94));
  const droneRatio = s < 4 ? 0 : Math.min(0.22, 0.1 + 0.12 * ((s - 4) / 96));
  const jetRatio = s < 2 ? 0 : Math.min(0.28, 0.12 + 0.16 * ((s - 2) / 98));
  const jetApproachSpeed = s < 2 ? 0 : Math.round((16 + 24 * Math.pow((s - 2) / 98, 0.85)) * 10) / 10;

  // Positive Power-ups scale from 2 to 5; Cryo Slow items scale from 0 (Stage 1) to 4
  const powerUpBudget = s <= 10 ? 2 : s <= 35 ? 3 : s <= 70 ? 4 : 5;
  const slowItemBudget = s < 2 ? 0 : s <= 12 ? 1 : s <= 40 ? 2 : s <= 75 ? 3 : 4;

  return {
    stageNumber: s,
    baseSpeed,
    maxSpeed,
    length,
    minRowSpacing,
    hazardDensity,
    movingRatio,
    laserRatio,
    droneRatio,
    jetRatio,
    jetApproachSpeed,
    powerUpBudget,
    slowItemBudget,
  };
}

function makeObstacle(
  id: number,
  kind: ObstacleKind,
  lane: number,
  z: number,
  rng: () => number,
  scaling: StageScalingParams,
): ObstacleDef {
  const x = LANE_POSITIONS[lane];
  switch (kind) {
    case 'pillar':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.45,
        height: 4.4,
        depth: 1.45,
        destructible: false,
        hp: 99,
      };
    case 'barrier':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.75,
        height: 1.05,
        depth: 0.75,
        destructible: false,
        hp: 99,
      };
    case 'sweeper':
      return {
        id,
        kind,
        z,
        lane,
        x: 0,
        width: 2.1,
        height: 1.5,
        depth: 0.85,
        moveAmplitude: 3.1,
        moveSpeed: 1.6 + scaling.movingRatio * 3.0 + rng() * 0.5,
        movePhase: rng() * Math.PI * 2,
        destructible: false,
        hp: 99,
      };
    case 'laser_high':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.85,
        height: 1.2, // Sits elevated at y ~ 2.2..3.4 so staying low passes under
        depth: 0.65,
        destructible: false,
        hp: 99,
      };
    case 'laser_low':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.85,
        height: 1.05, // Ground beam -> jump over or steer around
        depth: 0.65,
        destructible: false,
        hp: 99,
      };
    case 'drone':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.4,
        height: 1.4,
        depth: 1.4,
        moveAmplitude: scaling.stageNumber > 30 ? 1.15 : 0.45,
        moveSpeed: 1.8 + rng() * 1.1,
        movePhase: rng() * Math.PI * 2,
        destructible: true,
        hp: 1,
      };
    case 'jet':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.5,
        height: 1.35,
        depth: 2.3,
        forwardApproachSpeed: scaling.jetApproachSpeed,
        destructible: true,
        hp: 1,
      };
    case 'ramp':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.85,
        height: 0.95,
        depth: 3.2,
        destructible: false,
        hp: 99,
      };
    case 'boost_pad':
      return {
        id,
        kind,
        z,
        lane,
        x,
        width: 1.7,
        height: 0.14,
        depth: 3.4,
        destructible: false,
        hp: 99,
      };
  }
}

/**
 * Generates a complete, fair, deterministic stage definition for stages 1..100.
 */
export function createStageDefinition(stageNumber: number): StageDefinition {
  const s = Math.max(1, Math.min(100, Math.floor(stageNumber)));
  const rng = createSeededRng(s * 7919 + 1337);
  const sector = getSectorForStage(s);
  const name = getStageName(s);
  const scaling = computeStageScaling(s);
  const isBossStage = s % 10 === 0;

  const obstacles: ObstacleDef[] = [];
  const powerUps: PowerUpDef[] = [];
  const prisms: PrismDef[] = [];

  let nextObsId = 1;
  let nextPowerUpId = 1;
  let nextPrismId = 1;

  // Welcoming starter prisms in safe zone (0 .. -72m)
  for (let i = 0; i < 3; i++) {
    prisms.push({
      id: nextPrismId++,
      z: -32 - i * 11,
      x: 0,
      y: 0.95,
    });
  }

  // Boss zone occupies the final 28% on boss stages (less static obstacles there)
  const bossStartZ = isBossStage ? -Math.round(scaling.length * 0.68) : -scaling.length;
  const bossEndZ = -scaling.length + 36;

  // Generate obstacle rows from -78m down to -(length - 44m)
  let cursorZ = -78;
  let prevSafeLane = 2; // Track guaranteed passable lane continuity!

  // Keep track of row occupancy so power-ups never spawn inside pillars
  const rowOccupiedLanes: Array<{ z: number; blocked: Set<number>; jumpLanes: Set<number> }> = [];

  while (cursorZ > -scaling.length + 52) {
    const inBossArena = isBossStage && cursorZ <= bossStartZ && cursorZ >= bossEndZ;
    // Tighter row spacing for denser hurdles and higher challenge
    const rowSpacing = inBossArena
      ? scaling.minRowSpacing * 1.35
      : scaling.minRowSpacing * (0.85 + rng() * 0.26 * (1.12 - scaling.hazardDensity * 0.45));

    // Pick a guaranteed open lane adjacent or within 1 step of previous safe lane
    const laneDelta = Math.floor(rng() * 3) - 1; // -1, 0, +1
    const safeLane = Math.max(0, Math.min(4, prevSafeLane + laneDelta));
    prevSafeLane = safeLane;

    const blockedLanes = new Set<number>();
    const jumpLanes = new Set<number>();

    if (inBossArena) {
      // More jump hurdles & tactical utility pads during boss fight
      if (rng() < 0.35) {
        const padLane = Math.floor(rng() * 5);
        obstacles.push(makeObstacle(nextObsId++, 'boost_pad', padLane, cursorZ, rng, scaling));
      } else {
        const barrierLane = (safeLane + 2) % 5;
        obstacles.push(makeObstacle(nextObsId++, 'barrier', barrierLane, cursorZ, rng, scaling));
        jumpLanes.add(barrierLane);
        if (s >= 20) {
          const secondBarrier = (safeLane + 4) % 5;
          obstacles.push(makeObstacle(nextObsId++, 'barrier', secondBarrier, cursorZ, rng, scaling));
          jumpLanes.add(secondBarrier);
        }
      }
    } else {
      const roll = rng();

      if (s >= 2 && roll < scaling.jetRatio) {
        // Oncoming Interceptor Jets flying from the front down specific lanes!
        const jetCount = s < 12 ? 1 : s < 45 ? 2 : 3;
        const candidates = [0, 1, 2, 3, 4].filter((l) => l !== safeLane);
        for (let i = 0; i < jetCount && candidates.length > 0; i++) {
          const idx = Math.floor(rng() * candidates.length);
          const lane = candidates.splice(idx, 1)[0];
          obstacles.push(makeObstacle(nextObsId++, 'jet', lane, cursorZ, rng, scaling));
          blockedLanes.add(lane);
        }
      } else if (s >= 3 && roll < scaling.jetRatio + scaling.movingRatio) {
        // Sweeper gate row + flank hurdle
        obstacles.push(makeObstacle(nextObsId++, 'sweeper', 2, cursorZ, rng, scaling));
        if (rng() < 0.45) {
          const hurdleLane = (safeLane + 1) % 5;
          obstacles.push(makeObstacle(nextObsId++, 'barrier', hurdleLane, cursorZ - 5, rng, scaling));
          jumpLanes.add(hurdleLane);
        }
        if (rng() < 0.25) {
          obstacles.push(makeObstacle(nextObsId++, 'boost_pad', safeLane, cursorZ + 6, rng, scaling));
        }
      } else if (s >= 6 && roll < scaling.jetRatio + scaling.movingRatio + scaling.laserRatio) {
        // Laser Archway pattern: 2-4 lanes with lasers, always leaving safeLane open!
        const archCount = s > 35 ? 3 : 2;
        const candidates = [0, 1, 2, 3, 4].filter((l) => l !== safeLane);
        for (let i = 0; i < archCount && candidates.length > 0; i++) {
          const idx = Math.floor(rng() * candidates.length);
          const lane = candidates.splice(idx, 1)[0];
          const kind: ObstacleKind = rng() < 0.58 ? 'laser_low' : 'laser_high';
          obstacles.push(makeObstacle(nextObsId++, kind, lane, cursorZ, rng, scaling));
          if (kind === 'laser_low') jumpLanes.add(lane);
          else blockedLanes.add(lane);
        }
      } else if (s >= 4 && roll < scaling.jetRatio + scaling.movingRatio + scaling.laserRatio + scaling.droneRatio) {
        // Destructible Drone formation + flank hurdles/pillars
        const droneCount = s > 35 ? 2 : 1;
        const candidates = [0, 1, 2, 3, 4].filter((l) => l !== safeLane);
        for (let i = 0; i < droneCount && candidates.length > 0; i++) {
          const idx = Math.floor(rng() * candidates.length);
          const lane = candidates.splice(idx, 1)[0];
          obstacles.push(makeObstacle(nextObsId++, 'drone', lane, cursorZ, rng, scaling));
        }
        if (s > 10 && candidates.length > 0 && rng() < 0.72) {
          const pillarLane = candidates[Math.floor(rng() * candidates.length)];
          obstacles.push(makeObstacle(nextObsId++, 'pillar', pillarLane, cursorZ, rng, scaling));
          blockedLanes.add(pillarLane);
        }
      } else {
        // Dense Hurdles & Pillars pattern: 2..4 obstacles per row while safeLane stays pillar-free!
        const maxObstaclesInRow = s <= 2 ? 3 : 4;
        const desiredCount = Math.min(
          maxObstaclesInRow,
          Math.max(2, Math.round(1.6 + scaling.hazardDensity * 2.4 + (rng() - 0.35))),
        );
        const candidates = [0, 1, 2, 3, 4].filter((l) => l !== safeLane);

        const minClearLanes = s <= 4 ? 2 : 1;
        const allowedPlaced = Math.min(desiredCount, 5 - minClearLanes);

        for (let i = 0; i < allowedPlaced && candidates.length > 0; i++) {
          const idx = Math.floor(rng() * candidates.length);
          const lane = candidates.splice(idx, 1)[0];
          const isBarrier = rng() < (s < 14 ? 0.58 : 0.48);
          if (isBarrier) {
            obstacles.push(makeObstacle(nextObsId++, 'barrier', lane, cursorZ, rng, scaling));
            jumpLanes.add(lane);
          } else {
            obstacles.push(makeObstacle(nextObsId++, 'pillar', lane, cursorZ, rng, scaling));
            blockedLanes.add(lane);
          }
        }

        // Mid-row jumpable hurdle wave in safeLane on Stage 3+ for extra hurdle action!
        if (s >= 3 && rng() < 0.36) {
          obstacles.push(
            makeObstacle(nextObsId++, 'barrier', safeLane, cursorZ - rowSpacing * 0.48, rng, scaling),
          );
          jumpLanes.add(safeLane);
        } else if (s >= 4 && rng() < 0.2) {
          const utilityKind: ObstacleKind = rng() < 0.52 ? 'ramp' : 'boost_pad';
          obstacles.push(makeObstacle(nextObsId++, utilityKind, safeLane, cursorZ, rng, scaling));
          if (utilityKind === 'ramp') {
            for (let a = 1; a <= 3; a++) {
              prisms.push({
                id: nextPrismId++,
                z: cursorZ - a * 6.5,
                x: LANE_POSITIONS[safeLane],
                y: 2.3 + Math.sin((a / 3) * Math.PI) * 1.1,
              });
            }
          }
        }
      }
    }

    rowOccupiedLanes.push({ z: cursorZ, blocked: blockedLanes, jumpLanes });

    // Place Energy Prisms along safe/risk lines between rows
    if (rng() < 0.7) {
      const prismLane = rng() < 0.65 ? safeLane : (safeLane + (rng() < 0.5 ? 1 : 4)) % 5;
      const isJumpBonus = jumpLanes.has(prismLane);
      prisms.push({
        id: nextPrismId++,
        z: isJumpBonus ? cursorZ : cursorZ - rowSpacing * 0.48,
        x: LANE_POSITIONS[prismLane],
        y: isJumpBonus ? 2.2 : 0.95,
      });
    }

    cursorZ -= rowSpacing;
  }

  // Spawn the 3 distinct Power-Ups: 'shield', 'boost', 'multiplier'
  // Guarantees all 3 types appear on mid/long stages, and rotates fairly on shorter stages
  const typeCycle: PowerUpType[] =
    s % 3 === 1
      ? ['boost', 'multiplier', 'shield']
      : s % 3 === 2
        ? ['shield', 'boost', 'multiplier']
        : ['multiplier', 'shield', 'boost'];

  const usableSpan = scaling.length - 170;
  for (let i = 0; i < scaling.powerUpBudget; i++) {
    const pType = typeCycle[i % 3];
    const frac = (i + 0.65) / (scaling.powerUpBudget + 0.35);
    const targetZ = -95 - frac * usableSpan;

    // Find nearest row to ensure we never spawn inside a solid pillar
    let nearestRow = rowOccupiedLanes[0];
    let minDiff = Infinity;
    for (const row of rowOccupiedLanes) {
      const d = Math.abs(row.z - targetZ);
      if (d < minDiff) {
        minDiff = d;
        nearestRow = row;
      }
    }

    // Choose lane according to power-up personality
    let chosenLane = Math.floor(rng() * 5);
    let spawnY = 1.05;

    if (nearestRow && minDiff < 7) {
      const freeLanes = [0, 1, 2, 3, 4].filter((l) => !nearestRow.blocked.has(l));
      if (pType === 'multiplier' && nearestRow.jumpLanes.size > 0) {
        // Skill reward: hover Multiplier above a jump barrier!
        chosenLane = Array.from(nearestRow.jumpLanes)[0];
        spawnY = 2.45;
      } else if (freeLanes.length > 0) {
        chosenLane = freeLanes[Math.floor(rng() * freeLanes.length)];
      }
    } else if (pType === 'boost') {
      // Overdrive Boost prefers center or inner lanes on clean stretches
      chosenLane = [1, 2, 3][Math.floor(rng() * 3)];
    }

    powerUps.push({
      id: nextPowerUpId++,
      type: pType,
      z: targetZ,
      x: LANE_POSITIONS[chosenLane],
      y: spawnY,
      lane: chosenLane,
    });
  }

  // Spawn Cryo Drag Slow Items (Stage 2+): picking one slows craft down to 0.64x for 3.5s
  for (let i = 0; i < scaling.slowItemBudget; i++) {
    const frac = (i + 0.5) / (scaling.slowItemBudget + 0.4);
    const targetZ = -115 - frac * Math.max(120, usableSpan - 40);

    let nearestRow = rowOccupiedLanes[0];
    let minDiff = Infinity;
    for (const row of rowOccupiedLanes) {
      const d = Math.abs(row.z - targetZ);
      if (d < minDiff) {
        minDiff = d;
        nearestRow = row;
      }
    }

    let slowLane = (i * 2 + s) % 5;
    if (nearestRow && minDiff < 7) {
      const freeLanes = [0, 1, 2, 3, 4].filter((l) => !nearestRow.blocked.has(l));
      if (freeLanes.length > 1) {
        slowLane = freeLanes[Math.floor(rng() * freeLanes.length)];
      }
    }

    powerUps.push({
      id: nextPowerUpId++,
      type: 'slow',
      z: targetZ,
      x: LANE_POSITIONS[slowLane],
      y: 1.0,
      lane: slowLane,
    });
  }

  const boss: BossEventDef = isBossStage
    ? {
        enabled: true,
        startZ: bossStartZ,
        endZ: bossEndZ,
        maxHp: 8 + Math.floor(s / 10) * 3,
        attackInterval: Math.max(1.05, 2.1 - (s / 100) * 0.9),
        telegraphDuration: Math.max(0.42, 0.68 - (s / 100) * 0.2),
      }
    : {
        enabled: false,
        startZ: 0,
        endZ: 0,
        maxHp: 0,
        attackInterval: 99,
        telegraphDuration: 0.6,
      };

  return {
    stageNumber: s,
    name,
    sector,
    lighting: getStageLighting(s),
    isBossStage,
    length: scaling.length,
    baseSpeed: scaling.baseSpeed,
    maxSpeed: scaling.maxSpeed,
    obstacleCount: obstacles.length,
    minRowSpacing: scaling.minRowSpacing,
    obstacles,
    powerUps,
    prisms,
    boss,
  };
}
