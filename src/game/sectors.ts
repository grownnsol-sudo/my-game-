import type { SectorTheme, StageLightingProfile } from './types';

function shiftHexColor(baseHex: number, hueDelta: number, satDelta = 0, lightDelta = 0): number {
  const r = ((baseHex >> 16) & 255) / 255;
  const g = ((baseHex >> 8) & 255) / 255;
  const b = (baseHex & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }

  h = (((h + hueDelta) % 1) + 1) % 1;
  s = Math.max(0, Math.min(1, s + satDelta));
  l = Math.max(0.05, Math.min(0.95, l + lightDelta));

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  let nr = l;
  let ng = l;
  let nb = l;
  if (s !== 0) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    nr = hue2rgb(p, q, h + 1 / 3);
    ng = hue2rgb(p, q, h);
    nb = hue2rgb(p, q, h - 1 / 3);
  }
  return (
    (Math.round(nr * 255) << 16) |
    (Math.round(ng * 255) << 8) |
    Math.round(nb * 255)
  );
}

export const SECTORS: SectorTheme[] = [
  {
    id: 1,
    name: 'SOLAR FOUNDRY',
    subtitle: 'Orbital Forge Skyway',
    skyTopHex: 0x0b1528,
    skyHorizonHex: 0x1d2d4a,
    fogHex: 0x1a2842,
    fogDensity: 0.0082,
    deckColorHex: 0x182133,
    laneLineHex: 0x38bdf8,
    railColorHex: 0x2a3954,
    accentPrimaryHex: 0x38bdf8,
    accentSecondaryHex: 0xf59e0b,
    hazardHex: 0xf43f5e,
    keyLightHex: 0xfff0d4,
    hemiSkyHex: 0x7dd3fc,
    hemiGroundHex: 0x1e293b,
    uiAccentCss: '#38bdf8',
  },
  {
    id: 2,
    name: 'AZURE HORIZON',
    subtitle: 'Stratosphere Transit',
    skyTopHex: 0x071a2f,
    skyHorizonHex: 0x123e5e,
    fogHex: 0x113654,
    fogDensity: 0.008,
    deckColorHex: 0x122338,
    laneLineHex: 0x2dd4bf,
    railColorHex: 0x1e3f5c,
    accentPrimaryHex: 0x2dd4bf,
    accentSecondaryHex: 0x60a5fa,
    hazardHex: 0xfb7185,
    keyLightHex: 0xe0f2fe,
    hemiSkyHex: 0x67e8f9,
    hemiGroundHex: 0x0f172a,
    uiAccentCss: '#2dd4bf',
  },
  {
    id: 3,
    name: 'CRIMSON VECTOR',
    subtitle: 'Thermal Relay Canyon',
    skyTopHex: 0x1a0c18,
    skyHorizonHex: 0x3d1828,
    fogHex: 0x331422,
    fogDensity: 0.0085,
    deckColorHex: 0x1f1621,
    laneLineHex: 0xfb923c,
    railColorHex: 0x452232,
    accentPrimaryHex: 0xfb923c,
    accentSecondaryHex: 0xfbbf24,
    hazardHex: 0xff2a55,
    keyLightHex: 0xffedd5,
    hemiSkyHex: 0xfda4af,
    hemiGroundHex: 0x1c1018,
    uiAccentCss: '#fb923c',
  },
  {
    id: 4,
    name: 'EMERALD CIRCUIT',
    subtitle: 'Bio-Lattice Conduit',
    skyTopHex: 0x061b18,
    skyHorizonHex: 0x113d34,
    fogHex: 0x0e342d,
    fogDensity: 0.0084,
    deckColorHex: 0x10221e,
    laneLineHex: 0x34d399,
    railColorHex: 0x1d453b,
    accentPrimaryHex: 0x34d399,
    accentSecondaryHex: 0xa3e635,
    hazardHex: 0xf43f5e,
    keyLightHex: 0xecfdf5,
    hemiSkyHex: 0x6ee7b7,
    hemiGroundHex: 0x0b1917,
    uiAccentCss: '#34d399',
  },
  {
    id: 5,
    name: 'OBSIDIAN APEX',
    subtitle: 'Singularity Core Spire',
    skyTopHex: 0x09081a,
    skyHorizonHex: 0x221640,
    fogHex: 0x1c1236,
    fogDensity: 0.0088,
    deckColorHex: 0x141226,
    laneLineHex: 0xc084fc,
    railColorHex: 0x2e2252,
    accentPrimaryHex: 0xc084fc,
    accentSecondaryHex: 0xfacc15,
    hazardHex: 0xf43f5e,
    keyLightHex: 0xf3e8ff,
    hemiSkyHex: 0xa78bfa,
    hemiGroundHex: 0x0f0d1c,
    uiAccentCss: '#c084fc',
  },
];

const STAGE_PREFIXES = [
  'Ignition',
  'Slipstream',
  'Crosswind',
  'Velocity',
  'Overpass',
  'Cascade',
  'Parallax',
  'Kinetic',
  'Vanguard',
  'Warden',
  'Afterburn',
  'Apex',
  'Pulse',
  'Helix',
  'Stratos',
  'Mach',
  'Drift',
  'Catalyst',
  'Threshold',
  'Summit',
];

const STAGE_NOUNS = [
  'Corridor',
  'Approach',
  'Spire',
  'Viaduct',
  'Relay',
  'Gauntlet',
  'Transit',
  'Trench',
  'Causeway',
  'Citadel',
];

export function getSectorForStage(stageNumber: number): SectorTheme {
  const clamped = Math.max(1, Math.min(100, Math.floor(stageNumber)));
  const index = Math.floor((clamped - 1) / 20);
  return SECTORS[index];
}

export function getStageName(stageNumber: number): string {
  const clamped = Math.max(1, Math.min(100, Math.floor(stageNumber)));
  if (clamped % 10 === 0) {
    const sector = getSectorForStage(clamped);
    const tier = clamped % 20 === 0 ? 'Prime' : 'Outpost';
    return `${sector.name.split(' ')[0]} Warden ${tier}`;
  }
  const indexInSector = (clamped - 1) % 20;
  const prefix = STAGE_PREFIXES[indexInSector];
  const noun = STAGE_NOUNS[(clamped * 3 + indexInSector) % STAGE_NOUNS.length];
  return `${prefix} ${noun}`;
}

/**
 * Shifts lighting, sky horizon, fog, and accent hue step-by-step across stages
 * so every stage feels visually distinct as you progress.
 */
export function getStageLighting(stageNumber: number): StageLightingProfile {
  const clamped = Math.max(1, Math.min(100, Math.floor(stageNumber)));
  const sector = getSectorForStage(clamped);
  const idxInSector = (clamped - 1) % 20; // 0..19
  const hueStep = (idxInSector - 5) * 0.012;
  const lightWave = Math.sin((idxInSector / 19) * Math.PI) * 0.04;

  return {
    skyHorizonHex: shiftHexColor(sector.skyHorizonHex, hueStep * 0.7, 0.03, lightWave),
    fogHex: shiftHexColor(sector.fogHex, hueStep * 0.7, 0.02, lightWave * 0.8),
    keyLightHex: shiftHexColor(sector.keyLightHex, hueStep * 0.5, 0.04, 0),
    keyLightIntensity: 1.5 + (idxInSector % 5) * 0.08,
    keyLightPosX: Math.sin(clamped * 0.65) * 20,
    hemiSkyHex: shiftHexColor(sector.hemiSkyHex, hueStep, 0.04, 0.02),
    hemiGroundHex: shiftHexColor(sector.hemiGroundHex, hueStep * 0.5, 0, 0),
    accentPrimaryHex: shiftHexColor(sector.accentPrimaryHex, hueStep * 1.1, 0.04, 0),
  };
}

/**
 * Celebratory lighting shift applied immediately after clearing a stage.
 */
export function getVictoryLighting(stageNumber: number): StageLightingProfile {
  const nextStage = Math.min(100, stageNumber + 1);
  const nextSector = getSectorForStage(nextStage);
  return {
    skyHorizonHex: shiftHexColor(nextSector.skyHorizonHex, 0.08, 0.14, 0.09),
    fogHex: shiftHexColor(nextSector.fogHex, 0.08, 0.12, 0.07),
    keyLightHex: 0xfef08a, // Warm golden stage-clear spotlight
    keyLightIntensity: 2.1,
    keyLightPosX: -14,
    hemiSkyHex: 0x6ee7b7, // Luminous emerald-cyan sky wash
    hemiGroundHex: 0x0f172a,
    accentPrimaryHex: 0x34d399,
  };
}

