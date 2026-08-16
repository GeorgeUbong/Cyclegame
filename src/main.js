import './ui/styles/game.css';
import * as THREE from 'three';
import { createGameWorld } from './world/createGameWorld.js';
import { loadBike } from './world/loadBike.js';
import { BikeController } from './mechanics/BikeController.js';
import { InputManager } from './mechanics/InputManager.js';
import { SchoolWorldBuilder } from './mechanics/SchoolWorldBuilder.js';
import { ThirdPersonCamera } from './mechanics/ThirdPersonCamera.js';

const container = document.getElementById('container');

if (!container) {
  throw new Error('Game container was not found.');
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 5, 10);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

createGameWorld(scene);

const input = new InputManager();
const bikeController = new BikeController(input);
const schoolWorld = new SchoolWorldBuilder(scene);
const thirdPersonCamera = new ThirdPersonCamera(camera);
schoolWorld.update(new THREE.Vector3());

loadBike(scene)
  .then((bike) => bikeController.setBike(bike))
  .catch((error) => console.error('Unable to load the bike model:', error));

function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', onWindowResize);

renderer.setAnimationLoop(() => {
  bikeController.update();

  if (bikeController.bike) {
    schoolWorld.update(bikeController.bike.position);
    thirdPersonCamera.update(bikeController.bike);
  }

  renderer.render(scene, camera);
});
