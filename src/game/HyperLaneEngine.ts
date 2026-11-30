import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { arcadeAudio } from './audio';
import {
  buildFinishPortal,
  buildObstacleMesh,
  buildPlayerCraft,
  buildPowerUpMesh,
  buildSectorWardenBoss,
  createContactShadowTexture,
  createDeckTextures,
  createSkylineWindowTextures,
  getSharedPrismAssets,
  type CraftMeshRefs,
  type PowerUpMeshRefs,
} from './meshes';
import {
  applyHazardDamage,
  applyPowerUpPickup,
  checkObstacleHit,
  computeEffectiveScoreMultiplier,
  computeForwardSpeed,
  computeSlideSteerAxis,
  computeStarRating,
  createInitialPlayerState,
  getObstacleWorldX,
  POWERUP_EFFECT_CONFIG,
  stepPlayerSimulation,
  type PlayerSimState,
} from './simulation';
import { getVictoryLighting } from './sectors';
import { createStageDefinition, LANE_POSITIONS, PLAYER_MAX_X } from './stages';
import type {
  GamePhase,
  HudSnapshot,
  ObstacleDef,
  PowerUpDef,
  PrismDef,
  RunSummary,
  StageDefinition,
  StageLightingProfile,
} from './types';

// Pre-allocated scratch math helpers (Zero GC in tick)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  colorHex: number;
}

interface ActiveProjectile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vz: number;
  mesh: THREE.Mesh;
}

interface BossBolt {
  active: boolean;
  lane: number;
  x: number;
  y: number;
  z: number;
  vz: number;
  mesh: THREE.Mesh;
}

interface BossTelegraph {
  active: boolean;
  lane: number;
  timer: number;
  mesh: THREE.Mesh;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (summary: RunSummary) => void;
  onPhaseChangeRequest: (phase: GamePhase) => void;
}

export class HyperLaneEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private deckMesh: THREE.Mesh;
  private deckMaterial: THREE.MeshStandardMaterial;
  private deckMap: THREE.CanvasTexture | null = null;
  private deckBump: THREE.CanvasTexture | null = null;
  private railLeft: THREE.Mesh;
  private railRight: THREE.Mesh;
  private railMat: THREE.MeshStandardMaterial;

  private skyDome: THREE.Mesh;
  private skyDomeUniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGlowColor: { value: THREE.Color };
  };
  private skylineInstances: THREE.InstancedMesh;
  private skylineMap: THREE.CanvasTexture | null = null;
  private skylineEmissiveMap: THREE.CanvasTexture | null = null;
  private archInstances: THREE.InstancedMesh;
  private archTrimInstances: THREE.InstancedMesh;
  private archTrimMat: THREE.MeshBasicMaterial;
  private skylineSeeds: Array<{ x: number; z: number; h: number; w: number }> = [];
  private archZOffsets: number[] = [];

  private shadowTexture: THREE.CanvasTexture;
  private craft: CraftMeshRefs;

  // Stage dynamic entities
  private stageGroup = new THREE.Group();
  private stage: StageDefinition;
  private obstacleVisuals: Array<{ def: ObstacleDef; mesh: THREE.Group }> = [];
  private powerUpVisuals: Array<{ def: PowerUpDef; refs: PowerUpMeshRefs }> = [];
  private prismVisuals: Array<{ def: PrismDef; mesh: THREE.Mesh }> = [];
  private finishPortal: THREE.Group | null = null;

  // Boss runtime
  private bossVisual: { root: THREE.Group; core: THREE.Mesh; ring: THREE.Mesh } | null = null;
  private bossHp = 0;
  private bossActive = false;
  private bossDefeated = false;
  private bossAttackTimer = 0;
  private bossTelegraphs: BossTelegraph[] = [];
  private bossBolts: BossBolt[] = [];

  // Pooled projectiles & particles
  private projectiles: ActiveProjectile[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particles: PooledParticle[] = [];
  private particleCursor = 0;

  // Simulation state
  private phase: GamePhase = 'title';
  private player: PlayerSimState = createInitialPlayerState(3);
  private elapsedTime = 0;
  private runTime = 0;
  private hitstopTimer = 0;
  private hitFlashTimer = 0;
  private cameraTrauma = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private pendingDefeatTimer = -1;
  private hudEmitAccum = 0;

  // Craft squash-stretch & camera damping state
  private craftScaleX = 1;
  private craftScaleY = 1;
  private craftScaleZ = 1;
  private craftRoll = 0;
  private camPosX = 0;
  private camPosY = 3.2;
  private camPosZ = 7.2;
  private camLookX = 0;
  private camLookY = 1.1;
  private camLookZ = -12;
  private camFov = 62;
  private activeKeyLightX = 16;

  // Input state (Keyboard on desktop, Slide + Swipe + Tap on mobile)
  private heldKeys = new Set<string>();
  private jumpQueued = false;
  private jumpReleasedQueued = false;
  private dashQueued = false;
  private fireQueued = false;
  private virtualSteer = 0;
  private activeTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchLastX = 0;
  private touchLastY = 0;
  private touchStartTime = 0;
  private touchMovedTotal = 0;
  private touchSwipedUp = false;
  private touchSwipedDown = false;
  private touchSlideActive = false;
  private touchSlideTargetX = 0;

  // Loop management
  private frameId = 0;
  private lastTs = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private bestScoreLookup: (stageNumber: number) => number;
  private mobileDprCap = 1.5;
  private perfFrameCount = 0;
  private perfAccumDt = 0;
  private uiModalOpen = false;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    bestScoreLookup: (stageNumber: number) => number,
    initialStage = 1,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.bestScoreLookup = bestScoreLookup;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.isMobileDevice = (() => {
      try {
        const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
        const ua =
          typeof navigator !== 'undefined' &&
          /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
        return Boolean(coarse || ua || (typeof window !== 'undefined' && window.innerWidth < 768));
      } catch {
        return false;
      }
    })();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    const disableRealShadow = this.isSoftwareGl || this.isMobileDevice;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !disableRealShadow;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initialAspect = width / height;
    const baseFov = this.computeBaseFov(initialAspect);
    this.camFov = baseFov;
    this.camera = new THREE.PerspectiveCamera(baseFov, initialAspect, 0.2, 260);

    // Procedural gradient sky dome (1 draw call, rich atmosphere instead of flat clear color)
    this.skyDomeUniforms = {
      uZenithColor: { value: new THREE.Color(0x04091a) },
      uHorizonColor: { value: new THREE.Color(0x0c1938) },
      uGlowColor: { value: new THREE.Color(0x38bdf8) },
    };
    const skyGeo = new THREE.SphereGeometry(215, 20, 12);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyDomeUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying float vNormY;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormY = normalize(position).y;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGlowColor;
        varying float vNormY;
        void main() {
          float h = clamp(vNormY, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.65));
          float band = exp(-pow((vNormY - 0.04) * 7.5, 2.0));
          sky += uGlowColor * (band * 0.28);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.frustumCulled = false;
    this.scene.add(this.skyDome);

    // Studio RoomEnvironment reflection on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Lighting rig: warm key + cool hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x1e293b, 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff0d4, 1.6);
    this.keyLight.position.set(16, 28, 12);
    this.keyLight.castShadow = !disableRealShadow;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 90;
    const d = 22;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.shadowTexture = createContactShadowTexture();

    // Infinite skyway deck (follows player Z smoothly)
    const deckGeo = new THREE.PlaneGeometry(10.8, 220, 1, 1);
    deckGeo.rotateX(-Math.PI / 2);
    this.deckMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.44,
    });
    this.deckMesh = new THREE.Mesh(deckGeo, this.deckMaterial);
    this.deckMesh.receiveShadow = !disableRealShadow;
    this.scene.add(this.deckMesh);

    // Side guardrails
    this.railMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      metalness: 0.72,
      roughness: 0.22,
    });
    const railGeo = new THREE.BoxGeometry(0.28, 0.36, 220);
    this.railLeft = new THREE.Mesh(railGeo, this.railMat);
    this.railLeft.position.set(-5.55, 0.18, 0);
    this.railRight = new THREE.Mesh(railGeo, this.railMat);
    this.railRight.position.set(5.55, 0.18, 0);
    this.scene.add(this.railLeft, this.railRight);

    // Distant architectural stepped skyline spires with procedural lit window facade
    const lowerTier = new THREE.BoxGeometry(1, 0.68, 1);
    lowerTier.translate(0, -0.16, 0);
    const upperTier = new THREE.BoxGeometry(0.62, 0.36, 0.62);
    upperTier.translate(0, 0.34, 0);
    const towerGeo = mergeGeometries([lowerTier, upperTier])!;
    const maxAniso = this.getTargetAnisotropy();
    const winTex = createSkylineWindowTextures(maxAniso);
    this.skylineMap = winTex.map;
    this.skylineEmissiveMap = winTex.emissiveMap;
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: winTex.map,
      emissive: 0xffffff,
      emissiveMap: winTex.emissiveMap,
      emissiveIntensity: 0.85,
      metalness: 0.52,
      roughness: 0.42,
    });
    const towerCount = 44;
    this.skylineInstances = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    this.skylineInstances.frustumCulled = false;
    for (let i = 0; i < towerCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const laneDist = 14 + (i % 5) * 7.5;
      this.skylineSeeds.push({
        x: side * laneDist,
        z: -((i * 11) % 220) + 20,
        h: 18 + ((i * 13) % 36),
        w: 2.8 + (i % 4) * 1.1,
      });
      _color.setHex(i % 3 === 0 ? 0xdbeafe : i % 2 === 0 ? 0x94a3b8 : 0xcbd5e1);
      this.skylineInstances.setColorAt(i, _color);
    }
    this.skylineInstances.instanceColor!.needsUpdate = true;
    this.scene.add(this.skylineInstances);

    // Grounded 3-part skyway gantry arches + 1-draw-call neon underside trim strips
    const archLeft = new THREE.BoxGeometry(0.32, 6.2, 0.45);
    archLeft.translate(-5.55, 3.1, 0);
    const archRight = new THREE.BoxGeometry(0.32, 6.2, 0.45);
    archRight.translate(5.55, 3.1, 0);
    const archTop = new THREE.BoxGeometry(11.42, 0.32, 0.48);
    archTop.translate(0, 6.2, 0);
    const ribGeo = mergeGeometries([archLeft, archRight, archTop])!;
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.82,
      roughness: 0.24,
    });
    const ribCount = 14;
    this.archInstances = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
    this.archInstances.frustumCulled = false;

    const archTrimGeo = new THREE.BoxGeometry(10.6, 0.08, 0.14);
    archTrimGeo.translate(0, 6.01, 0);
    this.archTrimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.archTrimInstances = new THREE.InstancedMesh(archTrimGeo, this.archTrimMat, ribCount);
    this.archTrimInstances.frustumCulled = false;

    for (let i = 0; i < ribCount; i++) {
      this.archZOffsets.push(-i * 18);
    }
    this.scene.add(this.archInstances, this.archTrimInstances);

    // Player Hyper-Craft
    this.craft = buildPlayerCraft(this.shadowTexture, disableRealShadow);
    this.scene.add(this.craft.root);

    // Pooled projectiles
    const boltGeo = new THREE.BoxGeometry(0.14, 0.14, 1.3);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(boltGeo, boltMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({ active: false, x: 0, y: 0, z: 0, vz: -115, mesh });
    }

    // Pooled boss telegraphs & plasma bolts
    const teleGeo = new THREE.PlaneGeometry(1.7, 36);
    teleGeo.rotateX(-Math.PI / 2);
    const teleMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(teleGeo, teleMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.bossTelegraphs.push({ active: false, lane: i, timer: 0, mesh });
    }

    const orbGeo = new THREE.SphereGeometry(0.45, 10, 8);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(orbGeo, orbMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.bossBolts.push({ active: false, lane: 0, x: 0, y: 0.7, z: 0, vz: 32, mesh });
    }

    // Pooled particle ring buffer (180 instances, zero GC)
    const partGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const particleCapacity = 180;
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, particleCapacity);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < particleCapacity; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        colorHex: 0xffffff,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.particleMesh.instanceColor!.needsUpdate = true;
    this.scene.add(this.particleMesh);

    this.scene.add(this.stageGroup);

    // Load initial stage for title preview
    this.stage = createStageDefinition(initialStage);
    this.buildStageScene(this.stage);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.updateTitleShowcase(0.016);
    const isPortrait = initialAspect < 0.85;
    this.camPosX = isPortrait ? -2.2 : -3.4;
    this.camPosY = isPortrait ? 3.35 : 2.65;
    this.camPosZ = isPortrait ? 8.35 : 6.9;
    this.camLookX = isPortrait ? -0.9 : -1.7;
    this.camLookY = 1.0;
    this.camLookZ = -14;
    this.camera.position.set(this.camPosX, this.camPosY, this.camPosZ);
    this.camera.lookAt(this.camLookX, this.camLookY, this.camLookZ);
    this.renderer.render(this.scene, this.camera);

    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    return this.isMobileDevice ? Math.min(dpr, this.mobileDprCap) : Math.min(dpr, 2);
  }

  private getTargetAnisotropy(): number {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    return this.isMobileDevice ? Math.min(4, maxAniso) : maxAniso;
  }

  private computeBaseFov(aspect: number): number {
    const portraitBoost = aspect < 0.9 ? Math.min(20, (0.9 - aspect) * 44) : 0;
    return 62 + portraitBoost;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    window.addEventListener('pointermove', this.handleCanvasPointerMove);
    window.addEventListener('pointerup', this.handleCanvasPointerUp);
    window.addEventListener('pointercancel', this.handleCanvasPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.isMobileDevice = coarse || width < 768 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    const disableRealShadow = this.isSoftwareGl || this.isMobileDevice;
    this.renderer.shadowMap.enabled = !disableRealShadow;
    this.keyLight.castShadow = !disableRealShadow;
    this.deckMaterial.bumpMap = this.isMobileDevice ? null : this.deckBump;
    this.deckMaterial.needsUpdate = true;

    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.camera.aspect = width / height;
    this.camFov = this.computeBaseFov(this.camera.aspect);
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    arcadeAudio.unlock();
    if (this.uiModalOpen) return;
    const code = e.code;

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        e.preventDefault();
        this.callbacks.onPhaseChangeRequest('paused');
        return;
      } else if (this.phase === 'paused') {
        e.preventDefault();
        this.callbacks.onPhaseChangeRequest('playing');
        return;
      }
    }

    if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'paused')) {
      e.preventDefault();
      this.startStage(this.stage.stageNumber);
      this.callbacks.onPhaseChangeRequest('playing');
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      if (!e.repeat) this.jumpQueued = true;
    }
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
      e.preventDefault();
      if (!e.repeat) this.dashQueued = true;
    }
    if (code === 'KeyF' || code === 'KeyJ') {
      e.preventDefault();
      if (!e.repeat) this.fireQueued = true;
    }

    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.heldKeys.delete(code);
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      this.jumpReleasedQueued = true;
    }
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.virtualSteer = 0;
    this.endTouchSlide();
  };

  private handleVisibility = (): void => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.virtualSteer = 0;
      this.endTouchSlide();
    }
  };

  private isTouchSlideMode(e: PointerEvent): boolean {
    return e.pointerType === 'touch' || this.isMobileDevice || window.innerWidth < 768;
  }

  private handleCanvasPointerDown = (e: PointerEvent): void => {
    arcadeAudio.unlock();
    if (this.phase !== 'playing') return;

    if (this.isTouchSlideMode(e)) {
      this.activeTouchId = e.pointerId;
      this.touchStartX = e.clientX;
      this.touchStartY = e.clientY;
      this.touchLastX = e.clientX;
      this.touchLastY = e.clientY;
      this.touchStartTime = performance.now();
      this.touchMovedTotal = 0;
      this.touchSwipedUp = false;
      this.touchSwipedDown = false;
      this.beginTouchSlide();
      return;
    }

    if (e.button === 2) {
      this.dashQueued = true;
    } else if (e.button === 0) {
      this.fireQueued = true;
    }
  };

  private handleCanvasPointerMove = (e: PointerEvent): void => {
    if (this.phase !== 'playing' || this.activeTouchId !== e.pointerId) return;
    const dx = e.clientX - this.touchLastX;
    const dy = e.clientY - this.touchLastY;
    this.touchLastX = e.clientX;
    this.touchLastY = e.clientY;
    this.touchMovedTotal += Math.hypot(dx, dy);

    const trackSpanPx = Math.max(210, Math.min(window.innerWidth, 480) * 0.68);
    this.moveTouchSlide(dx, trackSpanPx);

    const totalDy = e.clientY - this.touchStartY;
    const totalDx = Math.abs(e.clientX - this.touchStartX);
    if (!this.touchSwipedUp && totalDy < -30) {
      this.jumpQueued = true;
      this.touchSwipedUp = true;
      this.touchStartY = e.clientY;
    } else if (!this.touchSwipedDown && totalDy > 36 && totalDy > totalDx * 0.65) {
      this.dashQueued = true;
      this.touchSwipedDown = true;
      this.touchStartY = e.clientY;
    }
  };

  private handleCanvasPointerUp = (e: PointerEvent): void => {
    if (this.activeTouchId !== e.pointerId) return;
    const elapsed = performance.now() - this.touchStartTime;
    if (
      this.phase === 'playing' &&
      !this.touchSwipedUp &&
      !this.touchSwipedDown &&
      this.touchMovedTotal < 12 &&
      elapsed < 280
    ) {
      this.fireQueued = true;
    }
    if (this.touchSwipedUp) {
      this.jumpReleasedQueued = true;
    }
    this.activeTouchId = null;
    this.endTouchSlide();
  };

  // Virtual touch slide & action controls for mobile playability
  public beginTouchSlide(): void {
    arcadeAudio.unlock();
    this.touchSlideActive = true;
    this.touchSlideTargetX = this.player.x;
  }

  public moveTouchSlide(deltaPx: number, spanPx: number): void {
    if (!this.touchSlideActive) {
      this.beginTouchSlide();
    }
    const worldDelta = (deltaPx / Math.max(160, spanPx)) * (PLAYER_MAX_X * 2);
    this.touchSlideTargetX = Math.max(
      -PLAYER_MAX_X,
      Math.min(PLAYER_MAX_X, this.touchSlideTargetX + worldDelta),
    );
  }

  public endTouchSlide(): void {
    this.touchSlideActive = false;
    this.activeTouchId = null;
  }

  public setVirtualSteer(axis: number): void {
    this.virtualSteer = Math.max(-1, Math.min(1, axis));
  }
  public triggerVirtualJump(): void {
    arcadeAudio.unlock();
    this.jumpQueued = true;
  }
  public triggerVirtualDash(): void {
    arcadeAudio.unlock();
    this.dashQueued = true;
  }
  public triggerVirtualFire(): void {
    arcadeAudio.unlock();
    this.fireQueued = true;
  }

  public setModalOpen(open: boolean): void {
    this.uiModalOpen = open;
    if (open) {
      this.heldKeys.clear();
      this.virtualSteer = 0;
      this.endTouchSlide();
    }
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.heldKeys.clear();
      this.virtualSteer = 0;
      this.endTouchSlide();
    }
  }

  public previewStageTheme(stageNumber: number): void {
    this.stage = createStageDefinition(stageNumber);
    this.buildStageScene(this.stage);
  }

  public startStage(stageNumber: number): void {
    this.stage = createStageDefinition(stageNumber);
    this.buildStageScene(this.stage);

    this.player = createInitialPlayerState(3);
    this.runTime = 0;
    this.hitstopTimer = 0;
    this.hitFlashTimer = 0;
    this.cameraTrauma = 0;
    this.pendingDefeatTimer = -1;
    this.bossActive = false;
    this.bossDefeated = false;
    this.bossHp = this.stage.boss.maxHp;
    this.bossAttackTimer = 1.1;

    this.craftScaleX = 1;
    this.craftScaleY = 1;
    this.craftScaleZ = 1;
    this.craftRoll = 0;
    this.craft.hullMaterial.emissive.setHex(0x000000);
    this.craft.hullMaterial.emissiveIntensity = 0;
    this.craft.bodyGroup.visible = true;
    this.craft.aegisBubble.visible = false;
    this.craft.boostAura.visible = false;

    this.heldKeys.clear();
    this.jumpQueued = false;
    this.jumpReleasedQueued = false;
    this.dashQueued = false;
    this.fireQueued = false;
    this.virtualSteer = 0;
    this.endTouchSlide();
    this.touchSlideTargetX = 0;

    for (const p of this.projectiles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const t of this.bossTelegraphs) {
      t.active = false;
      t.mesh.visible = false;
    }
    for (const b of this.bossBolts) {
      b.active = false;
      b.mesh.visible = false;
    }

    this.showBanner(
      this.stage.isBossStage
        ? `STAGE ${String(this.stage.stageNumber).padStart(2, '0')} · WARDEN ALERT`
        : `STAGE ${String(this.stage.stageNumber).padStart(2, '0')} · ${this.stage.name}`,
      2.2,
    );

    this.emitHudSnapshot();
  }

  private showBanner(text: string, duration = 1.6): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private clearStageGroup(): void {
    while (this.stageGroup.children.length > 0) {
      const child = this.stageGroup.children[0];
      this.stageGroup.remove(child);
    }
    this.obstacleVisuals = [];
    this.powerUpVisuals = [];
    this.prismVisuals = [];
    this.finishPortal = null;
    this.bossVisual = null;
  }

  private applyLightingProfile(profile: StageLightingProfile, fogDensity: number): void {
    const effectiveFogDensity = fogDensity * (this.isMobileDevice ? 1.12 : 1.0);
    this.scene.background = new THREE.Color(profile.skyHorizonHex);
    this.scene.fog = new THREE.FogExp2(profile.fogHex, effectiveFogDensity);

    this.skyDomeUniforms.uHorizonColor.value.setHex(profile.skyHorizonHex);
    this.skyDomeUniforms.uZenithColor.value.setHex(profile.skyHorizonHex).multiplyScalar(0.32);
    this.skyDomeUniforms.uGlowColor.value.setHex(profile.accentPrimaryHex);

    this.keyLight.color.setHex(profile.keyLightHex);
    this.keyLight.intensity = profile.keyLightIntensity;
    this.activeKeyLightX = profile.keyLightPosX;
    this.hemiLight.color.setHex(profile.hemiSkyHex);
    this.hemiLight.groundColor.setHex(profile.hemiGroundHex);

    this.railMat.color.setHex(profile.accentPrimaryHex);
    this.railMat.emissive.setHex(profile.accentPrimaryHex);
    this.archTrimMat.color.setHex(profile.accentPrimaryHex);
  }

  private buildStageScene(stage: StageDefinition): void {
    this.clearStageGroup();
    const { sector, lighting } = stage;
    const disableRealShadow = this.isSoftwareGl || this.isMobileDevice;

    // Apply per-stage lighting & atmosphere
    this.applyLightingProfile(lighting, sector.fogDensity);

    // Update deck textures
    this.deckMap?.dispose();
    this.deckBump?.dispose();
    const { map, bumpMap } = createDeckTextures(sector, this.getTargetAnisotropy());
    this.deckMap = map;
    this.deckBump = bumpMap;
    this.deckMaterial.map = map;
    this.deckMaterial.bumpMap = this.isMobileDevice ? null : bumpMap;
    this.deckMaterial.bumpScale = this.isMobileDevice ? 0 : 0.03;
    this.deckMaterial.needsUpdate = true;

    // Build obstacles (shared geometries, shared per-sector materials, grounded contact shadows)
    for (const obs of stage.obstacles) {
      const mesh = buildObstacleMesh(obs.kind, sector, disableRealShadow, this.shadowTexture);
      mesh.position.set(obs.x, 0, obs.z);
      this.stageGroup.add(mesh);
      this.obstacleVisuals.push({ def: obs, mesh });
    }

    // Build Power-Up & Slow pickups
    for (const pu of stage.powerUps) {
      const refs = buildPowerUpMesh(pu.type, this.shadowTexture);
      refs.root.position.set(pu.x, pu.y, pu.z);
      refs.halo.position.y = -pu.y + 0.03;
      this.stageGroup.add(refs.root);
      this.powerUpVisuals.push({ def: pu, refs });
    }

    // Build Energy Prisms (reuses cached geometry & sector emissive material)
    const { geometry: prismGeo, material: prismMat } = getSharedPrismAssets(sector);
    for (const pr of stage.prisms) {
      const mesh = new THREE.Mesh(prismGeo, prismMat);
      mesh.position.set(pr.x, pr.y, pr.z);
      this.stageGroup.add(mesh);
      this.prismVisuals.push({ def: pr, mesh });
    }

    // Finish Portal
    this.finishPortal = buildFinishPortal(sector);
    this.finishPortal.position.set(0, 0, -stage.length);
    this.stageGroup.add(this.finishPortal);

    // Sector Warden Boss (on every 10th stage)
    if (stage.boss.enabled) {
      const boss = buildSectorWardenBoss(sector);
      boss.root.position.set(0, 2.4, stage.boss.startZ - 26);
      boss.root.visible = false;
      this.stageGroup.add(boss.root);
      this.bossVisual = boss;
    }

    this.updateStageVisibilityWindow(0);
  }

  private updateStageVisibilityWindow(anchorZ: number): void {
    const minZ = anchorZ - (this.isMobileDevice ? 155 : 195);
    const maxZ = anchorZ + 14;

    for (let i = 0; i < this.obstacleVisuals.length; i++) {
      const item = this.obstacleVisuals[i];
      const obs = item.def;
      item.mesh.visible = !obs.destroyed && obs.z >= minZ && obs.z <= maxZ;
    }
    for (let i = 0; i < this.powerUpVisuals.length; i++) {
      const pu = this.powerUpVisuals[i];
      pu.refs.root.visible = !pu.def.collected && pu.def.z >= minZ && pu.def.z <= maxZ;
    }
    for (let i = 0; i < this.prismVisuals.length; i++) {
      const pr = this.prismVisuals[i];
      pr.mesh.visible = !pr.def.collected && pr.def.z >= minZ && pr.def.z <= maxZ;
    }
    if (this.finishPortal) {
      const portalZ = -this.stage.length;
      this.finishPortal.visible = portalZ >= minZ - 35 && portalZ <= maxZ + 20;
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 9,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;

      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.2) * speed;
      const rad = (0.4 + Math.random() * 0.8) * speed;

      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * rad;
      p.vy = Math.max(1.5, elev + 3);
      p.vz = Math.sin(angle) * rad;
      p.maxLife = 0.28 + Math.random() * 0.32;
      p.life = p.maxLife;
      p.size = 0.65 + Math.random() * 0.75;
      p.colorHex = colorHex;
    }
  }

  private fireBlaster(): void {
    if (this.player.blasterCooldown > 0 || this.player.blasterEnergy < 18) return;
    this.player.blasterEnergy -= 18;
    this.player.blasterCooldown = 0.16;

    let slot = this.projectiles.find((p) => !p.active);
    if (!slot) slot = this.projectiles[0];
    slot.active = true;
    slot.x = this.player.x;
    slot.y = this.player.y + 0.55;
    slot.z = this.player.z - 1.5;
    slot.vz = -(computeForwardSpeed(this.player, this.stage) + 75);
    slot.mesh.position.set(slot.x, slot.y, slot.z);
    slot.mesh.visible = true;

    arcadeAudio.playBlaster();
    this.spawnBurst(slot.x, slot.y, slot.z, 3, this.stage.sector.accentPrimaryHex, 5);
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;

      const t = p.life / p.maxLife;
      const s = p.size * t;
      _vec3.set(p.x, p.y, p.z);
      _scale.set(s, s, s);
      _quat.setFromAxisAngle(_vec3.set(0.4, 1, 0.2).normalize(), p.life * 8);
      _vec3.set(p.x, p.y, p.z);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.colorHex));
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateWorldScrolling(baseZ: number): void {
    // Keep sky dome & deck centered ahead of craft & scroll UV smoothly
    this.skyDome.position.set(0, 0, baseZ - 20);
    const deckCenterZ = baseZ - 85;
    this.deckMesh.position.z = deckCenterZ;
    this.railLeft.position.z = deckCenterZ;
    this.railRight.position.z = deckCenterZ;

    if (this.deckMap) {
      this.deckMap.offset.y = (-deckCenterZ / 220) * 14;
    }
    if (this.deckBump && !this.isMobileDevice) {
      this.deckBump.offset.y = (-deckCenterZ / 220) * 14;
    }

    // Move key light along with craft for crisp tight shadow frustum
    if (this.keyLight.castShadow) {
      this.keyLight.position.set(this.activeKeyLightX, 28, baseZ + 8);
      this.keyLight.target.position.set(0, 0, baseZ - 14);
    }

    // Wrap skyline towers ahead of player
    for (let i = 0; i < this.skylineSeeds.length; i++) {
      const seed = this.skylineSeeds[i];
      let tz = seed.z;
      while (tz > baseZ + 30) tz -= 220;
      while (tz < baseZ - 190) tz += 220;
      seed.z = tz;
      _vec3.set(seed.x, seed.h * 0.5 - 8, tz);
      _quat.identity();
      _scale.set(seed.w, seed.h, seed.w);
      _mat4.compose(_vec3, _quat, _scale);
      this.skylineInstances.setMatrixAt(i, _mat4);
    }
    this.skylineInstances.instanceMatrix.needsUpdate = true;

    // Wrap overhead structural ribs + glowing neon underside trim
    for (let i = 0; i < this.archZOffsets.length; i++) {
      let az = this.archZOffsets[i];
      while (az > baseZ + 22) az -= 14 * 18;
      while (az < baseZ - 230) az += 14 * 18;
      this.archZOffsets[i] = az;
      _vec3.set(0, 0, az);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      this.archInstances.setMatrixAt(i, _mat4);
      this.archTrimInstances.setMatrixAt(i, _mat4);
    }
    this.archInstances.instanceMatrix.needsUpdate = true;
    this.archTrimInstances.instanceMatrix.needsUpdate = true;
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const rawDt = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedTime += dt;

    // Lightweight adaptive DPR governor on hardware mobile GPUs if frame times exceed 36ms
    if (this.isMobileDevice && !this.isSoftwareGl && this.mobileDprCap > 1.15 && rawDt > 0 && rawDt < 0.25) {
      this.perfFrameCount += 1;
      this.perfAccumDt += rawDt;
      if (this.perfFrameCount >= 45) {
        const avgDt = this.perfAccumDt / this.perfFrameCount;
        this.perfFrameCount = 0;
        this.perfAccumDt = 0;
        if (avgDt > 0.036) {
          this.mobileDprCap = 1.15;
          this.renderer.setPixelRatio(this.getTargetPixelRatio());
        }
      }
    }

    if (this.phase === 'title') {
      this.updateTitleShowcase(dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    }

    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private updateTitleShowcase(dt: number): void {
    // Live atmospheric flyover along the skyway while craft glides effortlessly
    const cruiseZ = -((this.elapsedTime * 14) % 120);
    this.updateWorldScrolling(cruiseZ);
    this.updateStageVisibilityWindow(cruiseZ);

    const swayX = Math.sin(this.elapsedTime * 0.7) * 1.6;
    const hoverY = Math.sin(this.elapsedTime * 2.4) * 0.08;
    this.craft.root.position.set(swayX, 0, cruiseZ);
    this.craft.bodyGroup.position.y = 0.44 + hoverY;
    this.craft.bodyGroup.rotation.z = -Math.cos(this.elapsedTime * 0.7) * 0.14;
    this.craft.bodyGroup.scale.set(1, 1, 1);
    this.craft.aegisBubble.visible = false;
    this.craft.boostAura.visible = false;

    const isPortrait = this.camera.aspect < 0.85;
    const orbitAngle = Math.sin(this.elapsedTime * 0.25) * 0.28;
    const targetCamX = (isPortrait ? -2.2 : -3.4) + swayX * 0.35 + Math.sin(orbitAngle) * (isPortrait ? 0.9 : 1.4);
    const targetCamY = (isPortrait ? 3.35 : 2.65) + Math.sin(this.elapsedTime * 0.4) * 0.25;
    const targetCamZ = cruiseZ + (isPortrait ? 8.35 : 6.9);

    this.camPosX = THREE.MathUtils.damp(this.camPosX, targetCamX, 4, dt);
    this.camPosY = THREE.MathUtils.damp(this.camPosY, targetCamY, 4, dt);
    this.camPosZ = THREE.MathUtils.damp(this.camPosZ, targetCamZ, 6, dt);
    this.camLookX = THREE.MathUtils.damp(this.camLookX, (isPortrait ? -0.9 : -1.7) + swayX * 0.45, 4, dt);
    this.camLookY = THREE.MathUtils.damp(this.camLookY, 1.0, 4, dt);
    this.camLookZ = THREE.MathUtils.damp(this.camLookZ, cruiseZ - 14, 6, dt);

    const titleFov = this.computeBaseFov(this.camera.aspect);
    if (Math.abs(this.camera.fov - titleFov) > 0.1) {
      this.camFov = titleFov;
      this.camera.fov = titleFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(this.camPosX, this.camPosY, this.camPosZ);
    this.camera.lookAt(this.camLookX, this.camLookY, this.camLookZ);
  }

  private updateGameplay(dt: number): void {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.craft.hullMaterial.emissive.setHex(this.hitFlashTimer > 0 ? 0xffffff : 0x000000);
      this.craft.hullMaterial.emissiveIntensity = this.hitFlashTimer > 0 ? 1.2 : 0;
    }

    // Handle defeat linger beat (0.48s slow-mo crash beat before Game Over modal)
    if (this.pendingDefeatTimer > 0) {
      this.craft.bodyGroup.visible = true;
      this.pendingDefeatTimer -= dt;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.4);
      this.applyCameraTransform(dt);
      if (this.pendingDefeatTimer <= 0) {
        this.pendingDefeatTimer = -1;
        this.finishRun(false);
      }
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    // Hitstop freeze (camera shake & particles continue in real dt)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.5);
      this.applyCameraTransform(dt);
      return;
    }

    this.runTime += dt;

    // Sample unified inputs (keyboard keys on desktop/laptop, touch-slide on mobile)
    let keySteer = 0;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) keySteer -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) keySteer += 1;

    let steerAxis = this.virtualSteer;
    if (keySteer !== 0) {
      steerAxis = keySteer;
    } else if (this.touchSlideActive) {
      steerAxis = computeSlideSteerAxis(this.player.x, this.touchSlideTargetX);
    }
    steerAxis = Math.max(-1, Math.min(1, steerAxis));

    const jumpHeld =
      this.heldKeys.has('Space') ||
      this.heldKeys.has('ArrowUp') ||
      this.heldKeys.has('KeyW');

    if (this.fireQueued) {
      this.fireBlaster();
      this.fireQueued = false;
    }

    const prevPlayerZ = this.player.z;
    const simEvents = stepPlayerSimulation(this.player, {
      steerAxis,
      jumpHeld,
      jumpJustPressed: this.jumpQueued,
      jumpJustReleased: this.jumpReleasedQueued,
      dashJustPressed: this.dashQueued,
      dt,
      stage: this.stage,
      elapsedTime: this.runTime,
    });

    this.jumpQueued = false;
    this.jumpReleasedQueued = false;
    this.dashQueued = false;

    if (simEvents.jumped) {
      arcadeAudio.playJump();
      this.craftScaleX = 0.84;
      this.craftScaleY = 1.22;
      this.craftScaleZ = 0.96;
      this.spawnBurst(this.player.x, 0.25, this.player.z, 5, this.stage.sector.accentPrimaryHex, 6);
    }
    if (simEvents.landed) {
      arcadeAudio.playLand();
      this.craftScaleX = 1.2;
      this.craftScaleY = 0.78;
      this.craftScaleZ = 1.04;
      this.spawnBurst(this.player.x, 0.1, this.player.z, 6, 0x94a3b8, 5);
    }
    if (simEvents.dashed) {
      arcadeAudio.playDash();
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
      this.craftScaleX = 0.78;
      this.craftScaleY = 0.88;
      this.craftScaleZ = 1.32;
      this.spawnBurst(this.player.x, this.player.y + 0.45, this.player.z, 12, 0x38bdf8, 11);
    }

    // Distance-cull stage objects outside active horizon window (saves ~80% draw calls on mobile)
    this.updateStageVisibilityWindow(this.player.z);

    // Update obstacles & check collisions
    for (const item of this.obstacleVisuals) {
      const obs = item.def;
      if (obs.destroyed || !item.mesh.visible) continue;
      const prevObsZ = obs.z;
      if (obs.kind === 'sweeper' || obs.kind === 'drone') {
        const wx = getObstacleWorldX(obs, this.runTime);
        item.mesh.position.x = wx;
        if (obs.kind === 'drone') {
          item.mesh.position.y = Math.sin(this.runTime * 4 + obs.id) * 0.14;
        }
      } else if (obs.kind === 'jet' && obs.forwardApproachSpeed) {
        // Oncoming front jets accelerate toward player once within horizon approach range
        const distAhead = this.player.z - obs.z;
        if (distAhead < 130 && distAhead > -12) {
          obs.z += obs.forwardApproachSpeed * dt;
          item.mesh.position.z = obs.z;
          item.mesh.position.y = Math.sin(this.runTime * 5 + obs.id) * 0.08;
        }
      }

      if (Math.abs(obs.z - this.player.z) > 6 && Math.abs(prevObsZ - prevPlayerZ) > 6) continue;
      let outcome = checkObstacleHit(this.player, obs, this.runTime);
      if (outcome === 'none') {
        const halfSumZ = 0.68 + obs.depth * 0.5;
        if (prevObsZ <= prevPlayerZ + halfSumZ && obs.z >= this.player.z - halfSumZ) {
          const savedObsZ = obs.z;
          obs.z = this.player.z;
          outcome = checkObstacleHit(this.player, obs, this.runTime);
          obs.z = savedObsZ;
        }
      }

      if (outcome === 'boost_pad') {
        if (this.player.padBoostTimer <= 0.1) {
          arcadeAudio.playBoostPad();
          this.player.score += Math.round(120 * computeEffectiveScoreMultiplier(this.player));
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.22);
          this.spawnBurst(this.player.x, 0.2, this.player.z, 8, 0xf59e0b, 8);
        }
        this.player.padBoostTimer = 1.15;
      } else if (outcome === 'ramp') {
        if (this.player.vy < 12) {
          this.player.vy = 16.4;
          this.player.grounded = false;
          arcadeAudio.playJump();
          this.craftScaleX = 0.82;
          this.craftScaleY = 1.24;
          this.spawnBurst(this.player.x, 0.4, this.player.z, 8, this.stage.sector.accentPrimaryHex, 7);
        }
      } else if (outcome === 'aegis_break') {
        applyHazardDamage(this.player); // Consumes Aegis instead of HP
        arcadeAudio.playAegisAbsorb();
        this.hitstopTimer = 0.045;
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.55);
        this.showBanner('AEGIS ABSORBED IMPACT', 1.1);
        this.spawnBurst(this.player.x, this.player.y + 0.6, this.player.z, 18, 0x38bdf8, 12);
        if (obs.destructible) {
          obs.destroyed = true;
          item.mesh.visible = false;
        }
      } else if (outcome === 'damage') {
        if (applyHazardDamage(this.player)) {
          arcadeAudio.playDamage();
          this.hitstopTimer = 0.055;
          this.hitFlashTimer = 0.14;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.85);
          this.spawnBurst(this.player.x, this.player.y + 0.5, this.player.z, 22, 0xf43f5e, 13);
          if (this.player.shields <= 0) {
            this.pendingDefeatTimer = 0.48;
            return;
          }
        }
      }
    }

    // Update Power-Ups & check collection
    for (const pu of this.powerUpVisuals) {
      if (pu.def.collected || !pu.refs.root.visible) continue;
      pu.refs.spinnerA.rotation.y += dt * 2.4;
      pu.refs.spinnerB.rotation.z -= dt * 1.9;
      pu.refs.spinnerB.rotation.x += dt * 1.1;
      pu.refs.root.position.y = pu.def.y + Math.sin(this.runTime * 3.2 + pu.def.id) * 0.14;

      if (
        Math.abs(pu.def.z - this.player.z) < 1.7 &&
        Math.abs(pu.def.x - this.player.x) < 1.4 &&
        Math.abs(pu.def.y - (this.player.y + 0.55)) < 1.65
      ) {
        pu.def.collected = true;
        pu.refs.root.visible = false;
        applyPowerUpPickup(this.player, pu.def.type);
        arcadeAudio.playPowerUp(pu.def.type);
        const pColor =
          pu.def.type === 'shield'
            ? 0x38bdf8
            : pu.def.type === 'boost'
              ? 0xf59e0b
              : pu.def.type === 'slow'
                ? 0x818cf8
                : 0xe879f9;
        this.spawnBurst(pu.def.x, pu.def.y, pu.def.z, 16, pColor, 10);
        this.showBanner(POWERUP_EFFECT_CONFIG[pu.def.type].label, 1.25);
      }
    }

    // Update Energy Prisms & check collection
    for (const pr of this.prismVisuals) {
      if (pr.def.collected || !pr.mesh.visible) continue;
      pr.mesh.rotation.y += dt * 2.8;
      if (
        Math.abs(pr.def.z - this.player.z) < 1.5 &&
        Math.abs(pr.def.x - this.player.x) < 1.3 &&
        Math.abs(pr.def.y - (this.player.y + 0.5)) < 1.55
      ) {
        pr.def.collected = true;
        pr.mesh.visible = false;
        this.player.prismsCollected += 1;
        this.player.combo = Math.min(8, this.player.combo + 1);
        this.player.comboTimer = 3.8;
        this.player.blasterEnergy = Math.min(100, this.player.blasterEnergy + 14);
        this.player.score += Math.round(75 * computeEffectiveScoreMultiplier(this.player));
        arcadeAudio.playPrism(this.player.combo);
        this.spawnBurst(pr.def.x, pr.def.y, pr.def.z, 6, this.stage.sector.accentPrimaryHex, 6);
      }
    }

    // Update Pulse Blaster Projectiles (swept-Z check prevents tunneling past fast oncoming jets)
    for (const proj of this.projectiles) {
      if (!proj.active) continue;
      const prevProjZ = proj.z;
      proj.z += proj.vz * dt;
      proj.mesh.position.set(proj.x, proj.y, proj.z);
      if (proj.z < this.player.z - 85) {
        proj.active = false;
        proj.mesh.visible = false;
        continue;
      }

      const segMinZ = Math.min(prevProjZ, proj.z) - 1.8;
      const segMaxZ = Math.max(prevProjZ, proj.z) + 1.8;

      // Check collision with destructible Drones & Oncoming Jets
      for (const item of this.obstacleVisuals) {
        const obs = item.def;
        if (!obs.destructible || obs.destroyed) continue;
        const wx = getObstacleWorldX(obs, this.runTime);
        if (obs.z >= segMinZ && obs.z <= segMaxZ && Math.abs(proj.x - wx) < 1.35) {
          obs.destroyed = true;
          item.mesh.visible = false;
          proj.active = false;
          proj.mesh.visible = false;
          this.player.dronesDestroyed += 1;
          this.player.combo = Math.min(8, this.player.combo + 1);
          this.player.comboTimer = 4.0;
          const basePts = obs.kind === 'jet' ? 450 : 300;
          this.player.score += Math.round(basePts * computeEffectiveScoreMultiplier(this.player));
          this.hitstopTimer = 0.04;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
          arcadeAudio.playDroneDestroy();
          this.spawnBurst(wx, 1.0, obs.z, 20, this.stage.sector.hazardHex, 13);
          break;
        }
      }

      // Check collision with Sector Warden Boss
      if (proj.active && this.bossActive && !this.bossDefeated && this.bossVisual) {
        const bx = this.bossVisual.root.position.x;
        const bz = this.bossVisual.root.position.z;
        if (bz >= segMinZ && bz <= segMaxZ && Math.abs(proj.x - bx) < 3.0) {
          proj.active = false;
          proj.mesh.visible = false;
          this.bossHp = Math.max(0, this.bossHp - 1);
          this.spawnBurst(proj.x, 2.2, bz, 10, this.stage.sector.hazardHex, 9);
          arcadeAudio.playDroneDestroy();
          if (this.bossHp <= 0) {
            this.bossDefeated = true;
            this.bossActive = false;
            this.bossVisual.root.visible = false;
            for (const t of this.bossTelegraphs) {
              t.active = false;
              t.mesh.visible = false;
            }
            for (const b of this.bossBolts) {
              b.active = false;
              b.mesh.visible = false;
            }
            this.player.score += Math.round(1200 * computeEffectiveScoreMultiplier(this.player));
            this.hitstopTimer = 0.07;
            this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.9);
            this.spawnBurst(bx, 2.4, bz, 36, this.stage.sector.accentSecondaryHex, 16);
            this.showBanner('SECTOR WARDEN SHATTERED +1200', 2.0);
          }
        }
      }
    }

    // Update Sector Warden Boss encounter (every 10th stage)
    this.updateBossEncounter(dt);

    // Update Craft visual transform (squash/stretch, hover, banking, aura)
    this.craftScaleX = THREE.MathUtils.damp(this.craftScaleX, 1, 14, dt);
    this.craftScaleY = THREE.MathUtils.damp(this.craftScaleY, 1, 14, dt);
    this.craftScaleZ = THREE.MathUtils.damp(this.craftScaleZ, 1, 14, dt);
    this.craftRoll = THREE.MathUtils.damp(this.craftRoll, -this.player.vx * 0.045, 12, dt);

    const invulnBlink =
      this.player.invulnTimer > 0 && this.player.dashTimer <= 0
        ? Math.floor(this.elapsedTime * 18) % 2 === 0
        : true;
    this.craft.bodyGroup.visible = invulnBlink;
    this.craft.root.position.set(this.player.x, 0, this.player.z);
    this.craft.bodyGroup.position.y =
      0.42 + this.player.y + (this.player.grounded ? Math.sin(this.runTime * 9) * 0.03 : 0);
    this.craft.bodyGroup.rotation.z = this.craftRoll;
    this.craft.bodyGroup.rotation.x = this.player.vy * 0.022;
    this.craft.bodyGroup.scale.set(this.craftScaleX, this.craftScaleY, this.craftScaleZ);

    const shadowScale = Math.max(0.45, 1 - this.player.y * 0.14);
    this.craft.contactShadow.scale.setScalar(shadowScale);
    (this.craft.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.52 * shadowScale;

    const thrusterPulse =
      (this.player.powerUps.speedBoost > 0 || this.player.dashTimer > 0
        ? 1.65
        : this.player.powerUps.speedSlow > 0
          ? 0.55
          : 1.0) +
      Math.sin(this.elapsedTime * 45) * 0.15;
    this.craft.thrusterLeft.scale.set(1, 1, thrusterPulse);
    this.craft.thrusterRight.scale.set(1, 1, thrusterPulse);
    const plumeMat = this.craft.thrusterLeft.material as THREE.MeshBasicMaterial;
    plumeMat.color.setHex(
      this.player.powerUps.speedBoost > 0
        ? 0xfbbf24
        : this.player.powerUps.speedSlow > 0
          ? 0x818cf8
          : 0x38bdf8,
    );

    this.craft.aegisBubble.visible = this.player.powerUps.shieldAegis > 0;
    if (this.craft.aegisBubble.visible) {
      this.craft.aegisBubble.rotation.y += dt * 2.2;
      this.craft.aegisBubble.rotation.x += dt * 1.1;
    }
    this.craft.boostAura.visible = this.player.powerUps.speedBoost > 0 || this.player.padBoostTimer > 0;
    if (this.craft.boostAura.visible) {
      this.craft.boostAura.rotation.z += dt * 6;
    }

    // Update scrolling world & camera
    this.updateWorldScrolling(this.player.z);
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.4);
    this.applyCameraTransform(dt);

    // Check Finish Portal Victory
    if (this.player.z <= -this.stage.length) {
      this.finishRun(true);
      return;
    }

    // Throttle HUD React updates to ~10Hz so DOM layout never steals WebGL frame time
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }
  }

  private updateBossEncounter(dt: number): void {
    if (!this.stage.boss.enabled || !this.bossVisual || this.bossDefeated) return;

    if (!this.bossActive && this.player.z <= this.stage.boss.startZ && this.player.z > this.stage.boss.endZ) {
      this.bossActive = true;
      this.bossVisual.root.visible = true;
      this.showBanner('SECTOR WARDEN ENGAGED — FIRE [F] TO BREAK CORE', 2.4);
    }

    if (this.bossActive && this.player.z <= this.stage.boss.endZ) {
      this.bossActive = false;
      this.bossVisual.root.visible = false;
      for (const t of this.bossTelegraphs) {
        t.active = false;
        t.mesh.visible = false;
      }
      for (const b of this.bossBolts) {
        b.active = false;
        b.mesh.visible = false;
      }
      return;
    }

    if (!this.bossActive) return;

    // Position Warden hovering ahead of player
    const bossZ = this.player.z - 28;
    const bossX = Math.sin(this.runTime * 1.4) * 2.6;
    this.bossVisual.root.position.set(bossX, 2.35 + Math.sin(this.runTime * 2.8) * 0.25, bossZ);
    this.bossVisual.core.rotation.y += dt * 3;
    this.bossVisual.ring.rotation.z -= dt * 2.2;

    // Telegraph & barrage cycle
    this.bossAttackTimer -= dt;
    if (this.bossAttackTimer <= 0) {
      this.bossAttackTimer = this.stage.boss.attackInterval;
      // Telegraph 2 lanes (never all 5!)
      const laneA = Math.floor(Math.random() * 5);
      const laneB = (laneA + 2) % 5;
      const lanes = [laneA, laneB];
      for (let i = 0; i < lanes.length; i++) {
        const t = this.bossTelegraphs[i];
        t.active = true;
        t.lane = lanes[i];
        t.timer = this.stage.boss.telegraphDuration;
        t.mesh.visible = true;
      }
      arcadeAudio.playTelegraph();
    }

    for (const t of this.bossTelegraphs) {
      if (!t.active) continue;
      t.mesh.position.set(LANE_POSITIONS[t.lane], 0.04, this.player.z - 15);
      t.timer -= dt;
      if (t.timer <= 0) {
        t.active = false;
        t.mesh.visible = false;
        // Fire plasma orb down telegraphed lane
        const bolt = this.bossBolts.find((b) => !b.active);
        if (bolt) {
          bolt.active = true;
          bolt.lane = t.lane;
          bolt.x = LANE_POSITIONS[t.lane];
          bolt.y = 0.65;
          bolt.z = this.player.z - 26;
          bolt.vz = 14; // Moves toward player while player runs toward it
          bolt.mesh.position.set(bolt.x, bolt.y, bolt.z);
          bolt.mesh.visible = true;
        }
      }
    }

    for (const bolt of this.bossBolts) {
      if (!bolt.active) continue;
      bolt.z += bolt.vz * dt;
      bolt.mesh.position.set(bolt.x, bolt.y, bolt.z);
      if (bolt.z > this.player.z + 4) {
        bolt.active = false;
        bolt.mesh.visible = false;
        continue;
      }
      if (
        Math.abs(bolt.z - this.player.z) < 1.1 &&
        Math.abs(bolt.x - this.player.x) < 1.05 &&
        this.player.y < 1.3
      ) {
        bolt.active = false;
        bolt.mesh.visible = false;
        if (applyHazardDamage(this.player)) {
          arcadeAudio.playDamage();
          this.hitstopTimer = 0.05;
          this.hitFlashTimer = 0.14;
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.8);
          this.spawnBurst(this.player.x, 0.7, this.player.z, 18, 0xf43f5e, 11);
          if (this.player.shields <= 0) {
            this.pendingDefeatTimer = 0.45;
            return;
          }
        } else {
          arcadeAudio.playAegisAbsorb();
        }
      }
    }
  }

  private applyCameraTransform(dt: number): void {
    const isPortrait = this.camera.aspect < 0.85;
    const targetCamX = this.player.x * (isPortrait ? 0.52 : 0.62);
    const targetCamY = (isPortrait ? 3.55 : 3.05) + this.player.y * 0.48;
    const targetCamZ = this.player.z + (isPortrait ? 8.15 : 6.9);

    this.camPosX = THREE.MathUtils.damp(this.camPosX, targetCamX, 11, dt);
    this.camPosY = THREE.MathUtils.damp(this.camPosY, targetCamY, 10, dt);
    this.camPosZ = THREE.MathUtils.damp(this.camPosZ, targetCamZ, 20, dt);

    this.camLookX = THREE.MathUtils.damp(this.camLookX, this.player.x * 0.42, 12, dt);
    this.camLookY = THREE.MathUtils.damp(this.camLookY, 1.0 + this.player.y * 0.35, 10, dt);
    this.camLookZ = THREE.MathUtils.damp(this.camLookZ, this.player.z - 16, 20, dt);

    // Aspect-aware FOV + dynamic FOV kick on speed boost / dash / cryo slow
    const baseFov = this.computeBaseFov(this.camera.aspect);
    const targetFov =
      this.player.dashTimer > 0
        ? baseFov + 11
        : this.player.powerUps.speedBoost > 0 || this.player.padBoostTimer > 0
          ? baseFov + 8
          : this.player.powerUps.speedSlow > 0
            ? baseFov - 6
            : baseFov;
    this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 8, dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.05) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    // Decaying trauma^2 shake
    const shake = this.cameraTrauma * this.cameraTrauma;
    const shakeX = (Math.random() * 2 - 1) * 0.38 * shake;
    const shakeY = (Math.random() * 2 - 1) * 0.28 * shake;
    const shakeRoll = (Math.random() * 2 - 1) * 0.04 * shake;

    this.camera.position.set(this.camPosX + shakeX, this.camPosY + shakeY, this.camPosZ);
    this.camera.lookAt(this.camLookX, this.camLookY, this.camLookZ);
    this.camera.rotation.z += shakeRoll;
  }

  private finishRun(victory: boolean): void {
    this.emitHudSnapshot();
    const progressRatio = Math.min(1, Math.max(0, -this.player.z / this.stage.length));
    const finalScore = Math.round(
      this.player.score + (victory ? this.player.shields * 300 : 0),
    );
    const prevBest = this.bestScoreLookup(this.stage.stageNumber);
    const bestScore = Math.max(prevBest, finalScore);

    const stars = victory
      ? computeStarRating(
          this.player.shields,
          this.player.maxShields,
          this.player.prismsCollected,
          this.stage.prisms.length,
        )
      : 0;

    if (victory) {
      arcadeAudio.playVictory();
      // Immediately shift scene lighting into celebratory post-clear glow
      this.applyLightingProfile(
        getVictoryLighting(this.stage.stageNumber),
        this.stage.sector.fogDensity * 0.85,
      );
      this.spawnBurst(this.player.x, this.player.y + 1.2, this.player.z - 2, 28, 0x34d399, 14);
      this.updateParticles(0.016);
      this.renderer.render(this.scene, this.camera);
    } else {
      arcadeAudio.playDefeat();
    }

    const summary: RunSummary = {
      stageNumber: this.stage.stageNumber,
      stageName: this.stage.name,
      sectorName: this.stage.sector.name,
      victory,
      score: finalScore,
      bestScore,
      stars,
      clearTimeSec: Math.round(this.runTime * 10) / 10,
      progressPercent: Math.round(progressRatio * 100),
      shieldsRemaining: this.player.shields,
      damageTaken: this.player.damageTaken,
      prismsCollected: this.player.prismsCollected,
      totalPrisms: this.stage.prisms.length,
      dronesDestroyed: this.player.dronesDestroyed,
      bossDefeated: this.bossDefeated,
      bossHpRemainingPercent:
        this.stage.boss.enabled && this.stage.boss.maxHp > 0
          ? Math.round((this.bossHp / this.stage.boss.maxHp) * 100)
          : 0,
    };

    this.callbacks.onRunComplete(summary);
  }

  private emitHudSnapshot(): void {
    const progress = Math.min(1, Math.max(0, -this.player.z / this.stage.length));
    const speedMps = computeForwardSpeed(this.player, this.stage);
    this.callbacks.onHudUpdate({
      stageNumber: this.stage.stageNumber,
      stageName: this.stage.name,
      sectorName: this.stage.sector.name,
      sectorAccent: this.stage.sector.uiAccentCss,
      isBossStage: this.stage.isBossStage,
      shields: this.player.shields,
      maxShields: this.player.maxShields,
      score: Math.round(this.player.score),
      combo: this.player.combo,
      comboTimer: this.player.comboTimer,
      progress,
      speedKmh: Math.round(speedMps * 12),
      dashCooldownRatio: Math.min(1, Math.max(0, this.player.dashCooldown / 1.45)),
      blasterEnergy: Math.round(this.player.blasterEnergy),
      powerUps: { ...this.player.powerUps },
      bossHpRatio:
        this.bossActive && this.stage.boss.maxHp > 0 ? this.bossHp / this.stage.boss.maxHp : -1,
      bossActive: this.bossActive,
      prismsCollected: this.player.prismsCollected,
      totalPrisms: this.stage.prisms.length,
      dronesDestroyed: this.player.dronesDestroyed,
      craftXRatio: Math.max(-1, Math.min(1, this.player.x / PLAYER_MAX_X)),
      bannerText: this.bannerText,
    });
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    window.removeEventListener('pointermove', this.handleCanvasPointerMove);
    window.removeEventListener('pointerup', this.handleCanvasPointerUp);
    window.removeEventListener('pointercancel', this.handleCanvasPointerUp);
    this.resizeObserver?.disconnect();

    this.deckMap?.dispose();
    this.deckBump?.dispose();
    this.skylineMap?.dispose();
    this.skylineEmissiveMap?.dispose();
    this.shadowTexture.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
