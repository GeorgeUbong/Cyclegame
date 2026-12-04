import * as THREE from 'three';

// --- 1. PROCEDURAL SKY & CUMULUS CLOUD DOME ---
function createSteppeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Sky Gradient (Soft prairie blue at zenith -> pale hazy horizon)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 310);
  skyGrad.addColorStop(0.0, '#7ea2cc');
  skyGrad.addColorStop(0.45, '#a8c1de');
  skyGrad.addColorStop(0.82, '#cfdbe8');
  skyGrad.addColorStop(1.0, '#dce2e6');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Helper to paint soft layered cumulus clouds
  function drawCumulusBank(cx, cy, scaleX, scaleY, puffs) {
    for (let i = 0; i < puffs; i++) {
      const px = cx + (Math.random() - 0.5) * scaleX;
      const py = cy + (Math.random() - 0.6) * scaleY;
      const radius = (18 + Math.random() * 34) * (1 - Math.abs(px - cx) / (scaleX * 0.85));
      if (radius <= 4) continue;

      // Cloud shadow base
      const grad = ctx.createRadialGradient(px, py - radius * 0.2, radius * 0.1, px, py, radius);
      grad.addColorStop(0, 'rgba(252, 253, 255, 0.92)');
      grad.addColorStop(0.65, 'rgba(232, 236, 242, 0.72)');
      grad.addColorStop(1, 'rgba(195, 204, 216, 0.0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Horizon cumulus cloud belt matching the image's mid-sky cloud band
  for (let x = 40; x < 1024; x += 95) {
    drawCumulusBank(x, 238 + (Math.random() - 0.5) * 18, 150, 52, 26);
  }
  // Higher scattered wispy clouds
  drawCumulusBank(210, 110, 190, 45, 18);
  drawCumulusBank(680, 135, 220, 40, 16);
  drawCumulusBank(890, 95, 140, 35, 12);

  // Ground hemisphere fill below horizon
  ctx.fillStyle = '#8b836b';
  ctx.fillRect(0, 305, 1024, 207);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- 2. PROCEDURAL DIRT TRACK & STEPPE GROUND TEXTURE ---
function createSteppeGroundTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  // Base sandy taupe earth
  ctx.fillStyle = '#9c927d';
  ctx.fillRect(0, 0, size, size);

  // Subtle organic soil & dry grass grain
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.2 + 0.5;
    const palette = ['#877d68', '#aba08b', '#756c58', '#b8ae99', '#6e6a56'];
    ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
    ctx.fillRect(x, y, r, r * 1.6);
  }

  // Tire ruts running vertically (along Z scroll axis)
  const rutGradLeft = ctx.createLinearGradient(150, 0, 210, 0);
  rutGradLeft.addColorStop(0, 'rgba(110, 99, 82, 0)');
  rutGradLeft.addColorStop(0.5, 'rgba(95, 85, 69, 0.45)');
  rutGradLeft.addColorStop(1, 'rgba(110, 99, 82, 0)');
  ctx.fillStyle = rutGradLeft;
  ctx.fillRect(150, 0, 60, size);

  const rutGradRight = ctx.createLinearGradient(302, 0, 362, 0);
  rutGradRight.addColorStop(0, 'rgba(110, 99, 82, 0)');
  rutGradRight.addColorStop(0.5, 'rgba(95, 85, 69, 0.45)');
  rutGradRight.addColorStop(1, 'rgba(110, 99, 82, 0)');
  ctx.fillStyle = rutGradRight;
  ctx.fillRect(302, 0, 60, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 12);
  map.colorSpace = THREE.SRGBColorSpace;

  return map;
}

// --- 3. PROCEDURAL GRASS BLADE CLUSTER TEXTURE ---
function createGrassTuftTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const colors = ['#9ea18c', '#b3a378', '#878c75', '#c2b284', '#767860'];
  for (let i = 0; i < 38; i++) {
    const startX = 24 + Math.random() * 80;
    const tipX = startX + (Math.random() - 0.5) * 34;
    const tipY = 14 + Math.random() * 55;

    ctx.strokeStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.lineWidth = 1.6 + Math.random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(startX, 128);
    ctx.quadraticCurveTo((startX + tipX) * 0.5, 75, tipX, tipY);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- 4. MAIN ENVIRONMENT BUILDER ---
export function createSteppeEnvironment(scene, options = {}) {
  const {
    terrainWidth = 75,
    terrainDepth = 75,
    trackOffsetX = 0, // Center dirt trail under the bike (or shift right like photo)
    trackWidth = 2.6,
    grassCount = 2400,
    treeCount = 160,
  } = options;

  const envGroup = new THREE.Group();
  scene.add(envGroup);

  // A. Sky Dome & Atmospheric Horizon Fog
  const skyTex = createSteppeSkyTexture();
  const skyGeo = new THREE.SphereGeometry(95, 32, 24);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  envGroup.add(skyDome);

  scene.background = new THREE.Color(0xcfdbe8);
  scene.fog = new THREE.FogExp2(0xd5dee6, 0.017);

  // B. Natural Daylight (Crisp Sun + Sky/Earth Hemisphere Bounce)
  const hemiLight = new THREE.HemisphereLight(0xdbe8f8, 0x7d765c, 1.15);
  envGroup.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff8eb, 1.9);
  sunLight.position.set(18, 28, -14);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 65;
  const shadowBounds = 14;
  sunLight.shadow.camera.left = -shadowBounds;
  sunLight.shadow.camera.right = shadowBounds;
  sunLight.shadow.camera.top = shadowBounds;
  sunLight.shadow.camera.bottom = -shadowBounds;
  sunLight.shadow.bias = -0.0004;
  envGroup.add(sunLight);

  // C. Ground Texture & Vertex-Color Biome Blender Helper
  const groundMap = createSteppeGroundTextures();
  const groundMaterial = new THREE.MeshStandardMaterial({
    map: groundMap,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });

  // Colors the terrain mesh into a sandy dirt track + banded sage/golden steppe grass
  function applySteppeVertexColors(geometry, scrollZ = 0) {
    const pos = geometry.attributes.position;
    let colAttr = geometry.attributes.color;
    if (!colAttr) {
      colAttr = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
      geometry.setAttribute('color', colAttr);
    }

    const cDirt = new THREE.Color(0xb8ad96);
    const cDryGold = new THREE.Color(0x9e9168);
    const cSageGrass = new THREE.Color(0x8c9480);
    const cDarkEarth = new THREE.Color(0x6b644e);
    const tempColor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i) - scrollZ;

      // Winding dirt path centerline
      const pathCenter = trackOffsetX + Math.sin(vz * 0.06) * 1.4;
      const distToTrack = Math.abs(vx - pathCenter);

      // Smooth transition from sandy track to wild meadow
      const trackBlend = THREE.MathUtils.smoothstep(distToTrack, trackWidth * 0.45, trackWidth * 1.15);

      // Broad horizontal bands of sage-grey and golden-straw grass like the photo
      const bandWave = Math.sin(vz * 0.14 + Math.cos(vx * 0.09) * 1.5) * 0.5 + 0.5;
      const patchNoise = Math.sin(vx * 0.45 + vz * 0.35) * 0.5 + 0.5;

      tempColor.copy(cDryGold).lerp(cSageGrass, bandWave);
      tempColor.lerp(cDarkEarth, patchNoise * 0.28);

      // Blend dirt track over meadow
      tempColor.lerp(cDirt, 1.0 - trackBlend);

      colAttr.setXYZ(i, tempColor.r, tempColor.g, tempColor.b);
    }
    colAttr.needsUpdate = true;
  }

  // D. Instanced Prairie Grass Tufts (Crossed Quads)
  const tuftTex = createGrassTuftTexture();
  const tuftMat = new THREE.MeshStandardMaterial({
    map: tuftTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9,
  });

  // Build crossed-plane grass tuft geometry
  const planeA = new THREE.PlaneGeometry(0.48, 0.32);
  planeA.translate(0, 0.14, 0);
  const planeB = new THREE.PlaneGeometry(0.48, 0.32);
  planeB.rotateY(Math.PI / 2);
  planeB.translate(0, 0.14, 0);

  const tuftGeo = new THREE.BufferGeometry();
  const posA = planeA.attributes.position.array;
  const posB = planeB.attributes.position.array;
  const uvA = planeA.attributes.uv.array;
  const uvB = planeB.attributes.uv.array;
  const normA = planeA.attributes.normal.array;
  const normB = planeB.attributes.normal.array;

  const mergedPos = new Float32Array(posA.length + posB.length);
  mergedPos.set(posA, 0);
  mergedPos.set(posB, posA.length);

  const mergedUv = new Float32Array(uvA.length + uvB.length);
  mergedUv.set(uvA, 0);
  mergedUv.set(uvB, uvA.length);

  const mergedNorm = new Float32Array(normA.length + normB.length);
  mergedNorm.set(normA, 0);
  mergedNorm.set(normB, normA.length);

  tuftGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
  tuftGeo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
  tuftGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
  tuftGeo.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);

  const grassInstanced = new THREE.InstancedMesh(tuftGeo, tuftMat, grassCount);
  const grassData = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < grassCount; i++) {
    let gx = (Math.random() - 0.5) * (terrainWidth * 0.72);
    const gz = (Math.random() - 0.5) * (terrainDepth * 0.72);

    // Keep the center of the dirt trail clear of tall grass clumps
    if (Math.abs(gx - trackOffsetX) < trackWidth * 0.52) {
      gx += (gx >= trackOffsetX ? 1 : -1) * (trackWidth * 0.55 + Math.random() * 1.5);
    }

    const scale = 0.65 + Math.random() * 0.85;
    const rotY = Math.random() * Math.PI;
    grassData.push({ x: gx, z: gz, scale, rotY });

    dummy.position.set(gx, 0, gz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    grassInstanced.setMatrixAt(i, dummy.matrix);
  }
  grassInstanced.instanceMatrix.needsUpdate = true;
  envGroup.add(grassInstanced);

  // E. Distant Horizon Pine / Scrub Tree Line
  const treeGroup = new THREE.Group();
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x36422c,
    roughness: 0.92,
  });
  const coneGeo = new THREE.ConeGeometry(1.1, 3.2, 7);

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2;
    const dist = 42 + Math.random() * 14;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;

    // Cluster trees organically like the horizon treeline in the photo
    if (Math.sin(angle * 7) + Math.cos(angle * 13) < -0.65) continue;

    const tree = new THREE.Mesh(coneGeo, foliageMat);
    const hScale = 0.6 + Math.random() * 0.9;
    tree.scale.set(0.8 + Math.random() * 0.7, hScale, 0.8 + Math.random() * 0.7);
    tree.position.set(tx, 1.3 * hScale - 0.3, tz);
    treeGroup.add(tree);
  }
  envGroup.add(treeGroup);

  // F. Per-Frame Scroll Sync (Keeps grass tufts & ground textures moving with the bike)
  const halfDepth = (terrainDepth * 0.72) / 2;

  function updateEnvironment(scrollZ, sampleHeightFn = null) {
    // Scroll ground texture UV along Z
    groundMap.offset.y = -scrollZ * 0.16;

    // Wrap & reposition instanced grass tufts onto the terrain surface
    for (let i = 0; i < grassCount; i++) {
      const item = grassData[i];
      let wrappedZ = ((item.z + scrollZ + halfDepth) % (halfDepth * 2));
      if (wrappedZ < 0) wrappedZ += halfDepth * 2;
      wrappedZ -= halfDepth;

      const y = sampleHeightFn ? sampleHeightFn(item.x, wrappedZ) : 0;
      dummy.position.set(item.x, y - 0.02, wrappedZ);
      dummy.rotation.set(0, item.rotY, 0);
      dummy.scale.set(item.scale, item.scale, item.scale);
      dummy.updateMatrix();
      grassInstanced.setMatrixAt(i, dummy.matrix);
    }
    grassInstanced.instanceMatrix.needsUpdate = true;
  }

  return {
    envGroup,
    groundMaterial,
    applySteppeVertexColors,
    updateEnvironment,
  };
}