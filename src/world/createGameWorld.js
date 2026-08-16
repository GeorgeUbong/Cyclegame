import * as THREE from 'three';

export function createGameWorld(scene) {
  scene.background = new THREE.Color(0x87ceeb);
  scene.add(new THREE.HemisphereLight(0xddeeff, 0x4e7a3d, 2.2));

  const directionalLight = new THREE.DirectionalLight(0xffffff, 2.5);
  directionalLight.position.set(30, 45, 20);
  directionalLight.castShadow = true;
  scene.add(directionalLight);
}
