import test from 'node:test';
import assert from 'node:assert/strict';
import { createStageDefinition, computeStageScaling, LANE_POSITIONS } from './stages';
import {
  applyHazardDamage,
  applyPowerUpPickup,
  checkObstacleHit,
  computeEffectiveScoreMultiplier,
  computeForwardSpeed,
  computeSlideSteerAxis,
  computeStarRating,
  createInitialPlayerState,
  stepPlayerSimulation,
} from './simulation';

test('all 100 stages generate cleanly with progressive scaling and fair spawn runway', () => {
  const stage1 = createStageDefinition(1);
  const stage50 = createStageDefinition(50);
  const stage100 = createStageDefinition(100);

  assert.equal(stage1.stageNumber, 1);
  assert.equal(stage50.stageNumber, 50);
  assert.equal(stage100.stageNumber, 100);

  // Incremental speed & length progression
  assert.ok(stage50.baseSpeed > stage1.baseSpeed);
  assert.ok(stage100.baseSpeed > stage50.baseSpeed);
  assert.ok(stage100.length > stage1.length);

  // Boss stages on multiples of 10
  assert.equal(stage1.isBossStage, false);
  assert.equal(stage100.isBossStage, true);
  assert.equal(createStageDefinition(10).boss.enabled, true);

  for (let s = 1; s <= 100; s++) {
    const def = createStageDefinition(s);
    assert.equal(def.stageNumber, s);
    assert.ok(def.powerUps.length >= 2, `Stage ${s} should spawn at least 2 power-ups`);

    // Ensure safe starting runway (> 2.5 seconds survival without input)
    for (const obs of def.obstacles) {
      assert.ok(obs.z <= -72, `Stage ${s} obstacle at z=${obs.z} violates safe start runway`);
    }

    // Ensure every row leaves at least 1 clear lane from solid pillars/high lasers
    const rowsByZ = new Map<number, Set<number>>();
    for (const obs of def.obstacles) {
      if (obs.kind === 'pillar' || obs.kind === 'laser_high') {
        const key = Math.round(obs.z);
        if (!rowsByZ.has(key)) rowsByZ.set(key, new Set());
        rowsByZ.get(key)!.add(obs.lane);
      }
    }
    for (const [zKey, blocked] of rowsByZ.entries()) {
      assert.ok(blocked.size < LANE_POSITIONS.length, `Stage ${s} row z=${zKey} blocks all 5 lanes`);
    }
  }
});

test('scaling curve maintains >= 0.7s reaction spacing at all 100 stages', () => {
  for (let s = 1; s <= 100; s++) {
    const scaling = computeStageScaling(s);
    const reactionSec = scaling.minRowSpacing / scaling.baseSpeed;
    assert.ok(reactionSec >= 0.7, `Stage ${s} reaction time ${reactionSec}s too tight`);
  }
});

test('three distinct power-ups affect shields, forward speed, and point multiplier', () => {
  const stage = createStageDefinition(10);
  const player = createInitialPlayerState(3);
  player.shields = 1;

  // 1. Shield Core restores +1 shield and activates Shield Aegis aura
  applyPowerUpPickup(player, 'shield');
  assert.equal(player.shields, 2);
  assert.ok(player.powerUps.shieldAegis > 0);
  const afterShieldScore = player.score;
  assert.ok(afterShieldScore > 0);

  // 2. Overdrive Boost increases forward speed significantly
  const baseSpd = computeForwardSpeed(player, stage);
  applyPowerUpPickup(player, 'boost');
  assert.ok(player.powerUps.speedBoost > 0);
  const boostedSpd = computeForwardSpeed(player, stage);
  assert.ok(boostedSpd > baseSpd * 1.25);

  // 3. Flux Multiplier doubles effective score multiplier
  const multBefore = computeEffectiveScoreMultiplier(player);
  applyPowerUpPickup(player, 'multiplier');
  assert.ok(player.powerUps.multiplier > 0);
  const multAfter = computeEffectiveScoreMultiplier(player);
  assert.ok(multAfter >= multBefore * 2);
});

test('player physics supports jump, variable jump cut, dash, and survival without input', () => {
  const stage = createStageDefinition(1);
  const player = createInitialPlayerState(3);

  // Survive 2.5 seconds with zero input
  for (let i = 0; i < 150; i++) {
    stepPlayerSimulation(player, {
      steerAxis: 0,
      jumpHeld: false,
      jumpJustPressed: false,
      jumpJustReleased: false,
      dashJustPressed: false,
      dt: 1 / 60,
      stage,
      elapsedTime: i / 60,
    });
  }
  assert.ok(player.z < -50);
  assert.equal(player.shields, 3);

  // Jump trigger
  const jumpEvt = stepPlayerSimulation(player, {
    steerAxis: 0,
    jumpHeld: true,
    jumpJustPressed: true,
    jumpJustReleased: false,
    dashJustPressed: false,
    dt: 1 / 60,
    stage,
    elapsedTime: 3,
  });
  assert.equal(jumpEvt.jumped, true);
  assert.ok(player.vy > 10);

  // Variable jump cut when released early
  const vyBeforeCut = player.vy;
  stepPlayerSimulation(player, {
    steerAxis: 0,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: true,
    dashJustPressed: false,
    dt: 1 / 60,
    stage,
    elapsedTime: 3.02,
  });
  assert.ok(player.vy < vyBeforeCut * 0.6);
});

test('obstacle collision handles barrier jumps, shield aegis absorption, and lethal hits', () => {
  const player = createInitialPlayerState(3);
  player.z = -100;
  player.x = 0;

  const barrier = {
    id: 1,
    kind: 'barrier' as const,
    z: -100,
    lane: 2,
    x: 0,
    width: 1.75,
    height: 1.05,
    depth: 0.75,
    destructible: false,
    hp: 99,
  };

  // Grounded -> hits barrier
  player.y = 0;
  assert.equal(checkObstacleHit(player, barrier, 0), 'damage');

  // Jumping high -> clears barrier
  player.y = 1.25;
  assert.equal(checkObstacleHit(player, barrier, 0), 'none');

  // With Shield Aegis -> absorbs hit instead of losing HP
  player.y = 0;
  applyPowerUpPickup(player, 'shield');
  assert.equal(checkObstacleHit(player, barrier, 0), 'aegis_break');
  const hurt = applyHazardDamage(player);
  assert.equal(hurt, false);
  assert.equal(player.shields, 3);

  // Without invuln/aegis -> loses 1 shield
  player.invulnTimer = 0;
  player.powerUps.shieldAegis = 0;
  assert.equal(applyHazardDamage(player), true);
  assert.equal(player.shields, 2);
});

test('star rating rewards full shields and prism mastery', () => {
  assert.equal(computeStarRating(3, 3, 5, 10), 3);
  assert.equal(computeStarRating(2, 3, 2, 10), 2);
  assert.equal(computeStarRating(1, 3, 1, 10), 1);
});

test('cryo slow item reduces forward speed and clears active boost', () => {
  const stage = createStageDefinition(12);
  const player = createInitialPlayerState(3);
  const normalSpd = computeForwardSpeed(player, stage);

  applyPowerUpPickup(player, 'boost');
  assert.ok(computeForwardSpeed(player, stage) > normalSpd);

  applyPowerUpPickup(player, 'slow');
  assert.equal(player.powerUps.speedBoost, 0);
  assert.ok(player.powerUps.speedSlow > 0);
  const slowedSpd = computeForwardSpeed(player, stage);
  assert.ok(slowedSpd < normalSpd * 0.7, `Expected slowed speed < 0.7x normal, got ${slowedSpd}`);
});

test('stages scale step-by-step harder with oncoming jets and distinct lighting', () => {
  const s1 = createStageDefinition(1);
  const s15 = createStageDefinition(15);
  const s60 = createStageDefinition(60);

  assert.ok(s15.baseSpeed > s1.baseSpeed);
  assert.ok(s60.baseSpeed > s15.baseSpeed);

  const hasJets15 = s15.obstacles.some((o) => o.kind === 'jet' && (o.forwardApproachSpeed ?? 0) > 0);
  assert.equal(hasJets15, true, 'Stage 15 should include oncoming front jets');

  const hasSlow15 = s15.powerUps.some((p) => p.type === 'slow');
  assert.equal(hasSlow15, true, 'Stage 15 should include Cryo Slow items');

  // Lighting shifts step-by-step between stages
  const s2 = createStageDefinition(2);
  assert.notEqual(s1.lighting.skyHorizonHex, s2.lighting.skyHorizonHex);
});

test('touch slide steering helper moves smoothly toward clamped target X and settles', () => {
  assert.equal(computeSlideSteerAxis(0, 0.01), 0);
  assert.equal(computeSlideSteerAxis(0, 3.5), 1);
  assert.equal(computeSlideSteerAxis(2.0, -3.5), -1);
  const gentle = computeSlideSteerAxis(1.0, 1.26);
  assert.ok(gentle > 0 && gentle < 1);
  // Clamps beyond track edges
  assert.equal(computeSlideSteerAxis(4.35, 20), 0);
  assert.equal(computeSlideSteerAxis(-4.35, -20), 0);
});

test('in-stage speed starts slower and accelerates faster toward finish with dense hurdles', () => {
  const stage1 = createStageDefinition(1);
  const stage20 = createStageDefinition(20);
  const player = createInitialPlayerState(3);

  player.z = 0;
  const startSpeed = computeForwardSpeed(player, stage1);
  player.z = -stage1.length * 0.5;
  const midSpeed = computeForwardSpeed(player, stage1);
  player.z = -stage1.length * 0.95;
  const endSpeed = computeForwardSpeed(player, stage1);

  assert.ok(startSpeed < stage1.baseSpeed, 'Stage should launch slower than nominal base speed');
  assert.ok(midSpeed > startSpeed, 'Speed should accelerate by mid-stage');
  assert.ok(endSpeed > midSpeed * 1.15, 'Speed should accelerate noticeably faster near finish');
  assert.ok(stage1.obstacles.length >= 35, `Expected dense hurdles on Stage 1, got ${stage1.obstacles.length}`);
  assert.ok(stage20.obstacles.length >= 50, `Expected denser hurdles on Stage 20, got ${stage20.obstacles.length}`);
});



