import * as THREE from 'three';

const CAMERA_OFFSET = new THREE.Vector3(0, 5, 10);
const LOOK_AHEAD = new THREE.Vector3(0, 1.5, -8);

export class ThirdPersonCamera {
  constructor(camera) {
    this.camera = camera;
    this.desiredPosition = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();
  }

  update(bike) {
    if (!bike) return;

    this.desiredPosition.copy(CAMERA_OFFSET).applyAxisAngle(THREE.Object3D.DEFAULT_UP, bike.rotation.y);
    this.desiredPosition.add(bike.position);
    this.camera.position.lerp(this.desiredPosition, 0.08);

    this.lookTarget.copy(LOOK_AHEAD).applyAxisAngle(THREE.Object3D.DEFAULT_UP, bike.rotation.y);
    this.lookTarget.add(bike.position);
    this.camera.lookAt(this.lookTarget);
  }
}
