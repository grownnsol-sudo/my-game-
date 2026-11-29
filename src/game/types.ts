export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PowerUpType = 'shield' | 'boost' | 'multiplier' | 'slow';

export type ObstacleKind =
  | 'pillar'      // Full-height architectural monolith -> steer around
  | 'barrier'     // Low plasma hurdle -> jump over or steer around
  | 'sweeper'     // Moving lateral drone barrier -> time & steer around
  | 'laser_high'  // Overhead arch with mid-air laser -> stay low or steer around gap
  | 'laser_low'   // Overhead arch with ground laser -> jump over or steer around
  | 'drone'       // Destructible scout core -> shatter with Pulse Blaster / Dash or dodge
  | 'jet'         // Oncoming interceptor jet flying toward player from front
  | 'ramp'        // Angled boost ramp -> launches player into aerial arc
  | 'boost_pad';  // Recessed floor chevron -> brief velocity surge + score

export interface SectorTheme {
  id: number; // 1..5
  name: string;
  subtitle: string;
  skyTopHex: number;
  skyHorizonHex: number;
  fogHex: number;
  fogDensity: number;
  deckColorHex: number;
  laneLineHex: number;
  railColorHex: number;
  accentPrimaryHex: number;
  accentSecondaryHex: number;
  hazardHex: number;
  keyLightHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  uiAccentCss: string;
}

export interface StageLightingProfile {
  skyHorizonHex: number;
  fogHex: number;
  keyLightHex: number;
  keyLightIntensity: number;
  keyLightPosX: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  accentPrimaryHex: number;
}

export interface ObstacleDef {
  id: number;
  kind: ObstacleKind;
  z: number; // Negative Z along forward track (0 at start -> -length at finish)
  lane: number; // 0..4 (maps to X: -4, -2, 0, +2, +4)
  x: number;
  width: number;
  height: number;
  depth: number;
  moveAmplitude?: number; // For sweepers/drones
  moveSpeed?: number;
  movePhase?: number;
  forwardApproachSpeed?: number; // For oncoming jets (+Z velocity toward player)
  destructible: boolean;
  hp: number;
  destroyed?: boolean;
}

export interface PowerUpDef {
  id: number;
  type: PowerUpType;
  z: number;
  x: number;
  y: number; // Ground height ~1.0 or aerial ~3.2
  lane: number;
  collected?: boolean;
}

export interface PrismDef {
  id: number;
  z: number;
  x: number;
  y: number;
  collected?: boolean;
}

export interface BossEventDef {
  enabled: boolean;
  startZ: number; // Z where boss activates
  endZ: number;
  maxHp: number;
  attackInterval: number;
  telegraphDuration: number;
}

export interface StageDefinition {
  stageNumber: number; // 1..100
  name: string;
  sector: SectorTheme;
  lighting: StageLightingProfile;
  isBossStage: boolean;
  length: number; // Track length in meters
  baseSpeed: number; // Forward speed in m/s
  maxSpeed: number;
  obstacleCount: number;
  minRowSpacing: number;
  obstacles: ObstacleDef[];
  powerUps: PowerUpDef[];
  prisms: PrismDef[];
  boss: BossEventDef;
}

export interface ActivePowerUpTimers {
  shieldAegis: number; // seconds remaining of protective aegis aura
  speedBoost: number;  // seconds remaining of overdrive boost
  multiplier: number;  // seconds remaining of 2x point multiplier
  speedSlow: number;   // seconds remaining of cryo drag slow
}

export interface HudSnapshot {
  stageNumber: number;
  stageName: string;
  sectorName: string;
  sectorAccent: string;
  isBossStage: boolean;
  shields: number;
  maxShields: number;
  score: number;
  combo: number;
  comboTimer: number;
  progress: number; // 0..1
  speedKmh: number;
  dashCooldownRatio: number; // 0 = ready, 1 = cooling
  blasterEnergy: number; // 0..100
  powerUps: ActivePowerUpTimers;
  bossHpRatio: number; // 0..1 when boss active, -1 otherwise
  bossActive: boolean;
  prismsCollected: number;
  totalPrisms: number;
  dronesDestroyed: number;
  craftXRatio: number; // -1..+1 lateral position ratio
  bannerText: string | null;
}

export interface RunSummary {
  stageNumber: number;
  stageName: string;
  sectorName: string;
  victory: boolean;
  score: number;
  bestScore: number;
  stars: number; // 0..3
  clearTimeSec: number;
  progressPercent: number;
  shieldsRemaining: number;
  damageTaken: number;
  prismsCollected: number;
  totalPrisms: number;
  dronesDestroyed: number;
  bossDefeated: boolean;
  bossHpRemainingPercent: number;
}

export interface StageRecord {
  bestScore: number;
  stars: number;
}

export interface PlayerSaveData {
  highestUnlockedStage: number;
  totalScore: number;
  records: Record<number, StageRecord>;
}
