import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function setupCameraControls(camera, domElement) {
  const controls = new OrbitControls(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false; // Keeps focus locked on the BMX

  // Zoom limits so user can inspect close-up details or view the full terrain
  controls.minDistance = 0.75;
  controls.maxDistance = 8.5;

  // Prevent camera from dipping below the ground plane
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = 0.15;

  // Default focus slightly above bottom bracket
  controls.target.set(0, 0.42, 0);
  controls.update();

  const targetOffset = new THREE.Vector3(0, 0.42, 0);

  function update(bikePosition) {
    if (bikePosition) {
      // Smoothly track the bike's vertical bounce while preserving user's orbit angle & zoom
      const desiredTarget = bikePosition.clone().add(targetOffset);
      const delta = desiredTarget.clone().sub(controls.target);
      controls.target.add(delta);
      camera.position.add(delta);
    }
    controls.update();
  }

  return { controls, update };
}

export function createRideToggleUI(onToggle) {
  let isRiding = false;

  const container = document.createElement('div');
  Object.assign(container.style, {
    position: 'fixed',
    bottom: '28px',
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    zIndex: '100',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  });

  const button = document.createElement('button');
  button.textContent = 'Start Riding Simulation';
  Object.assign(button.style, {
    padding: '12px 24px',
    fontSize: '14px',
    fontWeight: '700',
    letterSpacing: '0.4px',
    color: '#ffffff',
    backgroundColor: '#ff5200',
    border: 'none',
    borderRadius: '999px',
    cursor: 'pointer',
    boxShadow: '0 8px 20px rgba(255, 82, 0, 0.32)',
    transition: 'all 0.2s ease',
  });

  button.addEventListener('mouseenter', () => {
    button.style.transform = 'translateY(-1px)';
    button.style.boxShadow = isRiding
      ? '0 10px 24px rgba(20, 20, 20, 0.35)'
      : '0 10px 24px rgba(255, 82, 0, 0.42)';
  });

  button.addEventListener('mouseleave', () => {
    button.style.transform = 'translateY(0)';
  });

  button.addEventListener('click', () => {
    isRiding = !isRiding;
    button.textContent = isRiding ? 'Stop Riding' : 'Start Riding Simulation';
    button.style.backgroundColor = isRiding ? '#141414' : '#ff5200';
    button.style.boxShadow = isRiding
      ? '0 8px 20px rgba(20, 20, 20, 0.28)'
      : '0 8px 20px rgba(255, 82, 0, 0.32)';
    onToggle(isRiding);
  });

  const hint = document.createElement('span');
  hint.textContent = 'Drag to orbit • Scroll to zoom';
  Object.assign(hint.style, {
    fontSize: '12px',
    fontWeight: '500',
    color: '#555555',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    padding: '8px 14px',
    borderRadius: '999px',
    border: '1px solid #e5e7eb',
    backdropFilter: 'blur(6px)',
  });

  container.appendChild(button);
  container.appendChild(hint);
  document.body.appendChild(container);

  return {
    getIsRiding: () => isRiding,
  };
}