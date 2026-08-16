const ACCELERATION = 0.01;
const TURN_SPEED = 0.02;
const FRICTION = 0.98;
const MAX_SPEED = 0.8;

export class BikeController {
  constructor(input) {
    this.input = input;
    this.bike = null;
    this.velocityZ = 0;
  }

  setBike(bike) {
    this.bike = bike;
  }

  update() {
    if (!this.bike) return;

    const { forward, backward, left, right } = this.input.keys;

    if (forward) this.velocityZ -= ACCELERATION;
    if (backward) this.velocityZ += ACCELERATION;
    if (right) this.bike.rotation.y -= TURN_SPEED;
    if (left) this.bike.rotation.y += TURN_SPEED;

    this.velocityZ = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, this.velocityZ));
    this.velocityZ *= FRICTION;
    this.bike.rotation.z = left ? 0.1 : right ? -0.1 : 0;

    const angle = this.bike.rotation.y;
    this.bike.position.x += Math.sin(angle) * this.velocityZ;
    this.bike.position.z += Math.cos(angle) * this.velocityZ;
  }
}
