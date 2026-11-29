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

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDeckTextures(
  sector: SectorTheme,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const deckColor = new THREE.Color(sector.deckColorHex);
  const lineColor = new THREE.Color(sector.laneLineHex);
  const accentColor = new THREE.Color(sector.accentSecondaryHex);

  ctx.fillStyle = `#${deckColor.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural panel grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 2;
  for (let y = 0; y < size; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  // 5-lane divider markings across 10.8m width -> lane boundaries at x = -3,-1,1,3
  // U spans -5.4 .. +5.4 => normalized u positions:
  const boundaries = [-3.0, -1.0, 1.0, 3.0];
  ctx.strokeStyle = `rgba(${Math.round(lineColor.r * 255)}, ${Math.round(lineColor.g * 255)}, ${Math.round(lineColor.b * 255)}, 0.48)`;
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 20]);
  for (const bx of boundaries) {
    const u = ((bx + 5.4) / 10.8) * size;
    ctx.beginPath();
    ctx.moveTo(u, 0);
    ctx.lineTo(u, size);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Edge safety trim stripes
  ctx.fillStyle = `#${lineColor.getHexString()}`;
  ctx.fillRect(6, 0, 8, size);
  ctx.fillRect(size - 14, 0, 8, size);

  // Center directional micro-ticks
  ctx.fillStyle = `rgba(${Math.round(accentColor.r * 255)}, ${Math.round(accentColor.g * 255)}, ${Math.round(accentColor.b * 255)}, 0.25)`;
  for (let y = 16; y < size; y += 128) {
    ctx.beginPath();
    ctx.moveTo(size * 0.5, y);
    ctx.lineTo(size * 0.5 - 12, y + 18);
    ctx.lineTo(size * 0.5 + 12, y + 18);
    ctx.closePath();
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 14);
  map.anisotropy = maxAnisotropy;

  // Linear grayscale bump map for deck panel micro-relief
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  bctx.strokeStyle = '#555555';
  bctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(256, y);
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
  isSoftwareGl: boolean,
): CraftMeshRefs {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.42; // Hover clearance above deck
  root.add(bodyGroup);

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.72,
    roughness: 0.26,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.3,
    roughness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    metalness: 0.4,
    roughness: 0.25,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.65,
    transparent: true,
    opacity: isSoftwareGl ? 0.65 : 0.92,
    ior: 1.5,
  });
  const exhaustMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });

  // 1. Primary swept fuselage via ExtrudeGeometry (beveled)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 1.15);
  hullShape.lineTo(0.46, 0.1);
  hullShape.lineTo(0.36, -0.95);
  hullShape.lineTo(-0.36, -0.95);
  hullShape.lineTo(-0.46, 0.1);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.center();
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = !isSoftwareGl;
  bodyGroup.add(hullMesh);

  // 2. Carbon nose intake splitter
  const noseGeo = new THREE.ConeGeometry(0.24, 0.68, 4);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.rotateZ(Math.PI / 4);
  const noseMesh = new THREE.Mesh(noseGeo, trimMat);
  noseMesh.position.set(0, -0.02, -1.12);
  bodyGroup.add(noseMesh);

  // 3. Tinted glass canopy
  const canopyGeo = new THREE.SphereGeometry(0.32, 18, 12);
  canopyGeo.scale(0.85, 0.55, 1.75);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.18, -0.15);
  bodyGroup.add(canopyMesh);

  // 4 & 5. Left and Right outboard swept wings + wingtip trim
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.35);
  wingShape.lineTo(0.68, -0.25);
  wingShape.lineTo(0.62, -0.62);
  wingShape.lineTo(0, -0.45);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, trimMat);
  rightWing.position.set(0.32, 0.02, 0.12);
  rightWing.castShadow = !isSoftwareGl;
  bodyGroup.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  leftWing.position.x = -0.32;
  bodyGroup.add(leftWing);

  const tipGeo = new THREE.BoxGeometry(0.08, 0.18, 0.45);
  const rightTip = new THREE.Mesh(tipGeo, accentMat);
  rightTip.position.set(0.96, 0.06, 0.46);
  bodyGroup.add(rightTip);
  const leftTip = rightTip.clone();
  leftTip.position.x = -0.96;
  bodyGroup.add(leftTip);

  // 6. Dorsal stabilizer fin
  const finGeo = new THREE.BoxGeometry(0.06, 0.3, 0.65);
  const finMesh = new THREE.Mesh(finGeo, hullMat);
  finMesh.position.set(0, 0.25, 0.45);
  bodyGroup.add(finMesh);

  // 7 & 8. Twin thruster bells + glowing exhaust plumes
  const bellGeo = new THREE.CylinderGeometry(0.13, 0.17, 0.26, 12);
  bellGeo.rotateX(Math.PI / 2);
  const plumeGeo = new THREE.ConeGeometry(0.13, 0.72, 10);
  plumeGeo.rotateX(Math.PI / 2);
  plumeGeo.translate(0, 0, 0.36);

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
  const aegisGeo = new THREE.IcosahedronGeometry(1.18, 1);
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
  const boostGeo = new THREE.TorusGeometry(0.95, 0.045, 8, 24);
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
  const shadowGeo = new THREE.CircleGeometry(1.15, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    opacity: 0.52,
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
 * Builds one of the 3 distinct composite Power-Up pickups.
 */
export function buildPowerUpMesh(
  type: PowerUpType,
  shadowTexture: THREE.Texture,
): PowerUpMeshRefs {
  const root = new THREE.Group();

  let primaryColor = 0x38bdf8;
  if (type === 'boost') primaryColor = 0xf59e0b;
  if (type === 'multiplier') primaryColor = 0xe879f9;
  if (type === 'slow') primaryColor = 0x818cf8;

  const coreMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    emissive: primaryColor,
    emissiveIntensity: 1.15,
    metalness: 0.35,
    roughness: 0.18,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: primaryColor,
    emissiveIntensity: 0.45,
    metalness: 0.85,
    roughness: 0.15,
  });

  const spinnerA = new THREE.Group();
  const spinnerB = new THREE.Group();
  root.add(spinnerA, spinnerB);

  if (type === 'shield') {
    // Shield Core: Hexagonal shield emblem + dual counter-rotating orbital rings
    const hexCore = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 6), coreMat);
    hexCore.rotation.x = Math.PI / 2;
    spinnerA.add(hexCore);

    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.055, 8, 6), ringMat);
    spinnerA.add(frame);

    const outerOrbit = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.035, 8, 24), ringMat);
    outerOrbit.rotation.x = Math.PI / 3;
    spinnerB.add(outerOrbit);
  } else if (type === 'boost') {
    // Overdrive Boost: Double chevron turbine + plasma orb satellites
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.55);
    chevronShape.lineTo(0.45, -0.15);
    chevronShape.lineTo(0.22, -0.15);
    chevronShape.lineTo(0, 0.22);
    chevronShape.lineTo(-0.22, -0.15);
    chevronShape.lineTo(-0.45, -0.15);
    chevronShape.closePath();

    const chevGeo = new THREE.ExtrudeGeometry(chevronShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    });
    chevGeo.center();
    const chev = new THREE.Mesh(chevGeo, coreMat);
    spinnerA.add(chev);

    const gyro = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.045, 8, 24), ringMat);
    gyro.rotation.y = Math.PI / 4;
    spinnerB.add(gyro);

    const satGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const sat1 = new THREE.Mesh(satGeo, coreMat);
    sat1.position.set(0.7, 0, 0);
    const sat2 = sat1.clone();
    sat2.position.set(-0.7, 0, 0);
    spinnerB.add(sat1, sat2);
  } else if (type === 'slow') {
    // Cryo Drag Slow Item: Downward cryo-brake cone/chevron + icy frost cage
    const downChev = new THREE.Shape();
    downChev.moveTo(0, -0.55);
    downChev.lineTo(0.45, 0.18);
    downChev.lineTo(0.2, 0.18);
    downChev.lineTo(0, -0.18);
    downChev.lineTo(-0.2, 0.18);
    downChev.lineTo(-0.45, 0.18);
    downChev.closePath();

    const slowGeo = new THREE.ExtrudeGeometry(downChev, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 1,
    });
    slowGeo.center();
    const chevMesh = new THREE.Mesh(slowGeo, coreMat);
    spinnerA.add(chevMesh);

    const cage = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), new THREE.MeshBasicMaterial({
      color: 0xa5b4fc,
      wireframe: true,
      transparent: true,
      opacity: 0.72,
    }));
    spinnerB.add(cage);

    const frostRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.035, 8, 24), ringMat);
    frostRing.rotation.x = Math.PI / 2.3;
    spinnerB.add(frostRing);
  } else {
    // Flux Multiplier: Faceted octahedron prism + double tilted rings
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), coreMat);
    prism.scale.set(0.85, 1.3, 0.85);
    spinnerA.add(prism);

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 8, 24), ringMat);
    ring1.rotation.x = Math.PI / 3;
    ring1.rotation.y = Math.PI / 5;
    spinnerB.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 8, 24), ringMat);
    ring2.rotation.x = -Math.PI / 3;
    ring2.rotation.y = -Math.PI / 5;
    spinnerB.add(ring2);
  }

  // Contact halo on ground
  const haloGeo = new THREE.RingGeometry(0.48, 0.68, 24);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: primaryColor,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = -0.82; // Adjusted dynamically if aerial
  root.add(halo);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.65, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  shadow.position.y = -0.83;
  root.add(shadow);

  return { root, spinnerA, spinnerB, halo };
}

/**
 * Builds composite 3D obstacle & prop groups anchored at bottom-center (y = 0).
 */
export function buildObstacleMesh(
  kind: ObstacleKind,
  sector: SectorTheme,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();

  const darkArmor = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.55,
    roughness: 0.65,
  });
  const polishedSteel = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.85,
    roughness: 0.22,
  });
  const hazardEmissive = new THREE.MeshStandardMaterial({
    color: sector.hazardHex,
    emissive: sector.hazardHex,
    emissiveIntensity: 1.35,
    metalness: 0.2,
    roughness: 0.3,
  });
  const accentEmissive = new THREE.MeshStandardMaterial({
    color: sector.accentPrimaryHex,
    emissive: sector.accentPrimaryHex,
    emissiveIntensity: 1.25,
    metalness: 0.2,
    roughness: 0.25,
  });

  if (kind === 'pillar') {
    // 4-part architectural monolith
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.45, 1.65), darkArmor);
    plinth.position.y = 0.225;
    plinth.castShadow = !isSoftwareGl;
    group.add(plinth);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.6, 1.3), polishedSteel);
    shaft.position.y = 2.25;
    shaft.castShadow = !isSoftwareGl;
    group.add(shaft);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 1.36), hazardEmissive);
    strip.position.y = 1.6;
    group.add(strip);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), darkArmor);
    crown.position.y = 4.22;
    group.add(crown);
  } else if (kind === 'barrier') {
    // 4-part low jumpable plasma hurdle
    const stanchionGeo = new THREE.BoxGeometry(0.24, 1.1, 0.55);
    const leftPost = new THREE.Mesh(stanchionGeo, darkArmor);
    leftPost.position.set(-0.78, 0.55, 0);
    const rightPost = leftPost.clone();
    rightPost.position.x = 0.78;
    group.add(leftPost, rightPost);

    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.22, 0.22), hazardEmissive);
    beamTop.position.y = 0.92;
    const beamMid = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.16), hazardEmissive);
    beamMid.position.y = 0.5;
    group.add(beamTop, beamMid);
  } else if (kind === 'sweeper') {
    // 4-part lateral moving barrier carriage
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 0.78), darkArmor);
    base.position.y = 0.14;
    group.add(base);

    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.25, 0.58), polishedSteel);
    postL.position.set(-0.86, 0.88, 0);
    const postR = postL.clone();
    postR.position.x = 0.86;
    group.add(postL, postR);

    const coreBar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.44, 0.32), hazardEmissive);
    coreBar.position.y = 0.96;
    group.add(coreBar);
  } else if (kind === 'laser_high' || kind === 'laser_low') {
    // 4-part gantry arch with overhead or ground laser beam
    const legGeo = new THREE.BoxGeometry(0.2, 3.3, 0.5);
    const legL = new THREE.Mesh(legGeo, darkArmor);
    legL.position.set(-0.92, 1.65, 0);
    const legR = legL.clone();
    legR.position.x = 0.92;
    group.add(legL, legR);

    const header = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.28, 0.54), polishedSteel);
    header.position.y = 3.35;
    group.add(header);

    const beamY = kind === 'laser_high' ? 2.15 : 0.55;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.72, 10), hazardEmissive);
    beam.rotation.z = Math.PI / 2;
    beam.position.y = beamY;
    group.add(beam);
  } else if (kind === 'drone') {
    // 5-part destructible hovering scout drone
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), darkArmor);
    body.position.y = 0.95;
    body.scale.set(1.25, 0.85, 1.1);
    group.add(body);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hazardEmissive);
    eye.position.set(0, 0.95, 0.36);
    group.add(eye);

    const podGeo = new THREE.BoxGeometry(0.22, 0.36, 0.72);
    const podL = new THREE.Mesh(podGeo, polishedSteel);
    podL.position.set(-0.62, 0.98, 0);
    const podR = podL.clone();
    podR.position.x = 0.62;
    group.add(podL, podR);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.03, 6, 20), hazardEmissive);
    halo.position.y = 0.95;
    halo.rotation.x = Math.PI / 2;
    group.add(halo);
  } else if (kind === 'jet') {
    // 6-part composite oncoming delta-wing interceptor jet facing +Z toward player
    const jetBodyGroup = new THREE.Group();
    jetBodyGroup.position.y = 0.72;
    group.add(jetBodyGroup);

    // 1. Sleek delta wing silhouette
    const deltaShape = new THREE.Shape();
    deltaShape.moveTo(0, 1.25);
    deltaShape.lineTo(0.95, -0.75);
    deltaShape.lineTo(0.32, -0.95);
    deltaShape.lineTo(-0.32, -0.95);
    deltaShape.lineTo(-0.95, -0.75);
    deltaShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(deltaShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 1,
    });
    wingGeo.rotateX(Math.PI / 2);
    wingGeo.center();
    const wingMesh = new THREE.Mesh(wingGeo, darkArmor);
    wingMesh.castShadow = !isSoftwareGl;
    jetBodyGroup.add(wingMesh);

    // 2. Pointed nose cone facing +Z (toward player)
    const noseGeo = new THREE.ConeGeometry(0.24, 0.85, 6);
    noseGeo.rotateX(Math.PI / 2);
    const noseMesh = new THREE.Mesh(noseGeo, polishedSteel);
    noseMesh.position.set(0, 0.02, 1.32);
    jetBodyGroup.add(noseMesh);

    // 3. Tinted interceptor canopy
    const canopyGeo = new THREE.SphereGeometry(0.26, 12, 10);
    canopyGeo.scale(0.85, 0.6, 1.7);
    const canopyMesh = new THREE.Mesh(canopyGeo, hazardEmissive);
    canopyMesh.position.set(0, 0.18, 0.35);
    jetBodyGroup.add(canopyMesh);

    // 4. Dorsal tail fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.7), polishedSteel);
    fin.position.set(0, 0.28, -0.55);
    jetBodyGroup.add(fin);

    // 5. Twin bright forward intake headlights (telegraphs oncoming jet!)
    const lampGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const lampL = new THREE.Mesh(lampGeo, lampMat);
    lampL.position.set(-0.36, 0.0, 0.82);
    const lampR = lampL.clone();
    lampR.position.x = 0.36;
    jetBodyGroup.add(lampL, lampR);

    // 6. Wingtip hazard strobes + forward approach lane warning strip
    const tipGeo = new THREE.BoxGeometry(0.1, 0.12, 0.5);
    const tipL = new THREE.Mesh(tipGeo, hazardEmissive);
    tipL.position.set(-0.92, 0.02, -0.45);
    const tipR = tipL.clone();
    tipR.position.x = 0.92;
    jetBodyGroup.add(tipL, tipR);

    const laneWarning = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 16).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: sector.hazardHex,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    laneWarning.position.set(0, 0.03, 9.0);
    group.add(laneWarning);
  } else if (kind === 'ramp') {
    // Angled wedge ramp via ExtrudeGeometry
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(3.1, 0);
    rampShape.lineTo(3.1, 0.95);
    rampShape.closePath();
    const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: 1.8,
      bevelEnabled: false,
    });
    rampGeo.rotateY(Math.PI / 2);
    rampGeo.translate(-0.9, 0.02, 1.55);
    const rampMesh = new THREE.Mesh(rampGeo, darkArmor);
    group.add(rampMesh);

    const guide = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 3.2), accentEmissive);
    guide.position.set(0, 0.5, 0);
    guide.rotation.x = Math.atan2(0.95, 3.1);
    group.add(guide);
  } else if (kind === 'boost_pad') {
    const padMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 3.2), darkArmor);
    base.position.y = 0.02;
    group.add(base);

    for (let i = -1; i <= 1; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 0.35), padMat);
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

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.78,
    roughness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.2,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: sector.hazardHex,
    emissive: sector.hazardHex,
    emissiveIntensity: 1.7,
    roughness: 0.15,
  });

  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 2.2), hullMat);
  root.add(mainHull);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 1.8), trimMat);
  wingL.position.set(-2.5, 0.15, 0.2);
  wingL.rotation.z = 0.18;
  const wingR = wingL.clone();
  wingR.position.x = 2.5;
  wingR.rotation.z = -0.18;
  root.add(wingL, wingR);

  const cannonL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.6, 10), trimMat);
  cannonL.rotation.x = Math.PI / 2;
  cannonL.position.set(-1.8, -0.35, 1.0);
  const cannonR = cannonL.clone();
  cannonR.position.x = 1.8;
  root.add(cannonL, cannonR);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.82, 0), coreMat);
  core.position.set(0, 0, 1.05);
  root.add(core);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.08, 8, 24), coreMat);
  ring.position.z = 0.5;
  root.add(ring);

  return { root, core, ring };
}

export function buildFinishPortal(sector: SectorTheme): THREE.Group {
  const group = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.82,
    roughness: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: sector.accentPrimaryHex,
    emissive: sector.accentPrimaryHex,
    emissiveIntensity: 1.5,
  });

  const postGeo = new THREE.BoxGeometry(0.75, 6.2, 0.9);
  const left = new THREE.Mesh(postGeo, pillarMat);
  left.position.set(-5.25, 3.1, 0);
  const right = left.clone();
  right.position.x = 5.25;
  group.add(left, right);

  const arch = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.9, 1.1), pillarMat);
  arch.position.set(0, 6.3, 0);
  group.add(arch);

  const strip = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.3, 0.35), glowMat);
  strip.position.set(0, 5.75, 0);
  group.add(strip);

  const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(9.8, 5.6),
    new THREE.MeshBasicMaterial({
      color: sector.accentPrimaryHex,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  curtain.position.set(0, 2.8, 0);
  group.add(curtain);

  return group;
}
