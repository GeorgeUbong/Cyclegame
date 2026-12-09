import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createMongooseBMX } from './world/bike.js';
import { createBMXRider } from './world/character.js';
import { setupCameraControls } from './mechanics/orbitControls.js';
import { createSteppeEnvironment } from './world/environment.js';

// --- 0. FULL-SCREEN VIEWPORT LOCK ---
document.documentElement.style.margin = '0';
document.documentElement.style.padding = '0';
document.documentElement.style.width = '100%';
document.documentElement.style.height = '100%';
document.documentElement.style.overflow = 'hidden';

document.body.style.margin = '0';
document.body.style.padding = '0';
document.body.style.width = '100vw';
document.body.style.height = '100vh';
document.body.style.overflow = 'hidden';

// --- 1. SCENE, CAMERA & RENDERER ---
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  48,
  window.innerWidth / window.innerHeight,
  0.05,
  140
);

camera.position.set(1.55, 0.92, -1.55);

const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.style.display = 'block';
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.top = '0';
renderer.domElement.style.left = '0';
renderer.domElement.style.zIndex = '0';

document.body.appendChild(renderer.domElement);

// --- 2. STEPPE ENVIRONMENT ---

const gridSizeX = 64;
const gridSizeZ = 64;
const elementSize = 0.45;

const terrainWidth = (gridSizeX - 1) * elementSize;
const terrainDepth = (gridSizeZ - 1) * elementSize;

// Road configuration
const trackOffsetX = 0;
const trackWidth = 2.5;

const env = createSteppeEnvironment(scene, {
  terrainWidth: terrainWidth * 2.4,
  terrainDepth: terrainDepth * 2.4,
  trackOffsetX,
  trackWidth,
  grassCount: 2400,
  treeCount: 160,
});

// --- 3. ORBIT CONTROLS & RIGHT-HAND CONTROL PANEL ---

const cameraRig = setupCameraControls(
  camera,
  renderer.domElement
);

let isRiding = false;
let isRiderVisible = true;
let speedMultiplier = 1.0;

// Smooth Velocity Simulation State
const BASE_MAX_SPEED = 2.6;
const ACCEL_RATE = 3.2; // m/s^2 ramp-up when starting
const DECEL_RATE = 4.4; // m/s^2 smooth coast/braking when stopping
const STARTING_VELOCITY = 0.45;
let currentVelocity = 0.0;

// Suspension Load Tester State (0 to 60 kg)
const MAX_LOAD_KG = 60;
let currentLoadKg = 0;
let isDraggingLoad = false;
let loadReleaseVelocity = 0;
let updateLoadBarVisuals = () => {};

const bikeAudio = new Audio('/bike_fx.mp3');
bikeAudio.loop = true;
bikeAudio.volume = 0;
bikeAudio.playbackRate = speedMultiplier;

function createRightSideControls() {
  const wrapper = document.createElement('div');
  Object.assign(wrapper.style, {
    position: 'fixed',
    right: '24px',
    top: '50%',
    transform: 'translateY(-50%)',
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: '12px',
    zIndex: '100',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    color: '#ffffff',
    userSelect: 'none',
  });

  // --- A. VERTICAL SUSPENSION LOAD TESTER PANEL ---
  const loadPanel = document.createElement('div');
  Object.assign(loadPanel.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    padding: '14px 12px',
    backgroundColor: 'rgba(20, 22, 24, 0.78)',
    backdropFilter: 'blur(10px)',
    borderRadius: '16px',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.25)',
    width: '68px',
  });

  const loadTitle = document.createElement('div');
  loadTitle.textContent = 'LOAD';
  Object.assign(loadTitle.style, {
    fontSize: '10px',
    fontWeight: '700',
    letterSpacing: '0.8px',
    color: 'rgba(255, 255, 255, 0.65)',
  });

  const loadValueDisplay = document.createElement('div');
  loadValueDisplay.textContent = '0 kg';
  Object.assign(loadValueDisplay.style, {
    fontSize: '12px',
    fontWeight: '800',
    color: '#ff7733',
    fontVariantNumeric: 'tabular-nums',
  });

  const trackOuter = document.createElement('div');
  Object.assign(trackOuter.style, {
    position: 'relative',
    width: '22px',
    height: '132px',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: '999px',
    border: '1px solid rgba(255, 255, 255, 0.18)',
    cursor: 'ns-resize',
    overflow: 'hidden',
    touchAction: 'none',
  });

  const trackFill = document.createElement('div');
  Object.assign(trackFill.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '100%',
    height: '0%',
    background: 'linear-gradient(180deg, #ff5200 0%, #ff944d 100%)',
    borderRadius: '999px',
    pointerEvents: 'none',
  });

  const trackThumb = document.createElement('div');
  Object.assign(trackThumb.style, {
    position: 'absolute',
    top: '0%',
    left: '50%',
    transform: 'translate(-50%, 0%)',
    width: '18px',
    height: '18px',
    backgroundColor: '#ffffff',
    borderRadius: '50%',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
    pointerEvents: 'none',
  });

  trackOuter.appendChild(trackFill);
  trackOuter.appendChild(trackThumb);

  const loadHint = document.createElement('div');
  loadHint.textContent = 'Pull ↓';
  Object.assign(loadHint.style, {
    fontSize: '10px',
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.5)',
  });

  loadPanel.appendChild(loadTitle);
  loadPanel.appendChild(loadValueDisplay);
  loadPanel.appendChild(trackOuter);
  loadPanel.appendChild(loadHint);

  updateLoadBarVisuals = (kg) => {
    const ratio = THREE.MathUtils.clamp(kg / MAX_LOAD_KG, 0, 1);
    const pct = ratio * 100;
    trackFill.style.height = `${pct}%`;
    const maxOffsetPx = 132 - 18;
    trackThumb.style.top = `${ratio * maxOffsetPx}px`;
    loadValueDisplay.textContent = `${Math.round(kg)} kg`;
  };

  function setLoadFromPointer(clientY) {
    const rect = trackOuter.getBoundingClientRect();
    const ratio = THREE.MathUtils.clamp((clientY - rect.top) / rect.height, 0, 1);
    currentLoadKg = ratio * MAX_LOAD_KG;
    loadReleaseVelocity = 0;
    updateLoadBarVisuals(currentLoadKg);
  }

  trackOuter.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    isDraggingLoad = true;
    setLoadFromPointer(e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDraggingLoad) return;
    setLoadFromPointer(e.clientY);
  });

  window.addEventListener('pointerup', () => {
    if (isDraggingLoad) {
      isDraggingLoad = false;
    }
  });

  // --- B. MAIN RIDE & SPEED CONTROL PANEL ---
  const panel = document.createElement('div');

  Object.assign(panel.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '16px',
    backgroundColor: 'rgba(20, 22, 24, 0.78)',
    backdropFilter: 'blur(10px)',
    borderRadius: '16px',
    border: '1px solid rgba(255, 255, 255, 0.14)',
    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.25)',
    minWidth: '172px',
  });

  // Start / Stop Riding Button
  const rideBtn = document.createElement('button');

  rideBtn.textContent = 'Start Riding';

  Object.assign(rideBtn.style, {
    padding: '11px 16px',
    fontSize: '13px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    color: '#ffffff',
    backgroundColor: '#ff5200',
    border: 'none',
    borderRadius: '10px',
    cursor: 'pointer',
    boxShadow: '0 6px 16px rgba(255, 82, 0, 0.35)',
    transition: 'all 0.2s ease',
  });

  rideBtn.addEventListener('click', () => {
    isRiding = !isRiding;

    if (isRiding) {
      currentVelocity = Math.max(currentVelocity, STARTING_VELOCITY);
    }

    rideBtn.textContent = isRiding
      ? 'Stop Riding'
      : 'Start Riding';

    rideBtn.style.backgroundColor = isRiding
      ? '#d9381e'
      : '#ff5200';

    if (isRiding && bikeAudio.paused) {
      bikeAudio.play().catch((error) => {
        console.error('Could not play /bike_fx.mp3:', error);
      });
    }
  });

  // Hide / Show Rider Toggle Button
  const riderToggleBtn = document.createElement('button');
  riderToggleBtn.textContent = 'Hide Rider';
  Object.assign(riderToggleBtn.style, {
    padding: '9px 14px',
    fontSize: '12px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    color: '#ffffff',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '10px',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  });

  riderToggleBtn.addEventListener('click', () => {
    isRiderVisible = !isRiderVisible;
    rider.riderGroup.visible = isRiderVisible;

    riderToggleBtn.textContent = isRiderVisible ? 'Hide Rider' : 'Show Rider';
    riderToggleBtn.style.backgroundColor = isRiderVisible
      ? 'rgba(255, 255, 255, 0.12)'
      : 'rgba(255, 82, 0, 0.25)';
    riderToggleBtn.style.borderColor = isRiderVisible
      ? 'rgba(255, 255, 255, 0.2)'
      : '#ff7733';
  });

  // Speed Section Label
  const speedLabel = document.createElement('div');

  speedLabel.textContent = 'ANIMATION SPEED';

  Object.assign(speedLabel.style, {
    fontSize: '10px',
    fontWeight: '700',
    letterSpacing: '0.8px',
    color: 'rgba(255, 255, 255, 0.65)',
    marginTop: '4px',
  });

  // Speed Multiplier Grid
  const speedGrid = document.createElement('div');

  Object.assign(speedGrid.style, {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px',
  });

  const speeds = [0.5, 1, 1.5, 2];
  const speedButtons = new Map();

  function updateSpeedButtonStyles() {
    speedButtons.forEach((btn, val) => {
      const active = val === speedMultiplier;

      btn.style.backgroundColor = active
        ? '#ff5200'
        : 'rgba(255, 255, 255, 0.1)';

      btn.style.color = active
        ? '#ffffff'
        : 'rgba(255, 255, 255, 0.85)';

      btn.style.border = active
        ? '1px solid #ff7733'
        : '1px solid rgba(255, 255, 255, 0.12)';
    });
  }

  speeds.forEach((mult) => {
    const btn = document.createElement('button');

    btn.textContent = `${mult}x`;

    Object.assign(btn.style, {
      padding: '8px 0',
      fontSize: '12px',
      fontWeight: '700',
      borderRadius: '8px',
      cursor: 'pointer',
      transition: 'all 0.15s ease',
    });

    btn.addEventListener('click', () => {
      speedMultiplier = mult;
      updateSpeedButtonStyles();
    });

    speedButtons.set(mult, btn);
    speedGrid.appendChild(btn);
  });

  updateSpeedButtonStyles();

  // Bike frame color selector
  const colorLabel = document.createElement('div');
  colorLabel.textContent = 'BIKE COLOR';
  Object.assign(colorLabel.style, {
    fontSize: '10px',
    fontWeight: '700',
    letterSpacing: '0.8px',
    color: 'rgba(255, 255, 255, 0.65)',
    marginTop: '4px',
  });

  const colorGrid = document.createElement('div');
  Object.assign(colorGrid.style, {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '6px',
  });

  const bikeColors = [
    { name: 'Orange', value: '#ff5a00' },
    { name: 'Blue', value: '#1677ff' },
    { name: 'White', value: '#f2f2f2' },
  ];
  const colorButtons = new Map();

  let selectedBikeColor = bikeColors[0].value;

  function updateColorButtonStyles() {
    colorButtons.forEach((btn, color) => {
      const active = color === selectedBikeColor;
      btn.style.border = active
        ? '2px solid #ffffff'
        : '2px solid rgba(255, 255, 255, 0.28)';
      btn.style.boxShadow = active
        ? '0 0 0 2px rgba(255, 82, 0, 0.8)'
        : 'none';
    });
  }

  bikeColors.forEach(({ name, value }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = name;
    btn.setAttribute('aria-label', `${name} bike frame`);
    Object.assign(btn.style, {
      width: '32px',
      height: '32px',
      padding: '0',
      backgroundColor: value,
      borderRadius: '50%',
      cursor: 'pointer',
      transition: 'box-shadow 0.15s ease, border 0.15s ease',
    });
    btn.addEventListener('click', () => {
      selectedBikeColor = value;
      bmx.setFrameColor(value);
      updateColorButtonStyles();
    });
    colorButtons.set(value, btn);
    colorGrid.appendChild(btn);
  });

  updateColorButtonStyles();

  // Camera Hint Footer
  const hint = document.createElement('div');

  hint.innerHTML = 'Drag: Orbit<br/>Scroll: Zoom';

  Object.assign(hint.style, {
    fontSize: '11px',
    lineHeight: '1.45',
    color: 'rgba(255, 255, 255, 0.6)',
    borderTop: '1px solid rgba(255, 255, 255, 0.12)',
    paddingTop: '10px',
    marginTop: '2px',
  });

  panel.appendChild(rideBtn);
  panel.appendChild(riderToggleBtn);
  panel.appendChild(speedLabel);
  panel.appendChild(speedGrid);
  panel.appendChild(colorLabel);
  panel.appendChild(colorGrid);
  panel.appendChild(hint);

  wrapper.appendChild(loadPanel);
  wrapper.appendChild(panel);
  document.body.appendChild(wrapper);
}

createRightSideControls();

// --- 4. CANNON-ES PHYSICS WORLD ---

const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -9.82, 0),
});

world.broadphase = new CANNON.SAPBroadphase(world);
world.defaultContactMaterial.friction = 0.8;

// --- 5. DYNAMIC SCROLLING TERRAIN ---

const halfWidthX = terrainWidth / 2;
const halfWidthZ = terrainDepth / 2;

const heightMatrix = Array.from(
  { length: gridSizeX },
  () => new Array(gridSizeZ).fill(0)
);

// --- 5A. LOAD ROAD HEIGHTMAP ---

let heightmapData = null;
let heightmapReady = false;

const heightmapImage = new Image();

heightmapImage.src = '/road_heightmap.png';

heightmapImage.onload = () => {
  const canvas = document.createElement('canvas');

  canvas.width = heightmapImage.naturalWidth;
  canvas.height = heightmapImage.naturalHeight;

  const context = canvas.getContext('2d', {
    willReadFrequently: true
  });

  context.drawImage(heightmapImage, 0, 0);

  heightmapData = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );

  heightmapReady = true;

  console.info('Road heightmap loaded successfully.');
};

heightmapImage.onerror = () => {
  console.error(
    'Could not load /road_heightmap.png. ' +
    'Check that the image is inside your public/ folder.'
  );
};

// --- 5B. READ HEIGHTMAP PIXELS ---

function readHeightmapPixel(x, y) {
  const width = heightmapData.width;
  const index = (y * width + x) * 4;

  return heightmapData.data[index];
}

// --- 5C. SAMPLE ROAD ELEVATION ---

function sampleRoadHeight(worldX, worldZ) {
  if (!heightmapReady || !heightmapData) {
    return 0;
  }

  const localX = worldX - trackOffsetX;

  const distanceFromRoadCenter = Math.abs(localX);
  const roadHalfWidth = trackWidth / 2;

  if (distanceFromRoadCenter >= roadHalfWidth) {
    return 0;
  }

  const u = THREE.MathUtils.clamp(
    localX / trackWidth + 0.5,
    0,
    1
  );

  const wrappedZ = THREE.MathUtils.euclideanModulo(
    worldZ + halfWidthZ,
    terrainDepth
  );

  const v = wrappedZ / terrainDepth;

  const pixelX = u * (heightmapData.width - 1);
  const pixelY = v * (heightmapData.height - 1);

  const x0 = Math.floor(pixelX);
  const y0 = Math.floor(pixelY);

  const x1 = Math.min(
    x0 + 1,
    heightmapData.width - 1
  );

  const y1 = Math.min(
    y0 + 1,
    heightmapData.height - 1
  );

  const tx = pixelX - x0;
  const ty = pixelY - y0;

  const top = THREE.MathUtils.lerp(
    readHeightmapPixel(x0, y0),
    readHeightmapPixel(x1, y0),
    tx
  );

  const bottom = THREE.MathUtils.lerp(
    readHeightmapPixel(x0, y1),
    readHeightmapPixel(x1, y1),
    tx
  );

  const grayscale = THREE.MathUtils.lerp(
    top,
    bottom,
    ty
  );

  const HEIGHT_SCALE = 0.0025;

  const elevation = (grayscale - 128) * HEIGHT_SCALE;

  const edgeFade = 1 - THREE.MathUtils.smoothstep(
    distanceFromRoadCenter,
    roadHalfWidth - 0.18,
    roadHalfWidth
  );

  return elevation * edgeFade;
}

// --- 5D. MAIN TERRAIN ELEVATION FUNCTION ---

function sampleElevation(worldX, worldZ, blendFactor) {
  if (blendFactor <= 0.001) {
    return 0;
  }

  return sampleRoadHeight(worldX, worldZ) * blendFactor;
}

// --- 5E. CANNON PHYSICS HEIGHTFIELD ---

const hfShape = new CANNON.Heightfield(
  heightMatrix,
  { elementSize }
);

const hfBody = new CANNON.Body({
  mass: 0
});

hfBody.addShape(hfShape);

hfBody.quaternion.setFromEuler(
  -Math.PI / 2,
  0,
  0
);

hfBody.position.set(
  -halfWidthX,
  0,
  halfWidthZ
);

world.addBody(hfBody);

// --- 5F. VISUAL TERRAIN MESH ---

const terrainGeo = new THREE.PlaneGeometry(
  terrainWidth,
  terrainDepth,
  gridSizeX - 1,
  gridSizeZ - 1
);

terrainGeo.rotateX(-Math.PI / 2);

env.applySteppeVertexColors(terrainGeo, 0);

const terrainMesh = new THREE.Mesh(
  terrainGeo,
  env.groundMaterial
);

terrainMesh.receiveShadow = true;

scene.add(terrainMesh);

const vertexCount = terrainGeo.attributes.position.count;

// --- 5G. UPDATE VISUAL AND PHYSICS TERRAIN ---

function updateScrollingTerrain(scrollZ, roughnessBlend) {
  const posAttr = terrainGeo.attributes.position;

  for (let idx = 0; idx < vertexCount; idx++) {
    const vx = posAttr.getX(idx);
    const vz = posAttr.getZ(idx);

    const gx = Math.round(
      (vx + halfWidthX) / elementSize
    );

    const gz = Math.round(
      (halfWidthZ - vz) / elementSize
    );

    const vy = sampleElevation(
      vx,
      vz - scrollZ,
      roughnessBlend
    );

    posAttr.setY(idx, vy);

    if (
      gx >= 0 &&
      gx < gridSizeX &&
      gz >= 0 &&
      gz < gridSizeZ
    ) {
      heightMatrix[gx][gz] = vy;
    }
  }

  posAttr.needsUpdate = true;

  terrainGeo.computeVertexNormals();

  env.applySteppeVertexColors(
    terrainGeo,
    scrollZ
  );

  hfShape.update();
}

// --- 6. BMX VEHICLE, RIDER & SUSPENSION SETUP ---

const bmx = createMongooseBMX();
const rider = createBMXRider();
bmx.rootGroup.add(rider.riderGroup);

scene.add(bmx.rootGroup);
scene.add(bmx.frontWheelMesh);
scene.add(bmx.rearWheelMesh);

const chassisBody = new CANNON.Body({
  mass: 24,
  position: new CANNON.Vec3(0, 0.45, 0),
  linearDamping: 0.15,
  angularDamping: 0.85,
});

chassisBody.addShape(
  new CANNON.Box(
    new CANNON.Vec3(0.12, 0.22, 0.48)
  ),
  new CANNON.Vec3(0, 0.18, 0)
);

chassisBody.angularFactor.set(0.05, 0.05, 0.05);

// --- 6A. RAYCAST VEHICLE ---

const vehicle = new CANNON.RaycastVehicle({
  chassisBody,
  indexRightAxis: 0,
  indexUpAxis: 1,
  indexForwardAxis: 2,
});

const restLength = 0.14;

const wheelOptions = {
  radius: bmx.wheelRadius,

  directionLocal: new CANNON.Vec3(0, -1, 0),

  suspensionStiffness: 44,
  suspensionRestLength: restLength,

  frictionSlip: 2.5,

  dampingRelaxation: 2.4,
  dampingCompression: 4.2,

  maxSuspensionForce: 12000,
  rollInfluence: 0.01,

  axleLocal: new CANNON.Vec3(1, 0, 0),

  chassisConnectionPointLocal: new CANNON.Vec3(0, 0, 0),

  maxSuspensionTravel: 0.16,

  customSlidingRotationalSpeed: -30,
  useCustomSlidingRotationalSpeed: true,
};

// Front Wheel
wheelOptions.chassisConnectionPointLocal.set(
  0,
  0.14,
  -0.56
);

vehicle.addWheel(wheelOptions);

// Rear Wheel
wheelOptions.chassisConnectionPointLocal.set(
  0,
  0.14,
  0.48
);

vehicle.addWheel(wheelOptions);

vehicle.addToWorld(world);

// --- 7. ANIMATION LOOP ---

const clock = new THREE.Clock();

let terrainScrollZ = 0;
let roughnessBlend = 0;
let wheelSpinAngle = 0;
let crankAngle = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  // Spring-back return for the vertical suspension load bar when released
  if (!isDraggingLoad && (currentLoadKg > 0.01 || Math.abs(loadReleaseVelocity) > 0.01)) {
    const springStiffness = 220;
    const damping = 18;
    const accel = -springStiffness * currentLoadKg - damping * loadReleaseVelocity;
    loadReleaseVelocity += accel * dt;
    currentLoadKg += loadReleaseVelocity * dt;

    if (currentLoadKg <= 0) {
      currentLoadKg = 0;
      loadReleaseVelocity = 0;
    }
    updateLoadBarVisuals(currentLoadKg);
  }

  // --- SMOOTH VELOCITY ACCELERATION & DECELERATION ---
  const targetVelocity = isRiding ? BASE_MAX_SPEED * speedMultiplier : 0.0;
  const prevVelocity = currentVelocity;

  if (currentVelocity < targetVelocity) {
    // Smooth acceleration ramp-up
    currentVelocity = Math.min(targetVelocity, currentVelocity + ACCEL_RATE * dt);
  } else if (currentVelocity > targetVelocity) {
    // Smooth braking/coasting deceleration down to 0
    currentVelocity = Math.max(targetVelocity, currentVelocity - DECEL_RATE * dt);
  }

  // Longitudinal acceleration (positive = accelerating, negative = braking)
  const longitudinalAccel = dt > 0 ? (currentVelocity - prevVelocity) / dt : 0;

  // Normalized speed factor (0 when stopped -> 1 at 1x cruise speed)
  const motionFactor = THREE.MathUtils.clamp(currentVelocity / BASE_MAX_SPEED, 0, 1);

  // Unlock pitch smoothly as velocity builds; re-stabilize upright as bike comes to rest
  if (currentVelocity > 0.05) {
    chassisBody.angularFactor.set(1, 0.1, 0.08);
  } else {
    chassisBody.angularFactor.set(0.05, 0.05, 0.05);
    chassisBody.angularVelocity.set(0, 0, 0);
  }

  // Sync audio volume & playback pitch with real-time velocity
  if (!bikeAudio.paused) {
    if (currentVelocity <= 0.01 && !isRiding) {
      bikeAudio.pause();
      bikeAudio.currentTime = 0;
      bikeAudio.volume = 0;
    } else {
      bikeAudio.volume = THREE.MathUtils.clamp(motionFactor, 0, 1);
      bikeAudio.playbackRate = THREE.MathUtils.clamp(
        0.55 + (currentVelocity / BASE_MAX_SPEED) * 0.45,
        0.5,
        2.0
      );
    }
  }

  // Terrain displacement scales smoothly with velocity so bumps never pop in/out
  roughnessBlend = THREE.MathUtils.lerp(
    roughnessBlend,
    motionFactor,
    dt * 4.0
  );

  terrainScrollZ += currentVelocity * dt;

  // Update visual terrain and physics terrain.
  updateScrollingTerrain(
    terrainScrollZ,
    roughnessBlend
  );

  // Update steppe environment and grass.
  env.updateEnvironment(
    terrainScrollZ,
    (x, z) =>
      sampleElevation(
        x,
        z - terrainScrollZ,
        roughnessBlend
      )
  );

  // Keep BMX centered.
  chassisBody.position.x = THREE.MathUtils.lerp(
    chassisBody.position.x,
    0,
    0.25
  );

  chassisBody.position.z = THREE.MathUtils.lerp(
    chassisBody.position.z,
    0,
    0.25
  );

  chassisBody.velocity.x = 0;
  chassisBody.velocity.z = 0;

  // Apply real-time downward rider weight force (F = m * g)
  if (currentLoadKg > 0) {
    chassisBody.wakeUp();
    chassisBody.force.y -= currentLoadKg * 9.82;
  }

  // Subtle inertial pitch reaction (squats slightly on launch, dives slightly when braking)
  if (Math.abs(longitudinalAccel) > 0.1 && currentVelocity > 0.05) {
    chassisBody.wakeUp();
    chassisBody.torque.x += longitudinalAccel * 1.4;
  }

  // Chassis rotation.
  if (currentVelocity <= 0.05) {
    chassisBody.quaternion.slerp(
      new CANNON.Quaternion(0, 0, 0, 1),
      0.12,
      chassisBody.quaternion
    );
  } else {
    const carveAngle =
      Math.sin(terrainScrollZ * 0.45) * 0.09 * motionFactor;

    chassisBody.quaternion.z = THREE.MathUtils.lerp(
      chassisBody.quaternion.z,
      carveAngle * 0.4,
      0.1
    );
  }

  // Step physics.
  world.step(1 / 60, dt, 3);

  // --- SYNC CHASSIS MESH ---

  bmx.rootGroup.position.copy(
    chassisBody.position
  );

  bmx.rootGroup.quaternion.copy(
    chassisBody.quaternion
  );

  // --- WHEEL ROTATION ---

  const wheelAngularStep =
    (currentVelocity * dt) / bmx.wheelRadius;

  wheelSpinAngle -= wheelAngularStep;
  crankAngle -= wheelAngularStep * 0.55;

  // Front Wheel
  vehicle.updateWheelTransform(0);

  const frontT = vehicle.wheelInfos[0].worldTransform;

  bmx.frontWheelMesh.position.copy(
    frontT.position
  );

  bmx.frontWheelMesh.quaternion.copy(
    chassisBody.quaternion
  );

  bmx.frontWheelMesh.rotateX(wheelSpinAngle);

  // Rear Wheel
  vehicle.updateWheelTransform(1);

  const rearT = vehicle.wheelInfos[1].worldTransform;

  bmx.rearWheelMesh.position.copy(
    rearT.position
  );

  bmx.rearWheelMesh.quaternion.copy(
    chassisBody.quaternion
  );

  bmx.rearWheelMesh.rotateX(wheelSpinAngle);

  // --- SUSPENSION COMPRESSION ---

  const frontCompression = Math.max(
    0,
    restLength - vehicle.wheelInfos[0].suspensionLength
  );

  const rearCompression = Math.max(
    0,
    restLength - vehicle.wheelInfos[1].suspensionLength
  );

  // Steering and leaning scaled by current velocity
  const microSteer = Math.sin(terrainScrollZ * 0.7) * 0.06 * motionFactor;
  const leanAngle = Math.sin(terrainScrollZ * 0.45) * 0.08 * motionFactor;

  bmx.updateRig({
    steerAngle: microSteer,

    frontCompression,
    rearCompression,

    wheelSpinDelta: -wheelAngularStep,

    leanAngle,
  });

  // Update Rider IK & Pedaling Pose
  if (isRiderVisible) {
    rider.updateRider({
      crankAngle,
      steerAngle: microSteer,
      frontCompression,
      rearCompression,
      motionFactor,
      chassisHeight: chassisBody.position.y,
      dt,
    });
  }

  // Update camera.
  cameraRig.update(bmx.rootGroup.position);

  // Render.
  renderer.render(scene, camera);
}

animate();

// --- 8. WINDOW RESIZE ---

window.addEventListener('resize', () => {
  camera.aspect =
    window.innerWidth / window.innerHeight;

  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );
});