import * as THREE from 'three';
import { createMongooseBMX } from '../world/bike.js';
import { createBMXRider } from '../world/character.js';
import { createSteppeEnvironment } from '../world/environment.js';
import { BikeController } from './BikeController.js';

const MAP_SIZE = 80;
const MAP_LIMIT = MAP_SIZE / 2 - 2;
const MAX_SPEED = 8;

export function startGame() {
  document.documentElement.style.margin = '0';
  document.documentElement.style.width = '100%';
  document.documentElement.style.height = '100%';
  document.documentElement.style.overflow = 'hidden';
  document.body.style.margin = '0';
  document.body.style.width = '100vw';
  document.body.style.height = '100vh';
  document.body.style.overflow = 'hidden';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    48,
    window.innerWidth / window.innerHeight,
    0.05,
    220
  );
  camera.position.set(2.8, 2.4, 5.2);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  Object.assign(renderer.domElement.style, {
    display: 'block',
    position: 'fixed',
    top: '0',
    left: '0',
    zIndex: '0',
  });
  document.body.appendChild(renderer.domElement);

  const env = createSteppeEnvironment(scene, {
    terrainWidth: MAP_SIZE * 1.5,
    terrainDepth: MAP_SIZE * 1.5,
    trackOffsetX: 0,
    trackWidth: 3,
    grassCount: 2800,
    treeCount: 180,
    pathAmplitude: 1.6,
  });

  const terrainSegments = 96;
  const terrainGeometry = new THREE.PlaneGeometry(
    MAP_SIZE,
    MAP_SIZE,
    terrainSegments,
    terrainSegments      
  );
  terrainGeometry.rotateX(-Math.PI / 2);
  env.applySteppeVertexColors(terrainGeometry);

  const terrain = new THREE.Mesh(terrainGeometry, env.groundMaterial);
  terrain.receiveShadow = true;
  scene.add(terrain);

  const bmx = createMongooseBMX();
  const rider = createBMXRider();
  const bike = bmx.rootGroup;
  bike.position.set(0, 0.41, 0);
  bike.add(rider.riderGroup);
  bike.add(bmx.frontWheelMesh, bmx.rearWheelMesh);
  bmx.frontWheelMesh.position.set(
    0,
    bmx.wheelRadius - bike.position.y,
    -0.56
  );
  bmx.rearWheelMesh.position.set(
    0,
    bmx.wheelRadius - bike.position.y,
    0.48
  );
  scene.add(bike);

  const input = {
    keys: {
      forward: false,
      backward: false,
      left: false,
      right: false,
      brake: false,
    },
  };
  const bikeController = new BikeController(input);
  bikeController.setBike(bike);

  const bikeAudio = new Audio('/bike_fx.mp3');
  bikeAudio.loop = true;
  bikeAudio.preload = 'auto';
  bikeAudio.volume = 0;

  const helpPanel = document.createElement('div');
  Object.assign(helpPanel.style, {
    position: 'fixed',
    left: '24px',
    bottom: '24px',
    zIndex: '100',
    padding: '14px 18px',
    border: '1px solid rgba(255,255,255,0.18)',
    borderRadius: '12px',
    background: 'rgba(20,22,24,0.78)',
    backdropFilter: 'blur(10px)',
    color: '#ffffff',
    font: '600 13px/1.6 system-ui, sans-serif',
    pointerEvents: 'none',
  });
  helpPanel.textContent = 'WASD / Arrow keys to ride · Space to brake';
  document.body.appendChild(helpPanel);

  const menuButton = document.createElement('button');
  menuButton.type = 'button';
  menuButton.textContent = 'Back to Menu';
  Object.assign(menuButton.style, {
    position: 'fixed',
    top: '24px',
    left: '24px',
    zIndex: '100',
    padding: '10px 16px',
    border: '1px solid rgba(255,255,255,0.24)',
    borderRadius: '10px',
    background: 'rgba(20,22,24,0.78)',
    color: '#ffffff',
    font: '700 13px system-ui, sans-serif',
    cursor: 'pointer',
  });
  menuButton.addEventListener('click', () => {
    const menuUrl = new URL(window.location.href);
    menuUrl.searchParams.delete('mode');
    window.location.assign(menuUrl.href);
  });
  document.body.appendChild(menuButton);

  const keyActions = {
    KeyW: 'forward',
    ArrowUp: 'forward',
    KeyS: 'backward',
    ArrowDown: 'backward',
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    Space: 'brake',
  };

  function onKeyDown(event) {
    const action = keyActions[event.code];
    if (!action) return;

    event.preventDefault();
    input.keys[action] = true;

    if (
      (action === 'forward' || action === 'backward') &&
      bikeAudio.paused
    ) {
      bikeAudio.play().catch((error) => {
        console.error('Could not play /bike_fx.mp3:', error);
      });
    }
  }

  function onKeyUp(event) {
    const action = keyActions[event.code];
    if (action) input.keys[action] = false;
  }

  function resetInput() {
    Object.keys(input.keys).forEach((key) => {
      input.keys[key] = false;
    });
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', resetInput);

  const clock = new THREE.Clock();
  const cameraOffset = new THREE.Vector3(2.8, 2.3, 5.2);
  const upAxis = new THREE.Vector3(0, 1, 0);
  let wheelSpin = 0;
  let crankAngle = 0;
  let animationId;

  function updateAudio(speed) {
    const motion = Math.abs(speed);
    if (motion < 0.04) {
      bikeAudio.volume = 0;
      if (!bikeAudio.paused) {
        bikeAudio.pause();
        bikeAudio.currentTime = 0;
      }
      return;
    }

    bikeAudio.volume = THREE.MathUtils.clamp((motion / MAX_SPEED) * 0.8, 0, 0.8);
    bikeAudio.playbackRate = THREE.MathUtils.clamp(
      0.7 + (motion / MAX_SPEED) * 0.6,
      0.7,
      1.3
    );
  }

  function animate() {
    animationId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const { speed, steering } = bikeController.update(dt);

    const boundedX = THREE.MathUtils.clamp(bike.position.x, -MAP_LIMIT, MAP_LIMIT);
    const boundedZ = THREE.MathUtils.clamp(bike.position.z, -MAP_LIMIT, MAP_LIMIT);
    if (boundedX !== bike.position.x || boundedZ !== bike.position.z) {
      bike.position.x = boundedX;
      bike.position.z = boundedZ;
      bikeController.speed = 0;
    }

    const motionFactor = THREE.MathUtils.clamp(Math.abs(speed) / MAX_SPEED, 0, 1);
    const bump = Math.max(0, Math.sin(clock.elapsedTime * 9)) * motionFactor * 0.018;
    bike.position.y = 0.41 + bump;

    const wheelStep = (speed * dt) / bmx.wheelRadius;
    wheelSpin -= wheelStep;
    crankAngle -= wheelStep * 0.55;
    bmx.frontWheelMesh.rotation.x = wheelSpin;
    bmx.rearWheelMesh.rotation.x = wheelSpin;

    bmx.updateRig({
      steerAngle: steering * 0.28,
      frontCompression: bump,
      rearCompression: bump * 0.8,
      wheelSpinDelta: -wheelStep,
      leanAngle: bike.rotation.z,
    });
    rider.updateRider({
      crankAngle,
      steerAngle: steering * 0.28,
      frontCompression: bump,
      rearCompression: bump * 0.8,
      motionFactor,
      chassisHeight: bike.position.y,
      dt,
    });

    updateAudio(bikeController.speed);

    const desiredCamera = cameraOffset
      .clone()
      .applyAxisAngle(upAxis, bike.rotation.y)
      .add(bike.position);
    camera.position.lerp(desiredCamera, 1 - Math.exp(-4 * dt));
    camera.lookAt(bike.position.x, bike.position.y + 0.5, bike.position.z);

    renderer.render(scene, camera);
  }

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  window.addEventListener('resize', onResize);
  window.addEventListener(
    'pagehide',
    () => {
      cancelAnimationFrame(animationId);
      bikeAudio.pause();
      renderer.dispose();
    },
    { once: true }
  );

  animate();
}