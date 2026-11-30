import * as THREE from 'three';
import type { ObstacleKind, PowerUpType, SectorTheme } from './types';

export interface CraftMeshRefs {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  thrusterLeft: THREE.Mesh;
  thrusterRight: THREE.Mesh;
  aegisBubble: THREE.Mesh;
  boostAura: THREE.Mesh;
  contactShadow: THREE.Mesh;
  hullMaterial: THREE.MeshStandardMaterial;
}

export interface PowerUpMeshRefs {
  root: THREE.Group;
  spinnerA: THREE.Object3D;
  spinnerB: THREE.Object3D;
  halo: THREE.Mesh;
}

// Module-level shared BufferGeometry cache to avoid duplicating GPU buffers per obstacle/pickup
const sharedGeometryCache = new Map<string, THREE.BufferGeometry>();

function getSharedGeometry(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = sharedGeometryCache.get(key);
  if (!geo) {
    geo = factory();
    sharedGeometryCache.set(key, geo);
  }
  return geo;
}

interface SectorMaterialBundle {
  darkArmor: THREE.MeshStandardMaterial;
  polishedSteel: THREE.MeshStandardMaterial;
  hazardEmissive: THREE.MeshStandardMaterial;
  accentEmissive: THREE.MeshStandardMaterial;
  jetLampMat: THREE.MeshBasicMaterial;
  laneWarningMat: THREE.MeshBasicMaterial;
  boostPadMat: THREE.MeshStandardMaterial;
  portalCurtainMat: THREE.MeshBasicMaterial;
}

const sectorMaterialCache = new Map<number, SectorMaterialBundle>();

function getSectorMaterialBundle(sector: SectorTheme): SectorMaterialBundle {
  let bundle = sectorMaterialCache.get(sector.id);
  if (!bundle) {
    bundle = {
      darkArmor: new THREE.MeshStandardMaterial({
        color: 0x162033,
        metalness: 0.62,
        roughness: 0.52,
      }),
      polishedSteel: new THREE.MeshStandardMaterial({
        color: 0xb4c2d4,
        metalness: 0.88,
        roughness: 0.18,
      }),
      hazardEmissive: new THREE.MeshStandardMaterial({
        color: sector.hazardHex,
        emissive: sector.hazardHex,
        emissiveIntensity: 1.45,
        metalness: 0.22,
        roughness: 0.24,
      }),
      accentEmissive: new THREE.MeshStandardMaterial({
        color: sector.accentPrimaryHex,
        emissive: sector.accentPrimaryHex,
        emissiveIntensity: 1.32,
        metalness: 0.22,
        roughness: 0.22,
      }),
      jetLampMat: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      laneWarningMat: new THREE.MeshBasicMaterial({
        color: sector.hazardHex,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
      boostPadMat: new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.55,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      portalCurtainMat: new THREE.MeshBasicMaterial({
        color: sector.accentPrimaryHex,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    };
    sectorMaterialCache.set(sector.id, bundle);
  }
  return bundle;
}

export function getSharedPrismAssets(sector: SectorTheme): {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
} {
  const bundle = getSectorMaterialBundle(sector);
  const geometry = getSharedGeometry('energy_prism', () => new THREE.OctahedronGeometry(0.32, 0));
  return { geometry, material: bundle.accentEmissive };
}

interface PowerUpMaterialBundle {
  coreMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  cageMat: THREE.MeshBasicMaterial;
}

const powerUpMaterialCache = new Map<PowerUpType, PowerUpMaterialBundle>();

function getPowerUpMaterialBundle(type: PowerUpType): PowerUpMaterialBundle {
  let bundle = powerUpMaterialCache.get(type);
  if (!bundle) {
    let primaryColor = 0x38bdf8;
    if (type === 'boost') primaryColor = 0xf59e0b;
    if (type === 'multiplier') primaryColor = 0xe879f9;
    if (type === 'slow') primaryColor = 0x818cf8;

    bundle = {
      coreMat: new THREE.MeshStandardMaterial({
        color: primaryColor,
        emissive: primaryColor,
        emissiveIntensity: 1.25,
        metalness: 0.35,
        roughness: 0.18,
      }),
      ringMat: new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: primaryColor,
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.15,
      }),
      haloMat: new THREE.MeshBasicMaterial({
        color: primaryColor,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      cageMat: new THREE.MeshBasicMaterial({
        color: 0xa5b4fc,
        wireframe: true,
        transparent: true,
        opacity: 0.78,
      }),
    };
    powerUpMaterialCache.set(type, bundle);
  }
  return bundle;
}

let sharedShadowMaterial: THREE.MeshBasicMaterial | null = null;
function getSharedShadowMaterial(shadowTexture: THREE.Texture): THREE.MeshBasicMaterial {
  if (!sharedShadowMaterial || sharedShadowMaterial.map !== shadowTexture) {
    sharedShadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
  }
  return sharedShadowMaterial;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkylineWindowTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cctx = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d')!;

  cctx.fillStyle = '#222f46';
  cctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Subtle vertical structural ribs
  cctx.fillStyle = '#182235';
  for (let x = 0; x < w; x += 64) {
    cctx.fillRect(x, 0, 8, h);
  }

  // Deterministic illuminated architectural windows
  const cols = 8;
  const rows = 28;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 1; r < rows - 1; r++) {
    const bandSkip = r % 7 === 0;
    for (let c = 0; c < cols; c++) {
      const hash = ((r * 37 + c * 17) ^ (r * 13)) % 19;
      if (bandSkip) {
        // Horizontal mechanical band
        cctx.fillStyle = '#141c2b';
        cctx.fillRect(c * cellW + 2, r * cellH + 2, cellW - 4, cellH - 4);
        continue;
      }
      if (hash < 9) {
        const isWarm = hash === 2 || hash === 6;
        const winColor = isWarm ? '#fde68a' : hash % 2 === 0 ? '#7dd3fc' : '#bae6fd';
        cctx.fillStyle = winColor;
        cctx.fillRect(c * cellW + 6, r * cellH + 5, cellW - 12, cellH - 9);
        ectx.fillStyle = isWarm ? '#f59e0b' : '#38bdf8';
        ectx.fillRect(c * cellW + 6, r * cellH + 5, cellW - 12, cellH - 9);
      } else {
        cctx.fillStyle = '#0f172a';
        cctx.fillRect(c * cellW + 6, r * cellH + 5, cellW - 12, cellH - 9);
      }
    }
  }

  // Crown rooftop light band
  cctx.fillStyle = '#e0f2fe';
  cctx.fillRect(0, 4, w, 10);
  ectx.fillStyle = '#38bdf8';
  ectx.fillRect(0, 4, w, 10);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

export function createDeckTextures(
  sector: SectorTheme,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const deckColor = new THREE.Color(sector.deckColorHex);
  const lineColor = new THREE.Color(sector.laneLineHex);
  const accentColor = new THREE.Color(sector.accentSecondaryHex);

  const dr = Math.round(deckColor.r * 255);
  const dg = Math.round(deckColor.g * 255);
  const db = Math.round(deckColor.b * 255);

  // Sleek tonal highway gradient (darker brushed shoulders, crisp reflective center deck)
  const deckGrad = ctx.createLinearGradient(0, 0, size, 0);
  deckGrad.addColorStop(0, `rgb(${Math.max(4, dr - 10)}, ${Math.max(6, dg - 10)}, ${Math.max(12, db - 10)})`);
  deckGrad.addColorStop(0.14, `rgb(${dr}, ${dg}, ${db})`);
  deckGrad.addColorStop(0.5, `rgb(${Math.min(255, dr + 14)}, ${Math.min(255, dg + 16)}, ${Math.min(255, db + 22)})`);
  deckGrad.addColorStop(0.86, `rgb(${dr}, ${dg}, ${db})`);
  deckGrad.addColorStop(1, `rgb(${Math.max(4, dr - 10)}, ${Math.max(6, dg - 10)}, ${Math.max(12, db - 10)})`);
  ctx.fillStyle = deckGrad;
  ctx.fillRect(0, 0, size, size);

  // Longitudinal brushed alloy lane channels
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let lane = 0; lane < 5; lane++) {
    const uCenter = ((-4 + lane * 2 + 5.4) / 10.8) * size;
    ctx.fillRect(uCenter - 46, 0, 92, size);
  }

  // Crisp architectural expansion joints & highlight seam
  for (let y = 0; y < size; y += 128) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, y, size, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(0, y + 4, size, 2);
  }

  // 5-lane divider markings across 10.8m width -> lane boundaries at x = -3,-1,1,3
  const boundaries = [-3.0, -1.0, 1.0, 3.0];
  ctx.strokeStyle = `rgba(${Math.round(lineColor.r * 255)}, ${Math.round(lineColor.g * 255)}, ${Math.round(lineColor.b * 255)}, 0.72)`;
  ctx.lineWidth = 7;
  ctx.setLineDash([60, 36]);
  for (const bx of boundaries) {
    const u = ((bx + 5.4) / 10.8) * size;
    ctx.beginPath();
    ctx.moveTo(u, 0);
    ctx.lineTo(u, size);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // High-contrast double neon curb edge stripes
  ctx.fillStyle = `#${lineColor.getHexString()}`;
  ctx.fillRect(10, 0, 18, size);
  ctx.fillRect(size - 28, 0, 18, size);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillRect(16, 0, 5, size);
  ctx.fillRect(size - 21, 0, 5, size);

  // Center lane speed chevrons
  ctx.fillStyle = `rgba(${Math.round(accentColor.r * 255)}, ${Math.round(accentColor.g * 255)}, ${Math.round(accentColor.b * 255)}, 0.42)`;
  for (let y = 32; y < size; y += 256) {
    ctx.beginPath();
    ctx.moveTo(size * 0.5, y);
    ctx.lineTo(size * 0.5 - 26, y + 36);
    ctx.lineTo(size * 0.5 - 12, y + 36);
    ctx.lineTo(size * 0.5, y + 18);
    ctx.lineTo(size * 0.5 + 12, y + 36);
    ctx.lineTo(size * 0.5 + 26, y + 36);
    ctx.closePath();
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 14);
  map.anisotropy = maxAnisotropy;

  // Linear grayscale bump map for desktop deck panel micro-relief
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = '#505050';
  bctx.lineWidth = 5;
  for (let y = 0; y < 512; y += 64) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(512, y);
    bctx.stroke();
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 14);

  return { map, bumpMap };
}

/**
 * Builds the 8-part composite player Hyper-Craft (primary fuselage, nose splitter,
 * optical canopy, twin outboard wing pylons, twin thruster bells + exhaust cones,
 * dorsal fin, and power-up aura shells).
 */
export function buildPlayerCraft(
  shadowTexture: THREE.Texture,
  disableRealShadow: boolean,
): CraftMeshRefs {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.42; // Hover clearance above deck
  root.add(bodyGroup);

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.76,
    roughness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.35,
    roughness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.45,
    metalness: 0.4,
    roughness: 0.22,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.12,
    roughness: 0.06,
    clearcoat: 1.0,
    envMapIntensity: 1.5,
    transparent: true,
    opacity: 0.72,
    ior: 1.5,
  });
  const exhaustMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
  });

  // 1. Primary swept fuselage via ExtrudeGeometry (beveled)
  const hullGeo = getSharedGeometry('craft_hull', () => {
    const hullShape = new THREE.Shape();
    hullShape.moveTo(0, 1.15);
    hullShape.lineTo(0.46, 0.1);
    hullShape.lineTo(0.36, -0.95);
    hullShape.lineTo(-0.36, -0.95);
    hullShape.lineTo(-0.46, 0.1);
    hullShape.closePath();

    const g = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    g.rotateX(Math.PI / 2);
    g.center();
    return g;
  });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = !disableRealShadow;
  bodyGroup.add(hullMesh);

  // 2. Carbon nose intake splitter
  const noseGeo = getSharedGeometry('craft_nose', () => {
    const g = new THREE.ConeGeometry(0.24, 0.68, 4);
    g.rotateX(-Math.PI / 2);
    g.rotateZ(Math.PI / 4);
    return g;
  });
  const noseMesh = new THREE.Mesh(noseGeo, trimMat);
  noseMesh.position.set(0, -0.02, -1.12);
  bodyGroup.add(noseMesh);

  // 3. Tinted glass canopy
  const canopyGeo = getSharedGeometry('craft_canopy', () => {
    const g = new THREE.SphereGeometry(0.32, 16, 12);
    g.scale(0.85, 0.55, 1.75);
    return g;
  });
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.18, -0.15);
  bodyGroup.add(canopyMesh);

  // 4 & 5. Left and Right outboard swept wings + wingtip trim
  const wingGeo = getSharedGeometry('craft_wing', () => {
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.35);
    wingShape.lineTo(0.68, -0.25);
    wingShape.lineTo(0.62, -0.62);
    wingShape.lineTo(0, -0.45);
    wingShape.closePath();
    const g = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    g.rotateX(Math.PI / 2);
    return g;
  });

  const rightWing = new THREE.Mesh(wingGeo, trimMat);
  rightWing.position.set(0.32, 0.02, 0.12);
  rightWing.castShadow = !disableRealShadow;
  bodyGroup.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.32;
  bodyGroup.add(leftWing);

  const tipGeo = getSharedGeometry('craft_tip', () => new THREE.BoxGeometry(0.08, 0.18, 0.45));
  const rightTip = new THREE.Mesh(tipGeo, accentMat);
  rightTip.position.set(0.96, 0.06, 0.46);
  bodyGroup.add(rightTip);
  const leftTip = rightTip.clone();
  leftTip.position.x = -0.96;
  bodyGroup.add(leftTip);

  // 6. Dorsal stabilizer fin
  const finGeo = getSharedGeometry('craft_fin', () => new THREE.BoxGeometry(0.06, 0.3, 0.65));
  const finMesh = new THREE.Mesh(finGeo, hullMat);
  finMesh.position.set(0, 0.25, 0.45);
  bodyGroup.add(finMesh);

  // 7 & 8. Twin thruster bells + glowing exhaust plumes
  const bellGeo = getSharedGeometry('craft_bell', () => {
    const g = new THREE.CylinderGeometry(0.13, 0.17, 0.26, 12);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const plumeGeo = getSharedGeometry('craft_plume', () => {
    const g = new THREE.ConeGeometry(0.13, 0.72, 10);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, 0.36);
    return g;
  });

  const bellL = new THREE.Mesh(bellGeo, trimMat);
  bellL.position.set(-0.22, -0.02, 0.92);
  bodyGroup.add(bellL);
  const bellR = bellL.clone();
  bellR.position.x = 0.22;
  bodyGroup.add(bellR);

  const thrusterLeft = new THREE.Mesh(plumeGeo, exhaustMat);
  thrusterLeft.position.set(-0.22, -0.02, 1.0);
  bodyGroup.add(thrusterLeft);

  const thrusterRight = new THREE.Mesh(plumeGeo, exhaustMat);
  thrusterRight.position.set(0.22, -0.02, 1.0);
  bodyGroup.add(thrusterRight);

  // Shield Aegis protective outer shell (shown when Shield power-up active)
  const aegisGeo = getSharedGeometry('craft_aegis', () => new THREE.IcosahedronGeometry(1.18, 1));
  const aegisMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.48,
  });
  const aegisBubble = new THREE.Mesh(aegisGeo, aegisMat);
  aegisBubble.visible = false;
  bodyGroup.add(aegisBubble);

  // Overdrive Boost aura ring
  const boostGeo = getSharedGeometry('craft_boost', () => new THREE.TorusGeometry(0.95, 0.045, 8, 24));
  const boostMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.72,
  });
  const boostAura = new THREE.Mesh(boostGeo, boostMat);
  boostAura.position.z = 0.2;
  boostAura.visible = false;
  bodyGroup.add(boostAura);

  // Contact shadow disc grounded on y = 0.02
  const shadowGeo = getSharedGeometry('craft_shadow', () => {
    const g = new THREE.CircleGeometry(1.15, 20);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    thrusterLeft,
    thrusterRight,
    aegisBubble,
    boostAura,
    contactShadow,
    hullMaterial: hullMat,
  };
}

/**
 * Builds one of the composite Power-Up / Slow pickups using cached geometries & materials.
 */
export function buildPowerUpMesh(
  type: PowerUpType,
  shadowTexture: THREE.Texture,
): PowerUpMeshRefs {
  const root = new THREE.Group();
  const { coreMat, ringMat, haloMat, cageMat } = getPowerUpMaterialBundle(type);
  const shadowMat = getSharedShadowMaterial(shadowTexture);

  const spinnerA = new THREE.Group();
  const spinnerB = new THREE.Group();
  root.add(spinnerA, spinnerB);

  if (type === 'shield') {
    const hexCore = new THREE.Mesh(
      getSharedGeometry('pu_hex', () => new THREE.CylinderGeometry(0.42, 0.42, 0.18, 6)),
      coreMat,
    );
    hexCore.rotation.x = Math.PI / 2;
    spinnerA.add(hexCore);

    const frame = new THREE.Mesh(
      getSharedGeometry('pu_hex_frame', () => new THREE.TorusGeometry(0.62, 0.055, 8, 6)),
      ringMat,
    );
    spinnerA.add(frame);

    const outerOrbit = new THREE.Mesh(
      getSharedGeometry('pu_orbit_shield', () => new THREE.TorusGeometry(0.78, 0.035, 8, 22)),
      ringMat,
    );
    outerOrbit.rotation.x = Math.PI / 3;
    spinnerB.add(outerOrbit);
  } else if (type === 'boost') {
    const chevGeo = getSharedGeometry('pu_boost_chev', () => {
      const chevronShape = new THREE.Shape();
      chevronShape.moveTo(0, 0.55);
      chevronShape.lineTo(0.45, -0.15);
      chevronShape.lineTo(0.22, -0.15);
      chevronShape.lineTo(0, 0.22);
      chevronShape.lineTo(-0.22, -0.15);
      chevronShape.lineTo(-0.45, -0.15);
      chevronShape.closePath();

      const g = new THREE.ExtrudeGeometry(chevronShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
      });
      g.center();
      return g;
    });
    const chev = new THREE.Mesh(chevGeo, coreMat);
    spinnerA.add(chev);

    const gyro = new THREE.Mesh(
      getSharedGeometry('pu_boost_gyro', () => new THREE.TorusGeometry(0.7, 0.045, 8, 22)),
      ringMat,
    );
    gyro.rotation.y = Math.PI / 4;
    spinnerB.add(gyro);

    const satGeo = getSharedGeometry('pu_boost_sat', () => new THREE.SphereGeometry(0.11, 10, 8));
    const sat1 = new THREE.Mesh(satGeo, coreMat);
    sat1.position.set(0.7, 0, 0);
    const sat2 = sat1.clone();
    sat2.position.set(-0.7, 0, 0);
    spinnerB.add(sat1, sat2);
  } else if (type === 'slow') {
    const slowGeo = getSharedGeometry('pu_slow_chev', () => {
      const downChev = new THREE.Shape();
      downChev.moveTo(0, -0.55);
      downChev.lineTo(0.45, 0.18);
      downChev.lineTo(0.2, 0.18);
      downChev.lineTo(0, -0.18);
      downChev.lineTo(-0.2, 0.18);
      downChev.lineTo(-0.45, 0.18);
      downChev.closePath();

      const g = new THREE.ExtrudeGeometry(downChev, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
      });
      g.center();
      return g;
    });
    const chevMesh = new THREE.Mesh(slowGeo, coreMat);
    spinnerA.add(chevMesh);

    const cage = new THREE.Mesh(
      getSharedGeometry('pu_slow_cage', () => new THREE.OctahedronGeometry(0.68, 0)),
      cageMat,
    );
    spinnerB.add(cage);

    const frostRing = new THREE.Mesh(
      getSharedGeometry('pu_slow_ring', () => new THREE.TorusGeometry(0.76, 0.035, 8, 22)),
      ringMat,
    );
    frostRing.rotation.x = Math.PI / 2.3;
    spinnerB.add(frostRing);
  } else {
    const prism = new THREE.Mesh(
      getSharedGeometry('pu_mult_prism', () => new THREE.OctahedronGeometry(0.46, 0)),
      coreMat,
    );
    prism.scale.set(0.85, 1.3, 0.85);
    spinnerA.add(prism);

    const ringGeo = getSharedGeometry('pu_mult_ring', () => new THREE.TorusGeometry(0.72, 0.04, 8, 22));
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.rotation.x = Math.PI / 3;
    ring1.rotation.y = Math.PI / 5;
    spinnerB.add(ring1);

    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.x = -Math.PI / 3;
    ring2.rotation.y = -Math.PI / 5;
    spinnerB.add(ring2);
  }

  // Contact halo on ground
  const haloGeo = getSharedGeometry('pu_halo', () => {
    const g = new THREE.RingGeometry(0.48, 0.68, 20);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = -0.82;
  root.add(halo);

  const shadowGeo = getSharedGeometry('pu_shadow', () => {
    const g = new THREE.CircleGeometry(0.65, 16);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = -0.83;
  root.add(shadow);

  return { root, spinnerA, spinnerB, halo };
}

/**
 * Builds composite 3D obstacle & prop groups anchored at bottom-center (y = 0)
 * using shared geometries and per-sector shared materials for minimal GPU draw/shader overhead.
 */
export function buildObstacleMesh(
  kind: ObstacleKind,
  sector: SectorTheme,
  disableRealShadow: boolean,
  shadowTexture?: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();
  const mats = getSectorMaterialBundle(sector);
  const { darkArmor, polishedSteel, hazardEmissive, accentEmissive } = mats;

  const addGroundShadow = (radiusX: number, radiusZ: number) => {
    if (!shadowTexture) return;
    const disc = new THREE.Mesh(
      getSharedGeometry('obs_shadow_disc', () => {
        const g = new THREE.CircleGeometry(1, 14);
        g.rotateX(-Math.PI / 2);
        return g;
      }),
      getSharedShadowMaterial(shadowTexture),
    );
    disc.position.y = 0.015;
    disc.scale.set(radiusX, 1, radiusZ);
    group.add(disc);
  };

  if (kind === 'pillar') {
    const plinth = new THREE.Mesh(
      getSharedGeometry('obs_pillar_plinth', () => new THREE.BoxGeometry(1.65, 0.45, 1.65)),
      darkArmor,
    );
    plinth.position.y = 0.225;
    plinth.castShadow = !disableRealShadow;
    group.add(plinth);

    const shaft = new THREE.Mesh(
      getSharedGeometry('obs_pillar_shaft', () => new THREE.BoxGeometry(1.3, 3.6, 1.3)),
      polishedSteel,
    );
    shaft.position.y = 2.25;
    shaft.castShadow = !disableRealShadow;
    group.add(shaft);

    const strip = new THREE.Mesh(
      getSharedGeometry('obs_pillar_strip', () => new THREE.BoxGeometry(1.36, 0.22, 1.36)),
      hazardEmissive,
    );
    strip.position.y = 1.6;
    group.add(strip);

    const crown = new THREE.Mesh(
      getSharedGeometry('obs_pillar_crown', () => new THREE.BoxGeometry(1.5, 0.35, 1.5)),
      darkArmor,
    );
    crown.position.y = 4.22;
    group.add(crown);
    addGroundShadow(1.35, 1.35);
  } else if (kind === 'barrier') {
    const stanchionGeo = getSharedGeometry('obs_barrier_post', () => new THREE.BoxGeometry(0.24, 1.1, 0.55));
    const leftPost = new THREE.Mesh(stanchionGeo, darkArmor);
    leftPost.position.set(-0.78, 0.55, 0);
    const rightPost = leftPost.clone();
    rightPost.position.x = 0.78;
    group.add(leftPost, rightPost);

    const beamTop = new THREE.Mesh(
      getSharedGeometry('obs_barrier_top', () => new THREE.BoxGeometry(1.45, 0.22, 0.22)),
      hazardEmissive,
    );
    beamTop.position.y = 0.92;
    const beamMid = new THREE.Mesh(
      getSharedGeometry('obs_barrier_mid', () => new THREE.BoxGeometry(1.45, 0.14, 0.16)),
      hazardEmissive,
    );
    beamMid.position.y = 0.5;
    group.add(beamTop, beamMid);
    addGroundShadow(1.2, 0.55);
  } else if (kind === 'sweeper') {
    const base = new THREE.Mesh(
      getSharedGeometry('obs_sweeper_base', () => new THREE.BoxGeometry(2.1, 0.28, 0.78)),
      darkArmor,
    );
    base.position.y = 0.14;
    group.add(base);

    const postGeo = getSharedGeometry('obs_sweeper_post', () => new THREE.BoxGeometry(0.28, 1.25, 0.58));
    const postL = new THREE.Mesh(postGeo, polishedSteel);
    postL.position.set(-0.86, 0.88, 0);
    const postR = postL.clone();
    postR.position.x = 0.86;
    group.add(postL, postR);

    const coreBar = new THREE.Mesh(
      getSharedGeometry('obs_sweeper_bar', () => new THREE.BoxGeometry(1.6, 0.44, 0.32)),
      hazardEmissive,
    );
    coreBar.position.y = 0.96;
    group.add(coreBar);
    addGroundShadow(1.35, 0.75);
  } else if (kind === 'laser_high' || kind === 'laser_low') {
    const legGeo = getSharedGeometry('obs_laser_leg', () => new THREE.BoxGeometry(0.2, 3.3, 0.5));
    const legL = new THREE.Mesh(legGeo, darkArmor);
    legL.position.set(-0.92, 1.65, 0);
    const legR = legL.clone();
    legR.position.x = 0.92;
    group.add(legL, legR);

    const header = new THREE.Mesh(
      getSharedGeometry('obs_laser_header', () => new THREE.BoxGeometry(2.05, 0.28, 0.54)),
      polishedSteel,
    );
    header.position.y = 3.35;
    group.add(header);

    const beamY = kind === 'laser_high' ? 2.15 : 0.55;
    const beam = new THREE.Mesh(
      getSharedGeometry('obs_laser_beam', () => new THREE.CylinderGeometry(0.11, 0.11, 1.72, 10)),
      hazardEmissive,
    );
    beam.rotation.z = Math.PI / 2;
    beam.position.y = beamY;
    group.add(beam);
    addGroundShadow(1.25, 0.55);
  } else if (kind === 'drone') {
    const body = new THREE.Mesh(
      getSharedGeometry('obs_drone_body', () => new THREE.OctahedronGeometry(0.55, 0)),
      darkArmor,
    );
    body.position.y = 0.95;
    body.scale.set(1.25, 0.85, 1.1);
    group.add(body);

    const eye = new THREE.Mesh(
      getSharedGeometry('obs_drone_eye', () => new THREE.SphereGeometry(0.24, 10, 8)),
      hazardEmissive,
    );
    eye.position.set(0, 0.95, 0.36);
    group.add(eye);

    const podGeo = getSharedGeometry('obs_drone_pod', () => new THREE.BoxGeometry(0.22, 0.36, 0.72));
    const podL = new THREE.Mesh(podGeo, polishedSteel);
    podL.position.set(-0.62, 0.98, 0);
    const podR = podL.clone();
    podR.position.x = 0.62;
    group.add(podL, podR);

    const halo = new THREE.Mesh(
      getSharedGeometry('obs_drone_halo', () => new THREE.TorusGeometry(0.74, 0.03, 6, 18)),
      hazardEmissive,
    );
    halo.position.y = 0.95;
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
    addGroundShadow(0.95, 0.95);
  } else if (kind === 'jet') {
    const jetBodyGroup = new THREE.Group();
    jetBodyGroup.position.y = 0.72;
    group.add(jetBodyGroup);

    const wingGeo = getSharedGeometry('obs_jet_wing', () => {
      const deltaShape = new THREE.Shape();
      deltaShape.moveTo(0, 1.25);
      deltaShape.lineTo(0.95, -0.75);
      deltaShape.lineTo(0.32, -0.95);
      deltaShape.lineTo(-0.32, -0.95);
      deltaShape.lineTo(-0.95, -0.75);
      deltaShape.closePath();

      const g = new THREE.ExtrudeGeometry(deltaShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 1,
      });
      g.rotateX(Math.PI / 2);
      g.center();
      return g;
    });
    const wingMesh = new THREE.Mesh(wingGeo, darkArmor);
    wingMesh.castShadow = !disableRealShadow;
    jetBodyGroup.add(wingMesh);

    const noseGeo = getSharedGeometry('obs_jet_nose', () => {
      const g = new THREE.ConeGeometry(0.24, 0.85, 6);
      g.rotateX(Math.PI / 2);
      return g;
    });
    const noseMesh = new THREE.Mesh(noseGeo, polishedSteel);
    noseMesh.position.set(0, 0.02, 1.32);
    jetBodyGroup.add(noseMesh);

    const canopyGeo = getSharedGeometry('obs_jet_canopy', () => {
      const g = new THREE.SphereGeometry(0.26, 12, 10);
      g.scale(0.85, 0.6, 1.7);
      return g;
    });
    const canopyMesh = new THREE.Mesh(canopyGeo, hazardEmissive);
    canopyMesh.position.set(0, 0.18, 0.35);
    jetBodyGroup.add(canopyMesh);

    const fin = new THREE.Mesh(
      getSharedGeometry('obs_jet_fin', () => new THREE.BoxGeometry(0.06, 0.42, 0.7)),
      polishedSteel,
    );
    fin.position.set(0, 0.28, -0.55);
    jetBodyGroup.add(fin);

    const lampGeo = getSharedGeometry('obs_jet_lamp', () => new THREE.SphereGeometry(0.12, 8, 8));
    const lampL = new THREE.Mesh(lampGeo, mats.jetLampMat);
    lampL.position.set(-0.36, 0.0, 0.82);
    const lampR = lampL.clone();
    lampR.position.x = 0.36;
    jetBodyGroup.add(lampL, lampR);

    const tipGeo = getSharedGeometry('obs_jet_tip', () => new THREE.BoxGeometry(0.1, 0.12, 0.5));
    const tipL = new THREE.Mesh(tipGeo, hazardEmissive);
    tipL.position.set(-0.92, 0.02, -0.45);
    const tipR = tipL.clone();
    tipR.position.x = 0.92;
    jetBodyGroup.add(tipL, tipR);

    const laneWarning = new THREE.Mesh(
      getSharedGeometry('obs_jet_warning', () => {
        const g = new THREE.PlaneGeometry(1.15, 16);
        g.rotateX(-Math.PI / 2);
        return g;
      }),
      mats.laneWarningMat,
    );
    laneWarning.position.set(0, 0.03, 9.0);
    group.add(laneWarning);
    addGroundShadow(1.15, 1.35);
  } else if (kind === 'ramp') {
    const rampGeo = getSharedGeometry('obs_ramp_body', () => {
      const rampShape = new THREE.Shape();
      rampShape.moveTo(0, 0);
      rampShape.lineTo(3.1, 0);
      rampShape.lineTo(3.1, 0.95);
      rampShape.closePath();
      const g = new THREE.ExtrudeGeometry(rampShape, {
        depth: 1.8,
        bevelEnabled: false,
      });
      g.rotateY(Math.PI / 2);
      g.translate(-0.9, 0.02, 1.55);
      return g;
    });
    const rampMesh = new THREE.Mesh(rampGeo, darkArmor);
    group.add(rampMesh);

    const guide = new THREE.Mesh(
      getSharedGeometry('obs_ramp_guide', () => new THREE.BoxGeometry(1.5, 0.06, 3.2)),
      accentEmissive,
    );
    guide.position.set(0, 0.5, 0);
    guide.rotation.x = Math.atan2(0.95, 3.1);
    group.add(guide);
  } else if (kind === 'boost_pad') {
    const base = new THREE.Mesh(
      getSharedGeometry('obs_pad_base', () => new THREE.BoxGeometry(1.6, 0.04, 3.2)),
      darkArmor,
    );
    base.position.y = 0.02;
    group.add(base);

    const stripGeo = getSharedGeometry('obs_pad_strip', () => new THREE.BoxGeometry(1.25, 0.05, 0.35));
    for (let i = -1; i <= 1; i++) {
      const strip = new THREE.Mesh(stripGeo, mats.boostPadMat);
      strip.position.set(0, 0.04, i * 0.9);
      group.add(strip);
    }
  }

  return group;
}

export function buildSectorWardenBoss(sector: SectorTheme): {
  root: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const root = new THREE.Group();
  const mats = getSectorMaterialBundle(sector);
  const hullMat = mats.darkArmor;
  const trimMat = mats.polishedSteel;
  const coreMat = mats.hazardEmissive;

  const mainHull = new THREE.Mesh(
    getSharedGeometry('boss_hull', () => new THREE.BoxGeometry(3.4, 1.4, 2.2)),
    hullMat,
  );
  root.add(mainHull);

  const wingGeo = getSharedGeometry('boss_wing', () => new THREE.BoxGeometry(2.0, 0.45, 1.8));
  const wingL = new THREE.Mesh(wingGeo, trimMat);
  wingL.position.set(-2.5, 0.15, 0.2);
  wingL.rotation.z = 0.18;
  const wingR = wingL.clone();
  wingR.position.x = 2.5;
  wingR.rotation.z = -0.18;
  root.add(wingL, wingR);

  const cannonGeo = getSharedGeometry('boss_cannon', () => new THREE.CylinderGeometry(0.22, 0.28, 1.6, 10));
  const cannonL = new THREE.Mesh(cannonGeo, trimMat);
  cannonL.rotation.x = Math.PI / 2;
  cannonL.position.set(-1.8, -0.35, 1.0);
  const cannonR = cannonL.clone();
  cannonR.position.x = 1.8;
  root.add(cannonL, cannonR);

  const core = new THREE.Mesh(
    getSharedGeometry('boss_core', () => new THREE.OctahedronGeometry(0.82, 0)),
    coreMat,
  );
  core.position.set(0, 0, 1.05);
  root.add(core);

  const ring = new THREE.Mesh(
    getSharedGeometry('boss_ring', () => new THREE.TorusGeometry(1.55, 0.08, 8, 24)),
    coreMat,
  );
  ring.position.z = 0.5;
  root.add(ring);

  return { root, core, ring };
}

export function buildFinishPortal(sector: SectorTheme): THREE.Group {
  const group = new THREE.Group();
  const mats = getSectorMaterialBundle(sector);
  const pillarMat = mats.polishedSteel;
  const glowMat = mats.accentEmissive;

  const postGeo = getSharedGeometry('portal_post', () => new THREE.BoxGeometry(0.75, 6.2, 0.9));
  const left = new THREE.Mesh(postGeo, pillarMat);
  left.position.set(-5.25, 3.1, 0);
  const right = left.clone();
  right.position.x = 5.25;
  group.add(left, right);

  const arch = new THREE.Mesh(
    getSharedGeometry('portal_arch', () => new THREE.BoxGeometry(11.4, 0.9, 1.1)),
    pillarMat,
  );
  arch.position.set(0, 6.3, 0);
  group.add(arch);

  const strip = new THREE.Mesh(
    getSharedGeometry('portal_strip', () => new THREE.BoxGeometry(10.0, 0.3, 0.35)),
    glowMat,
  );
  strip.position.set(0, 5.75, 0);
  group.add(strip);

  const curtain = new THREE.Mesh(
    getSharedGeometry('portal_curtain', () => new THREE.PlaneGeometry(9.8, 5.6)),
    mats.portalCurtainMat,
  );
  curtain.position.set(0, 2.8, 0);
  group.add(curtain);

  return group;
}
