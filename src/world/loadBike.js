import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import bikeModelUrl from '../assets/models/bike.glb';

const loader = new GLTFLoader();

export function loadBike(scene) {
  return new Promise((resolve, reject) => {
    loader.load(
      bikeModelUrl,
      (gltf) => {
        const bike = gltf.scene;
        bike.scale.setScalar(0.4);
        scene.add(bike);
        resolve(bike);
      },
      undefined,
      reject,
    );
  });
}
