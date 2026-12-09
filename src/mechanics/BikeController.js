const ACCELERATION = 5;
const BRAKING = 12;
const DRAG = 1.8;
const MAX_FORWARD_SPEED = 8;
const MAX_REVERSE_SPEED = 3;
const TURN_SPEED = 1.65;

function moveToward(value, target, amount) {
  if (value < target) return Math.min(value + amount, target);
  return Math.max(value - amount, target);
}

export class BikeController {
  constructor(input) {
    this.input = input;
    this.bike = null;
    this.speed = 0;
  }

  setBike(bike) {
    this.bike = bike;
  }

  update(dt) {
    if (!this.bike) return { speed: 0, steering: 0 };

    const frameTime = Math.min(Math.max(dt, 0), 0.05);
    const { forward, backward, left, right, brake } = this.input.keys;
    const throttle = Number(forward) - Number(backward);
    const steering = Number(left) - Number(right);

    if (brake) {
      this.speed = moveToward(this.speed, 0, BRAKING * frameTime);
    } else if (throttle !== 0) {
      this.speed += throttle * ACCELERATION * frameTime;
    } else {
      this.speed = moveToward(this.speed, 0, DRAG * frameTime);
    }

    this.speed = Math.max(
      -MAX_REVERSE_SPEED,
      Math.min(MAX_FORWARD_SPEED, this.speed)
    );

    if (Math.abs(this.speed) > 0.05) {
      this.bike.rotation.y +=
        steering * TURN_SPEED * Math.sign(this.speed) * frameTime;
    }

    this.bike.position.x -=
      Math.sin(this.bike.rotation.y) * this.speed * frameTime;
    this.bike.position.z -=
      Math.cos(this.bike.rotation.y) * this.speed * frameTime;

    const targetLean =
      steering * 0.18 * Math.min(Math.abs(this.speed) / 2, 1);
    this.bike.rotation.z +=
      (targetLean - this.bike.rotation.z) * Math.min(frameTime * 6, 1);

    return { speed: this.speed, steering };
  }
}
