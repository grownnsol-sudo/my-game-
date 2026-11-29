import { PLAYER_MAX_X } from './stages';
import type {
  ActivePowerUpTimers,
  ObstacleDef,
  PlayerSaveData,
  PowerUpType,
  StageDefinition,
} from './types';

export const SAVE_STORAGE_KEY = 'hyperlane_100_save_v1';

export const POWERUP_EFFECT_CONFIG = {
  shield: {
    label: 'AEGIS SHIELD',
    aegisDuration: 3.0,
    shieldRestore: 1,
    bonusScore: 200,
  },
  boost: {
    label: 'OVERDRIVE',
    duration: 3.5,
    speedMultiplier: 1.38,
    bonusScore: 250,
  },
  multiplier: {
    label: '2X FLUX',
    duration: 8.0,
    scoreFactor: 2,
    bonusScore: 150,
  },
  slow: {
    label: 'CRYO SLOW · 0.64x',
    duration: 3.5,
    speedMultiplier: 0.64,
    bonusScore: 50,
  },
} as const;

export interface PlayerSimState {
  x: number;
  vx: number;
  y: number;
  vy: number;
  z: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  invulnTimer: number;
  blasterEnergy: number;
  blasterCooldown: number;
  shields: number;
  maxShields: number;
  damageTaken: number;
  score: number;
  combo: number;
  comboTimer: number;
  prismsCollected: number;
  dronesDestroyed: number;
  powerUps: ActivePowerUpTimers;
  padBoostTimer: number;
}

export function createInitialPlayerState(maxShields = 3): PlayerSimState {
  return {
    x: 0,
    vx: 0,
    y: 0,
    vy: 0,
    z: 0,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    blasterEnergy: 100,
    blasterCooldown: 0,
    shields: maxShields,
    maxShields,
    damageTaken: 0,
    score: 0,
    combo: 1,
    comboTimer: 0,
    prismsCollected: 0,
    dronesDestroyed: 0,
    powerUps: {
      shieldAegis: 0,
      speedBoost: 0,
      multiplier: 0,
      speedSlow: 0,
    },
    padBoostTimer: 0,
  };
}

export interface StepInput {
  steerAxis: number; // -1..+1
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  dashJustPressed: boolean;
  dt: number;
  stage: StageDefinition;
  elapsedTime: number;
}

export interface StepEvents {
  jumped: boolean;
  landed: boolean;
  dashed: boolean;
}

const GRAVITY = -36;
const JUMP_VELOCITY = 13.8;
const LATERAL_ACCEL = 78;
const LATERAL_MAX_SPEED = 11.5;
const DASH_DURATION = 0.24;
const DASH_COOLDOWN = 1.45;
const DASH_SPEED_MULT = 1.48;

export function computeForwardSpeed(player: PlayerSimState, stage: StageDefinition): number {
  const progress = Math.min(1, Math.max(0, -player.z / Math.max(1, stage.length)));
  // Start gentler at 0.84x and accelerate smoothly faster and faster up to 1.34x at finish
  const stageRamp = 0.84 + 0.5 * Math.pow(progress, 0.9);
  const progressiveBase = stage.baseSpeed * stageRamp;

  let mult = 1.0;
  if (player.powerUps.speedSlow > 0) {
    mult *= POWERUP_EFFECT_CONFIG.slow.speedMultiplier;
  }
  if (player.powerUps.speedBoost > 0) {
    mult = Math.max(mult, POWERUP_EFFECT_CONFIG.boost.speedMultiplier);
  }
  if (player.padBoostTimer > 0) {
    mult = Math.max(mult, 1.32);
  }
  if (player.dashTimer > 0) {
    mult = Math.max(mult, DASH_SPEED_MULT);
  }
  return Math.min(stage.maxSpeed * 1.18, progressiveBase * mult);
}

export function computeEffectiveScoreMultiplier(player: PlayerSimState): number {
  const flux = player.powerUps.multiplier > 0 ? POWERUP_EFFECT_CONFIG.multiplier.scoreFactor : 1;
  return player.combo * flux;
}

export function computeSlideSteerAxis(currentX: number, targetX: number): number {
  const clampedTarget = Math.max(-PLAYER_MAX_X, Math.min(PLAYER_MAX_X, targetX));
  const delta = clampedTarget - currentX;
  if (Math.abs(delta) < 0.04) return 0;
  return Math.max(-1, Math.min(1, delta / 0.52));
}

export function applyPowerUpPickup(player: PlayerSimState, type: PowerUpType): void {
  const mult = computeEffectiveScoreMultiplier(player);
  if (type === 'shield') {
    player.shields = Math.min(player.maxShields, player.shields + POWERUP_EFFECT_CONFIG.shield.shieldRestore);
    player.powerUps.shieldAegis = Math.max(
      player.powerUps.shieldAegis,
      POWERUP_EFFECT_CONFIG.shield.aegisDuration,
    );
    player.score += Math.round(POWERUP_EFFECT_CONFIG.shield.bonusScore * mult);
  } else if (type === 'boost') {
    player.powerUps.speedSlow = 0; // Overdrive clears Cryo Slow
    player.powerUps.speedBoost = Math.max(
      player.powerUps.speedBoost,
      POWERUP_EFFECT_CONFIG.boost.duration,
    );
    player.score += Math.round(POWERUP_EFFECT_CONFIG.boost.bonusScore * mult);
  } else if (type === 'multiplier') {
    player.powerUps.multiplier = Math.max(
      player.powerUps.multiplier,
      POWERUP_EFFECT_CONFIG.multiplier.duration,
    );
    player.combo = Math.min(8, player.combo + 1);
    player.comboTimer = 4.5;
    player.score += Math.round(POWERUP_EFFECT_CONFIG.multiplier.bonusScore * mult);
  } else if (type === 'slow') {
    player.powerUps.speedBoost = 0;
    player.padBoostTimer = 0;
    player.powerUps.speedSlow = Math.max(
      player.powerUps.speedSlow,
      POWERUP_EFFECT_CONFIG.slow.duration,
    );
    player.score += Math.round(POWERUP_EFFECT_CONFIG.slow.bonusScore * mult);
  }
}

export function stepPlayerSimulation(player: PlayerSimState, input: StepInput): StepEvents {
  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  const events: StepEvents = { jumped: false, landed: false, dashed: false };

  // Timers decay
  if (player.coyoteTimer > 0) player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  if (player.jumpBufferTimer > 0) player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
  if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.blasterCooldown > 0) player.blasterCooldown = Math.max(0, player.blasterCooldown - dt);
  if (player.padBoostTimer > 0) player.padBoostTimer = Math.max(0, player.padBoostTimer - dt);

  if (player.powerUps.shieldAegis > 0) {
    player.powerUps.shieldAegis = Math.max(0, player.powerUps.shieldAegis - dt);
  }
  if (player.powerUps.speedBoost > 0) {
    player.powerUps.speedBoost = Math.max(0, player.powerUps.speedBoost - dt);
  }
  if (player.powerUps.multiplier > 0) {
    player.powerUps.multiplier = Math.max(0, player.powerUps.multiplier - dt);
  }
  if (player.powerUps.speedSlow > 0) {
    player.powerUps.speedSlow = Math.max(0, player.powerUps.speedSlow - dt);
  }

  // Combo decay
  if (player.comboTimer > 0) {
    player.comboTimer = Math.max(0, player.comboTimer - dt);
    if (player.comboTimer === 0 && player.combo > 1) {
      player.combo = 1;
    }
  }

  // Blaster energy passive recharge
  player.blasterEnergy = Math.min(100, player.blasterEnergy + dt * 22);

  // Jump input buffer
  if (input.jumpJustPressed) {
    player.jumpBufferTimer = 0.12;
  }

  // Phase Dash edge trigger
  if (input.dashJustPressed && player.dashCooldown <= 0) {
    player.dashTimer = DASH_DURATION;
    player.dashCooldown = DASH_COOLDOWN;
    player.invulnTimer = Math.max(player.invulnTimer, DASH_DURATION + 0.06);
    if (Math.abs(input.steerAxis) > 0.1) {
      player.vx = Math.sign(input.steerAxis) * LATERAL_MAX_SPEED * 1.45;
    }
    events.dashed = true;
  }

  // Lateral arcade steering with snappy damping
  const targetVx = input.steerAxis * LATERAL_MAX_SPEED;
  if (Math.abs(input.steerAxis) > 0.05) {
    const dv = targetVx - player.vx;
    const step = Math.sign(dv) * Math.min(Math.abs(dv), LATERAL_ACCEL * dt);
    player.vx += step;
  } else {
    player.vx *= Math.exp(-16 * dt);
    if (Math.abs(player.vx) < 0.05) player.vx = 0;
  }

  player.x += player.vx * dt;
  if (player.x < -PLAYER_MAX_X) {
    player.x = -PLAYER_MAX_X;
    if (player.vx < 0) player.vx = 0;
  } else if (player.x > PLAYER_MAX_X) {
    player.x = PLAYER_MAX_X;
    if (player.vx > 0) player.vx = 0;
  }

  // Coyote time & buffered jump execution
  if (player.grounded) {
    player.coyoteTimer = 0.11;
  }
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    events.jumped = true;
  }

  // Variable jump height cut when jump key is released early
  if (input.jumpJustReleased && player.vy > 4.2) {
    player.vy *= 0.48;
  }

  // Vertical integration
  if (!player.grounded || player.vy > 0) {
    player.vy += GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) {
      player.y = 0;
      player.vy = 0;
      player.grounded = true;
      events.landed = true;
    }
  }

  // Forward motion
  const forwardSpeed = computeForwardSpeed(player, input.stage);
  const dz = forwardSpeed * dt;
  player.z -= dz;

  // Distance score (boosted by speed boost & multiplier)
  const distMult = computeEffectiveScoreMultiplier(player) * (player.powerUps.speedBoost > 0 ? 1.5 : 1.0);
  player.score += dz * 2.2 * distMult;

  return events;
}

export function getObstacleWorldX(obs: ObstacleDef, elapsedTime: number): number {
  if ((obs.kind === 'sweeper' || obs.kind === 'drone') && obs.moveAmplitude && obs.moveSpeed) {
    const phase = obs.movePhase ?? 0;
    return obs.x + Math.sin(elapsedTime * obs.moveSpeed + phase) * obs.moveAmplitude;
  }
  return obs.x;
}

export type CollisionOutcome = 'none' | 'damage' | 'aegis_break' | 'boost_pad' | 'ramp';

export function checkObstacleHit(
  player: PlayerSimState,
  obs: ObstacleDef,
  elapsedTime: number,
): CollisionOutcome {
  if (obs.destroyed) return 'none';

  // Z overlap check (player hull depth ~1.4m, half-depth 0.7m)
  const playerHalfZ = 0.68;
  const obsHalfZ = obs.depth * 0.5;
  if (Math.abs(player.z - obs.z) > playerHalfZ + obsHalfZ) {
    return 'none';
  }

  const obsX = getObstacleWorldX(obs, elapsedTime);
  const playerHalfX = 0.58;
  const obsHalfX = obs.width * 0.5;
  if (Math.abs(player.x - obsX) > playerHalfX + obsHalfX) {
    return 'none';
  }

  // Utility floor tiles
  if (obs.kind === 'boost_pad') {
    return player.y < 0.75 ? 'boost_pad' : 'none';
  }
  if (obs.kind === 'ramp') {
    return player.y < 1.15 ? 'ramp' : 'none';
  }

  // Vertical overlap checks per obstacle type
  const playerBottom = player.y;
  const playerTop = player.y + 0.92;

  if (obs.kind === 'laser_high') {
    // Laser beam sits at y = 1.65..2.95 -> safe to slide/stay grounded underneath!
    if (playerTop < 1.55 || playerBottom > 3.1) return 'none';
  } else if (obs.kind === 'barrier' || obs.kind === 'laser_low') {
    // Low barrier / ground laser up to y = 1.05 -> jump over cleanly
    if (playerBottom >= obs.height - 0.08) return 'none';
  } else if (obs.kind === 'sweeper' || obs.kind === 'drone' || obs.kind === 'jet') {
    if (playerBottom >= obs.height + 0.35) return 'none';
  } else if (obs.kind === 'pillar') {
    if (playerBottom >= obs.height) return 'none';
  }

  // Invulnerability / Phase Dash / Shield Aegis
  if (player.dashTimer > 0 || player.invulnTimer > 0) {
    return 'none';
  }

  if (player.powerUps.shieldAegis > 0) {
    return 'aegis_break';
  }

  return 'damage';
}

export function applyHazardDamage(player: PlayerSimState): boolean {
  if (player.invulnTimer > 0 || player.dashTimer > 0) return false;
  if (player.powerUps.shieldAegis > 0) {
    player.powerUps.shieldAegis = 0;
    player.invulnTimer = 0.85;
    return false;
  }
  player.shields = Math.max(0, player.shields - 1);
  player.damageTaken += 1;
  player.invulnTimer = 1.25;
  player.combo = 1;
  player.comboTimer = 0;
  return true;
}

export function computeStarRating(
  shieldsRemaining: number,
  maxShields: number,
  prismsCollected: number,
  totalPrisms: number,
): number {
  const prismRatio = totalPrisms > 0 ? prismsCollected / totalPrisms : 1;
  if (shieldsRemaining >= maxShields && prismRatio >= 0.45) return 3;
  if (shieldsRemaining >= 2 || prismRatio >= 0.6) return 2;
  return 1;
}

export function loadSaveData(): PlayerSaveData {
  const fallback: PlayerSaveData = {
    highestUnlockedStage: 1,
    totalScore: 0,
    records: {},
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    return {
      highestUnlockedStage: Math.max(1, Math.min(100, Number(parsed.highestUnlockedStage) || 1)),
      totalScore: Math.max(0, Number(parsed.totalScore) || 0),
      records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
    };
  } catch {
    return fallback;
  }
}

export function saveStageVictory(
  current: PlayerSaveData,
  stageNumber: number,
  score: number,
  stars: number,
): PlayerSaveData {
  const prev = current.records[stageNumber];
  const bestScore = Math.max(prev?.bestScore ?? 0, Math.round(score));
  const bestStars = Math.max(prev?.stars ?? 0, stars);
  const nextRecords = {
    ...current.records,
    [stageNumber]: { bestScore, stars: bestStars },
  };
  const nextUnlocked = Math.min(100, Math.max(current.highestUnlockedStage, stageNumber + 1));
  const totalScore = Object.values(nextRecords).reduce((sum, r) => sum + r.bestScore, 0);
  const updated: PlayerSaveData = {
    highestUnlockedStage: nextUnlocked,
    totalScore,
    records: nextRecords,
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}
