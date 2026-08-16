import * as THREE from 'three';

const SEGMENT_LENGTH = 80;
const SEGMENT_WIDTH = 64;
const ROAD_WIDTH = 13;
const ACTIVE_SEGMENT_RADIUS = 3;

const materials = {
  grass: new THREE.MeshStandardMaterial({ color: 0x5c9e45 }),
  road: new THREE.MeshStandardMaterial({ color: 0x3e4147 }),
  pavement: new THREE.MeshStandardMaterial({ color: 0xb7b0a4 }),
  wall: new THREE.MeshStandardMaterial({ color: 0xe5d4b8 }),
  roof: new THREE.MeshStandardMaterial({ color: 0xa94d3e }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x71462d }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x2e7038 }),
  gate: new THREE.MeshStandardMaterial({ color: 0x252525 }),
};

const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 12);

function random(seed) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

function addBox(parent, material, position, scale) {
  const mesh = new THREE.Mesh(boxGeometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addTree(parent, x, z, seed) {
  const height = 3 + random(seed) * 2;
  const trunk = new THREE.Mesh(cylinderGeometry, materials.trunk);
  trunk.position.set(x, height / 2, z);
  trunk.scale.set(0.28, height, 0.28);
  trunk.castShadow = true;
  parent.add(trunk);

  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.6 + random(seed + 1), 10, 8), materials.leaves);
  crown.position.set(x, height + 1.1, z);
  crown.castShadow = true;
  parent.add(crown);
}

/**
 * Builds and maintains a school compound around a moving rider.
 * The segment index seeds the layout, so each generated area is repeatable.
 */
export class SchoolWorldBuilder {
  constructor(scene) {
    this.scene = scene;
    this.segments = new Map();
    this.currentSegment = null;
  }

  update(riderPosition) {
    const segmentIndex = Math.floor((riderPosition.z + SEGMENT_LENGTH / 2) / SEGMENT_LENGTH);

    if (segmentIndex === this.currentSegment) return;

    this.currentSegment = segmentIndex;
    for (let index = segmentIndex - ACTIVE_SEGMENT_RADIUS; index <= segmentIndex + ACTIVE_SEGMENT_RADIUS; index += 1) {
      if (!this.segments.has(index)) this.createSegment(index);
    }

    for (const [index, segment] of this.segments) {
      if (Math.abs(index - segmentIndex) > ACTIVE_SEGMENT_RADIUS) {
        this.scene.remove(segment);
        this.segments.delete(index);
      }
    }
  }

  createSegment(index) {
    const segment = new THREE.Group();
    const z = index * SEGMENT_LENGTH;
    segment.position.z = z;
    segment.name = `school-segment-${index}`;

    const grass = new THREE.Mesh(new THREE.PlaneGeometry(SEGMENT_WIDTH, SEGMENT_LENGTH), materials.grass);
    grass.rotation.x = -Math.PI / 2;
    grass.receiveShadow = true;
    segment.add(grass);

    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, SEGMENT_LENGTH), materials.road);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.01;
    road.receiveShadow = true;
    segment.add(road);

    for (const side of [-1, 1]) {
      const path = new THREE.Mesh(new THREE.PlaneGeometry(2.4, SEGMENT_LENGTH), materials.pavement);
      path.rotation.x = -Math.PI / 2;
      path.position.set(side * (ROAD_WIDTH / 2 + 1.2), 0.02, 0);
      path.receiveShadow = true;
      segment.add(path);
    }

    const buildingSide = random(index) > 0.5 ? -1 : 1;
    const buildingCount = 2 + Math.floor(random(index + 5) * 2);
    for (let building = 0; building < buildingCount; building += 1) {
      const width = 8 + random(index * 10 + building) * 6;
      const height = 4 + random(index * 20 + building) * 3;
      const depth = 9 + random(index * 30 + building) * 5;
      const localZ = -26 + building * (52 / (buildingCount - 1 || 1));
      const x = buildingSide * (ROAD_WIDTH / 2 + 8 + width / 2);

      addBox(segment, materials.wall, [x, height / 2, localZ], [width, height, depth]);
      addBox(segment, materials.roof, [x, height + 0.35, localZ], [width + 0.7, 0.7, depth + 0.7]);
    }

    const oppositeSide = -buildingSide;
    for (let tree = 0; tree < 6; tree += 1) {
      const x = oppositeSide * (10 + random(index * 40 + tree) * 16);
      const localZ = -32 + tree * 13 + random(index * 50 + tree) * 4;
      addTree(segment, x, localZ, index * 100 + tree);
    }

    if (index % 3 === 0) {
      const gateZ = -SEGMENT_LENGTH / 2 + 3;
      for (const x of [-ROAD_WIDTH / 2 - 1, ROAD_WIDTH / 2 + 1]) {
        addBox(segment, materials.gate, [x, 2, gateZ], [0.7, 4, 0.7]);
      }
      addBox(segment, materials.gate, [0, 2.8, gateZ], [ROAD_WIDTH + 2, 0.45, 0.45]);
    }

    this.segments.set(index, segment);
    this.scene.add(segment);
  }
}

