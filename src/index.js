import * as THREE from 'three';
import { createMongooseBMX } from './world/bike.js';
import { createBMXRider } from './world/character.js';
import { createSteppeEnvironment } from './world/environment.js';

const app = document.getElementById('app');

// --- 1. LIVE 3D BACKGROUND PREVIEW ---
function createBackgroundShowcase() {
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / window.innerHeight,
    0.05,
    140
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.style.display = 'block';
  app.appendChild(renderer.domElement);

  // Steppe terrain & ground
  const gridSize = 48;
  const elementSize = 0.5;
  const terrainSize = (gridSize - 1) * elementSize;

  const env = createSteppeEnvironment(scene, {
    terrainWidth: terrainSize * 2.4,
    terrainDepth: terrainSize * 2.4,
    trackOffsetX: 0,
    trackWidth: 2.5,
    grassCount: 1600,
    treeCount: 120,
  });

  const terrainGeo = new THREE.PlaneGeometry(
    terrainSize,
    terrainSize,
    gridSize - 1,
    gridSize - 1
  );
  terrainGeo.rotateX(-Math.PI / 2);
  env.applySteppeVertexColors(terrainGeo, 0);

  const terrainMesh = new THREE.Mesh(terrainGeo, env.groundMaterial);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Mount BMX + Rider
  const bmx = createMongooseBMX();
  const rider = createBMXRider();
  bmx.rootGroup.add(rider.riderGroup);
  bmx.rootGroup.position.set(0, 0.41, 0);

  scene.add(bmx.rootGroup);
  scene.add(bmx.frontWheelMesh);
  scene.add(bmx.rearWheelMesh);

  let animId = null;
  let scrollZ = 0;
  let wheelSpin = 0;
  let crankAngle = 0;
  let camAngle = 0.72;
  const clock = new THREE.Clock();

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  function animate() {
    animId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    // Gentle scenic cruise speed
    const cruiseSpeed = 1.9;
    scrollZ += cruiseSpeed * dt;

    env.applySteppeVertexColors(terrainGeo, scrollZ);
    env.updateEnvironment(scrollZ, () => 0);

    // Subtle suspension breathing & wheel roll
    const frontComp = (Math.sin(scrollZ * 2.2) * 0.5 + 0.5) * 0.025;
    const rearComp = (Math.cos(scrollZ * 2.0) * 0.5 + 0.5) * 0.028;
    const bodyY = 0.41 - (frontComp + rearComp) * 0.35;

    bmx.rootGroup.position.y = bodyY;
    bmx.rootGroup.rotation.z = Math.sin(scrollZ * 0.45) * 0.03;

    const wheelStep = (cruiseSpeed * dt) / bmx.wheelRadius;
    wheelSpin -= wheelStep;
    crankAngle -= wheelStep * 0.55;

    bmx.frontWheelMesh.position.set(0, bmx.wheelRadius, -0.56);
    bmx.frontWheelMesh.rotation.set(wheelSpin, 0, 0);

    bmx.rearWheelMesh.position.set(0, bmx.wheelRadius, 0.48);
    bmx.rearWheelMesh.rotation.set(wheelSpin, 0, 0);

    const steer = Math.sin(scrollZ * 0.6) * 0.04;
    bmx.updateRig({
      steerAngle: steer,
      frontCompression: frontComp,
      rearCompression: rearComp,
      wheelSpinDelta: -wheelStep,
      leanAngle: Math.sin(scrollZ * 0.45) * 0.05,
    });

    rider.updateRider({
      crankAngle,
      steerAngle: steer,
      frontCompression: frontComp,
      rearCompression: rearComp,
      motionFactor: 0.75,
      chassisHeight: bodyY,
      dt,
    });

    // Slow cinematic camera drift around the rider
    camAngle += dt * 0.14;
    camera.position.set(
      Math.sin(camAngle) * 2.15,
      0.95,
      -Math.cos(camAngle) * 2.15
    );
    camera.lookAt(0, 0.46, 0);

    renderer.render(scene, camera);
  }

  animate();

  // Cleanup method before loading Game or Simulation
  return function destroyShowcase() {
    cancelAnimationFrame(animId);
    window.removeEventListener('resize', onResize);
    renderer.dispose();
    renderer.domElement.remove();
  };
}

// --- 2. OVERLAY UI ("PLAY GAME" & "TRY SIMULATION") ---
function createStartOverlay(destroyShowcase) {
  const overlay = document.createElement('div');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '48px 24px',
    background:
      'linear-gradient(180deg, rgba(12,14,18,0.48) 0%, rgba(12,14,18,0.18) 50%, rgba(12,14,18,0.68) 100%)',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    color: '#ffffff',
    zIndex: '10',
    transition: 'opacity 0.35s ease',
    userSelect: 'none',
  });

  // Top Title Block
  const header = document.createElement('div');
  Object.assign(header.style, {
    textAlign: 'center',
    marginTop: '12px',
  });

  const subtitle = document.createElement('div');
  subtitle.textContent = 'MONGOOSE LEGION SERIES';
  Object.assign(subtitle.style, {
    fontSize: '12px',
    fontWeight: '800',
    letterSpacing: '2.5px',
    color: '#ff6a26',
    textShadow: '0 2px 10px rgba(0, 0, 0, 0.5)',
    marginBottom: '6px',
  });

  const title = document.createElement('h1');
  title.textContent = 'MOUNTAIN BIKER';
  Object.assign(title.style, {
    margin: '0',
    fontSize: 'clamp(34px, 5vw, 56px)',
    fontWeight: '900',
    letterSpacing: '1.5px',
    textShadow: '0 6px 24px rgba(0, 0, 0, 0.55)',
  });

  header.appendChild(subtitle);
  header.appendChild(title);

  // Center / Bottom Action Buttons
  const buttonRow = document.createElement('div');
  Object.assign(buttonRow.style, {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: '18px',
    marginBottom: '28px',
  });

  function makeMenuButton(label, isPrimary) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    Object.assign(btn.style, {
      minWidth: '210px',
      padding: '16px 32px',
      fontSize: '15px',
      fontWeight: '800',
      letterSpacing: '1px',
      textTransform: 'uppercase',
      color: '#ffffff',
      backgroundColor: isPrimary ? '#ff5200' : 'rgba(20, 22, 26, 0.78)',
      backdropFilter: 'blur(12px)',
      border: isPrimary
        ? '1px solid #ff7a3d'
        : '1px solid rgba(255, 255, 255, 0.25)',
      borderRadius: '14px',
      cursor: 'pointer',
      boxShadow: isPrimary
        ? '0 12px 30px rgba(255, 82, 0, 0.45)'
        : '0 12px 30px rgba(0, 0, 0, 0.4)',
      transition: 'transform 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease',
    });

    btn.addEventListener('mouseenter', () => {
      btn.style.transform = 'translateY(-3px)';
      btn.style.backgroundColor = isPrimary ? '#ff671f' : 'rgba(36, 40, 48, 0.92)';
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'translateY(0)';
      btn.style.backgroundColor = isPrimary ? '#ff5200' : 'rgba(20, 22, 26, 0.78)';
    });

    return btn;
  }

  const enterGameBtn = makeMenuButton('Enter Game', true);
  const enterSimBtn = makeMenuButton('Enter Sim', false);

  function transitionTo(mode) {
    enterGameBtn.disabled = true;
    enterSimBtn.disabled = true;
    overlay.style.opacity = '0';
    overlay.style.pointerEvents = 'none';

    setTimeout(() => {
      destroyShowcase();
      overlay.remove();
      const modeUrl = new URL(window.location.href);
      modeUrl.searchParams.set('mode', mode);
      window.location.assign(modeUrl.href);
    }, 360);
  }

  enterGameBtn.addEventListener('click', () => transitionTo('game'));
  enterSimBtn.addEventListener('click', () => transitionTo('simulation'));

  buttonRow.appendChild(enterGameBtn);
  buttonRow.appendChild(enterSimBtn);

  overlay.appendChild(header);
  overlay.appendChild(buttonRow);
  document.body.appendChild(overlay);
}

const mode = new URLSearchParams(window.location.search).get('mode');
if (mode === 'game') {
  import('./mechanics/gameController.js')
    .then(({ startGame }) => startGame())
    .catch((error) => {
      console.error('Could not start bike game:', error);
    });
} else if (mode === 'simulation') {
  import('./main.js').catch((error) => {
    console.error('Could not start bike simulation:', error);
  });
} else {
  const destroyShowcase = createBackgroundShowcase();
  createStartOverlay(destroyShowcase);
}