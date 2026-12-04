import * as THREE from 'three';

const TAU = Math.PI * 2;
const CHAIN_PITCH = 0.0135;

// --- small seeded RNG so the paint job is identical every load ---
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================
// PROCEDURAL TEXTURES
// ============================================================

// Frame paint with black comet-shaped splatter flecks
function createSplatterTexture() {
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const rng = makeRng(1987);

  // Neutral base lets the frame material color define the paint color.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 36; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const r = 80 + rng() * 180;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rng() > 0.5;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }

  const splat = (x, y, s, ang) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * (0.5 + rng() * 0.35), 0, 0, TAU);
    ctx.fill();
    if (rng() > 0.4) {
      // comet tail
      const tl = s * (1.6 + rng() * 3.2);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.5);
      ctx.quadraticCurveTo(tl * 0.5, -s * 0.18, tl, 0);
      ctx.quadraticCurveTo(tl * 0.5, s * 0.18, 0, s * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    if (rng() > 0.6) {
      // satellite droplets
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        ctx.arc(s * (1.2 + rng() * 2.4), (rng() - 0.5) * s * 1.6, s * (0.12 + rng() * 0.18), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  ctx.fillStyle = '#121214';
  for (let i = 0; i < 270; i++) {
    const x = rng() * S;
    const y = rng() * S;
    const s = 7 + Math.pow(rng(), 2) * 22;
    const ang = Math.PI / 2 + (rng() - 0.5) * 0.9; // mostly aligned with the tube
    for (let dx = -S; dx <= S; dx += S) {
      for (let dy = -S; dy <= S; dy += S) {
        splat(x + dx, y + dy, s, ang);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Tire tread bump: chevron blocks that mirror across the crown.
// x = around the ring (tiles), y = across the tire (crown sits at y = 0 / 512).
function createTireTreadTexture(repeatAround = 22) {
  const W = 256;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#242424';
  ctx.fillRect(0, 0, W, H);

  const drawBlocks = (offsetY) => {
    ctx.fillStyle = '#f0f0f0';
    for (let row = -3; row < 3; row++) {
      const y0 = offsetY + row * 32;
      const skew = row < 0 ? 16 : -16; // chevron: slant flips either side of the crown
      for (let col = 0; col < 2; col++) {
        const x0 = col * 128 + (Math.abs(row) % 2 ? 64 : 0);
        for (const dx of [0, -W]) {
          ctx.beginPath();
          ctx.moveTo(x0 + dx, y0 + 2);
          ctx.lineTo(x0 + dx + 106, y0 + 2 + skew * 0.0);
          ctx.lineTo(x0 + dx + 106 + skew * 0.5, y0 + 28);
          ctx.lineTo(x0 + dx + skew * 0.5, y0 + 28);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  };
  drawBlocks(0);
  drawBlocks(H);

  // shoulder rib + sidewall ridge
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 104, W, 6);
  ctx.fillRect(0, H - 110, W, 6);
  ctx.fillStyle = '#555';
  ctx.fillRect(0, 170, W, 3);
  ctx.fillRect(0, H - 173, W, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatAround, 1);
  tex.anisotropy = 8;
  return tex;
}

// Herringbone chevron pattern on the orange grips
function createGripBumpTexture() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const rows = 14;
  const cols = 8;
  for (let r = 0; r <= rows; r++) {
    const y = (r / rows) * S;
    for (let c = 0; c < cols; c++) {
      const x0 = (c / cols) * S;
      const w = S / cols;
      ctx.beginPath();
      ctx.moveTo(x0, y + 10);
      ctx.lineTo(x0 + w / 2, y);
      ctx.lineTo(x0 + w, y + 10);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Chain link texture (4 pitches per tile, vertical)
function createChainTexture() {
  const W = 64;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#16161a';
  ctx.fillRect(0, 0, W, H);

  const plate = (x, y, w, h) => {
    ctx.fillStyle = '#9ea1a8';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 10);
    else ctx.rect(x, y, w, h);
    ctx.fill();
  };
  for (let k = 0; k < 4; k++) {
    const wide = k % 2 === 0;
    const w = wide ? 54 : 40;
    plate((W - w) / 2, k * 32 + 3, w, 42);
  }
  // pins
  ctx.fillStyle = '#2a2a2e';
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.arc(W / 2, k * 32 + 4, 5, 0, TAU);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Generic text decal. `rotate` lets the text run along a tube texture (u = around, v = along).
function createDecalTexture(
  text,
  {
    bg = 'transparent',
    color = '#111111',
    weight = 'bold',
    style = '',
    family = 'Arial, Helvetica, sans-serif',
    w = 1024,
    h = 256,
    rotate = 0,
    spacing = 0,
    fill = 0.62,
  } = {}
) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(rotate);
  const horizontal = rotate === 0;
  const maxLen = (horizontal ? w : h) * 0.92;
  let size = (horizontal ? h : w) * fill;
  const setFont = () => {
    ctx.font = `${style} ${weight} ${size}px ${family}`.trim();
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  };
  setFont();
  const m = ctx.measureText(text).width;
  if (m > maxLen) {
    size *= maxLen / m;
    setFont();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ============================================================
// GEOMETRY HELPERS
// ============================================================

// Tapered tube between two points. rTop is the radius at p2, rBottom at p1.
function createTubeBetween(p1, p2, rTop, rBottom, material, radial = 18) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, radial);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Chain of tubes along a list of points with spherical joints (for gentle bends)
function createTubeChain(points, radii, material) {
  const g = new THREE.Group();
  for (let i = 0; i < points.length - 1; i++) {
    g.add(createTubeBetween(points[i], points[i + 1], radii[i + 1], radii[i], material));
    if (i > 0) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(radii[i], 14, 10), material);
      s.position.copy(points[i]);
      g.add(s);
    }
  }
  return g;
}

// Toothed plate (sprocket / cog), axis along X
function createGearGeometry(teeth, outerR, rootR, depth, holeCount = 0, holeR = 0, holeRing = 0, boreR = 0) {
  const shape = new THREE.Shape();
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [
      [a, rootR],
      [a + step * 0.16, outerR],
      [a + step * 0.42, outerR],
      [a + step * 0.6, rootR],
    ];
    pts.forEach(([ang, r], j) => {
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0 && j === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
  }
  shape.closePath();
  for (let k = 0; k < holeCount; k++) {
    const a = (k / holeCount) * TAU;
    const p = new THREE.Path();
    p.absarc(Math.cos(a) * holeRing, Math.sin(a) * holeRing, holeR, 0, TAU, true);
    shape.holes.push(p);
  }
  if (boreR > 0) {
    const p = new THREE.Path();
    p.absarc(0, 0, boreR, 0, TAU, true);
    shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  return geo;
}

// Flat chain run between two points (link texture tiles along the length)
function createChainRun(p1, p2, baseTex) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const tex = baseTex.clone();
  tex.needsUpdate = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, len / (CHAIN_PITCH * 4));
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.5 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.0055, len, 0.0105), mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

// Half-loop of chain wrapped around a sprocket / cog (front = faces -Z, rear = faces +Z)
function createChainArc(R, front, material) {
  const geo = new THREE.TorusGeometry(R, 0.0045, 6, 28, Math.PI);
  geo.rotateZ(front ? -Math.PI / 2 : Math.PI / 2);
  geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, material);
}

// Decal that wraps onto a round tube so it hugs the surface (both sides).
// p1 = rear/lower end, p2 = front/upper end. Text reads toward the front on the right side.
function addTubeDecal(parent, p1, p2, tCenter, length, radius, text, fontOpts, arc = 1.4) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const center = p1.clone().addScaledVector(dir, tCenter);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const texW = 256;
  const texH = Math.round(texW * (length / (radius * arc)));

  [1, -1].forEach((s) => {
    const tex = createDecalTexture(text, {
      ...fontOpts,
      w: texW,
      h: texH,
      rotate: s > 0 ? -Math.PI / 2 : Math.PI / 2,
    });
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.4,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const geo = new THREE.CylinderGeometry(radius + 0.0006, radius + 0.0006, length, 28, 1, true, s * (Math.PI / 2) - arc / 2, arc);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(center);
    mesh.quaternion.copy(q);
    parent.add(mesh);
  });
}

// ============================================================
// DETAILED BMX WHEEL (tire w/ tread, rim, hub, nuts, 32 laced spokes)
// ============================================================
function createBMXWheel(radius, mats, { cog = false } = {}) {
  const { tireMat, rimMat, hubMat, spokeMat, nipMat, nutMat } = mats;
  const wheel = new THREE.Group();

  // Fat 16" BMX tire (axle along X)
  const tubeR = 0.056;
  const majorR = radius - tubeR;
  const tireGeo = new THREE.TorusGeometry(majorR, tubeR, 32, 96);
  tireGeo.rotateY(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Deep black alloy rim
  const rimMajor = majorR - 0.05;
  const rimGeo = new THREE.TorusGeometry(rimMajor, 0.02, 12, 72);
  rimGeo.rotateY(Math.PI / 2);
  rimGeo.scale(1.5, 1, 1);
  wheel.add(new THREE.Mesh(rimGeo, rimMat));

  // Valve stem
  const va = 0.4;
  wheel.add(
    createTubeBetween(
      new THREE.Vector3(0.008, Math.sin(va) * (rimMajor - 0.018), Math.cos(va) * (rimMajor - 0.018)),
      new THREE.Vector3(0.008, Math.sin(va) * (rimMajor - 0.045), Math.cos(va) * (rimMajor - 0.045)),
      0.0035,
      0.0035,
      nipMat,
      8
    )
  );

  // Hub: shell, flanges, axle, washers & hex nuts
  const hubBody = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 20).rotateZ(Math.PI / 2), hubMat);
  wheel.add(hubBody);
  [-0.034, 0.034].forEach((x) => {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 24).rotateZ(Math.PI / 2), hubMat);
    flange.position.x = x;
    wheel.add(flange);
  });
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 12).rotateZ(Math.PI / 2), nutMat);
  wheel.add(axle);
  [-1, 1].forEach((s) => {
    const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.002, 18).rotateZ(Math.PI / 2), nutMat);
    washer.position.x = s * 0.0615;
    wheel.add(washer);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.012, 6).rotateZ(Math.PI / 2), nutMat);
    nut.position.x = s * 0.068;
    wheel.add(nut);
  });

  // Freewheel cog on the drive side of the rear wheel
  if (cog) {
    const cogMesh = new THREE.Mesh(createGearGeometry(11, 0.027, 0.0215, 0.008), hubMat);
    cogMesh.position.x = 0.048;
    wheel.add(cogMesh);
  }

  // 32 cross-laced spokes with silver nipples
  const spokeR = majorR - 0.068;
  const flangeR = 0.028;
  for (let i = 0; i < 32; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const k = Math.floor(i / 2);
    const hubA = (k / 16) * TAU + (side > 0 ? 0 : TAU / 32);
    const lead = k % 2 === 0 ? 1 : -1;
    const rimA = hubA + lead * 0.62;

    const pHub = new THREE.Vector3(side * 0.034, Math.sin(hubA) * flangeR, Math.cos(hubA) * flangeR);
    const pRim = new THREE.Vector3(0, Math.sin(rimA) * spokeR, Math.cos(rimA) * spokeR);
    wheel.add(createTubeBetween(pHub, pRim, 0.0022, 0.0022, spokeMat, 6));

    const pNip = new THREE.Vector3(0, Math.sin(rimA) * (spokeR + 0.011), Math.cos(rimA) * (spokeR + 0.011));
    wheel.add(createTubeBetween(pRim, pNip, 0.0036, 0.0036, nipMat, 6));
  }

  return wheel;
}

// ============================================================
// SADDLE (wide tail, narrow nose, kicked-up ends)
// ============================================================
function createSaddleGeometry() {
  const geo = new THREE.SphereGeometry(1, 48, 28);
  const p = geo.attributes.position;
  const L = 0.125;
  const W = 0.072;
  const H = 0.03;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const zz = z * L; // negative = nose
    const nose = Math.max(0, -zz / L);
    const tail = Math.max(0, zz / L);
    const xx = x * W * (1 - 0.64 * Math.pow(nose, 1.4)) * (1 + 0.12 * tail);
    let yy = y > 0 ? y * H : y * H * 0.35;
    yy += 0.02 * tail * tail + 0.014 * nose * nose;
    if (y > 0) yy -= 0.006 * (1 - Math.abs(zz / L));
    p.setXYZ(i, xx, yy, zz);
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================
// PEDAL (platform w/ pins and spindle)
// ============================================================
function createPedal(side, mat, pinMat) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.016, 0.1), mat));
  [-0.043, 0.043].forEach((z) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.024, 0.014), mat);
    rail.position.z = z;
    g.add(rail);
  });
  const pinGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.006, 6);
  [-1, 1].forEach((sy) => {
    [-0.03, 0, 0.03].forEach((px) => {
      [-0.027, -0.009, 0.009, 0.027].forEach((pz) => {
        const pin = new THREE.Mesh(pinGeo, pinMat);
        pin.position.set(px, sy * 0.0105, pz);
        g.add(pin);
      });
    });
  });
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.046, 12).rotateZ(Math.PI / 2), pinMat);
  spindle.position.x = -Math.sign(side) * 0.023;
  g.add(spindle);
  return g;
}

// ============================================================
// MAIN BMX BUILDER  (UBXX - 16" splatter BMX)
// ============================================================
export function createMongooseBMX() {
  const rootGroup = new THREE.Group();

  // ---------- Materials ----------
  const splatterTex = createSplatterTexture();
  const treadTex = createTireTreadTexture(22);
  const gripBump = createGripBumpTexture();
  const chainTex = createChainTexture();

  const frameMat = new THREE.MeshPhysicalMaterial({
    map: splatterTex,
    color: 0xff5a00,
    roughness: 0.32,
    metalness: 0.1,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0xff5a00,
    bumpMap: gripBump,
    bumpScale: 0.9,
    roughness: 0.7,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161618,
    bumpMap: treadTex,
    bumpScale: 1.6,
    roughness: 0.9,
  });

  const glossBlackMat = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.25, metalness: 0.75 });
  const matteBlackMat = new THREE.MeshStandardMaterial({ color: 0x1e1e20, roughness: 0.7, metalness: 0.1 });
  const spokeMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.3, metalness: 0.85 });
  const nipMat = new THREE.MeshStandardMaterial({ color: 0xcfd1d6, roughness: 0.3, metalness: 0.9 });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x8e9096, roughness: 0.35, metalness: 0.9 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5, metalness: 0.2 });
  const chainDarkMat = new THREE.MeshStandardMaterial({ color: 0x4a4c52, roughness: 0.5, metalness: 0.6 });

  // ---------- Key geometry (forward = -Z, up = +Y, BB at origin) ----------
  const bbPos = new THREE.Vector3(0, 0, 0);
  const headBottom = new THREE.Vector3(0, 0.34, -0.44);
  const headTop = new THREE.Vector3(0, 0.47, -0.4);
  const seatCluster = new THREE.Vector3(0, 0.25, 0.12);
  const rearAxleRest = new THREE.Vector3(0, 0.02, 0.48);
  const frontAxleRest = new THREE.Vector3(0, 0.02, -0.56);

  const headAxis = new THREE.Vector3().subVectors(headTop, headBottom).normalize();
  const rakeQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), headAxis);

  // ============================================================
  // 1. FRONT TRIANGLE
  // ============================================================
  const chassisPivot = new THREE.Group();
  rootGroup.add(chassisPivot);

  // Bottom bracket shell, cups & spindle
  chassisPivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.088, 28).rotateZ(Math.PI / 2), frameMat));
  chassisPivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.108, 20).rotateZ(Math.PI / 2), glossBlackMat));
  chassisPivot.add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.17, 14).rotateZ(Math.PI / 2), glossBlackMat));

  // Head tube + black headset cups
  chassisPivot.add(createTubeBetween(headBottom, headTop, 0.028, 0.028, frameMat, 24));
  chassisPivot.add(
    createTubeBetween(
      headBottom.clone().addScaledVector(headAxis, -0.004),
      headBottom.clone().addScaledVector(headAxis, 0.012),
      0.0315,
      0.0315,
      glossBlackMat,
      24
    )
  );
  chassisPivot.add(
    createTubeBetween(
      headTop.clone().addScaledVector(headAxis, -0.012),
      headTop.clone().addScaledVector(headAxis, 0.004),
      0.0315,
      0.0315,
      glossBlackMat,
      24
    )
  );

  // Head tube badge (both sides)
  const badgeMat = new THREE.MeshStandardMaterial({
    map: createDecalTexture('U', {
      bg: '#0f0f10',
      color: '#ffffff',
      weight: '900',
      family: 'Arial Black, Impact, sans-serif',
      w: 256,
      h: 256,
      fill: 0.62,
    }),
    metalness: 0.5,
    roughness: 0.3,
  });
  [1, -1].forEach((s) => {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.07, 0.044), badgeMat);
    badge.position.set(s * 0.0305, 0.405, -0.42);
    badge.rotation.x = Math.atan2(headAxis.z, headAxis.y);
    chassisPivot.add(badge);
  });

  // Top tube (tapers toward the seat) + "UBXX" decal
  const ttHead = new THREE.Vector3(0, 0.445, -0.41);
  chassisPivot.add(createTubeBetween(ttHead, seatCluster, 0.02, 0.0235, frameMat, 24));
  addTubeDecal(
    chassisPivot,
    seatCluster,
    ttHead,
    0.68,
    0.1,
    0.0223,
    'UBXX',
    { color: '#111111', weight: '900', style: 'italic', family: 'Arial Black, Impact, Arial, sans-serif', spacing: 14, fill: 0.58 },
    1.4
  );

  // Down tube (thick) + "LEGION" decal
  const dtHead = new THREE.Vector3(0, 0.36, -0.43);
  chassisPivot.add(createTubeBetween(dtHead, bbPos, 0.026, 0.0275, frameMat, 24));
  addTubeDecal(
    chassisPivot,
    bbPos,
    dtHead,
    0.5,
    0.22,
    0.0268,
    'LEGION',
    { color: '#111111', weight: '900', family: 'Impact, Arial Black, sans-serif', spacing: 6, fill: 0.66 },
    1.7
  );

  // Head tube gusset (triangular web between head, top & down tubes)
  const gShape = new THREE.Shape();
  gShape.moveTo(-0.415, 0.44);
  gShape.lineTo(-0.3, 0.405);
  gShape.lineTo(-0.372, 0.327);
  gShape.closePath();
  const gussetGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.014, bevelEnabled: false });
  gussetGeo.translate(0, 0, -0.007);
  gussetGeo.rotateY(-Math.PI / 2);
  const gusset = new THREE.Mesh(gussetGeo, frameMat);
  gusset.castShadow = true;
  chassisPivot.add(gusset);

  // Seat tube, collar, clamp bolt
  const seatTubeTop = new THREE.Vector3(0, 0.29, 0.14);
  const seatDir = new THREE.Vector3().subVectors(seatTubeTop, bbPos).normalize();
  chassisPivot.add(createTubeBetween(bbPos, seatTubeTop, 0.0215, 0.0215, frameMat, 24));
  chassisPivot.add(
    createTubeBetween(
      seatTubeTop.clone().addScaledVector(seatDir, -0.022),
      seatTubeTop.clone().addScaledVector(seatDir, 0.012),
      0.0265,
      0.0265,
      frameMat,
      24
    )
  );
  const clampBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.034, 10).rotateZ(Math.PI / 2), glossBlackMat);
  clampBolt.position.set(0, seatTubeTop.y - 0.002, seatTubeTop.z + 0.027);
  chassisPivot.add(clampBolt);

  // Seatpost + pivotal saddle
  const postTop = new THREE.Vector3(0, 0.37, 0.17);
  chassisPivot.add(createTubeBetween(seatTubeTop.clone().addScaledVector(seatDir, -0.01), postTop, 0.0145, 0.0145, glossBlackMat));

  const saddleGroup = new THREE.Group();
  saddleGroup.position.copy(postTop);
  saddleGroup.rotation.x = 0.25; // nose-up BMX seat angle
  const saddleMesh = new THREE.Mesh(createSaddleGeometry(), matteBlackMat);
  saddleMesh.position.y = 0.034;
  saddleMesh.castShadow = true;
  saddleGroup.add(saddleMesh);
  [-0.022, 0.022].forEach((x) => {
    saddleGroup.add(createTubeBetween(new THREE.Vector3(x, 0.018, -0.09), new THREE.Vector3(x, 0.018, 0.1), 0.0045, 0.0045, glossBlackMat, 8));
  });
  const pivotBlock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.05), glossBlackMat);
  pivotBlock.position.y = 0.008;
  saddleGroup.add(pivotBlock);
  chassisPivot.add(saddleGroup);

  // Cable guides on the top tube + housing run to the rear brake
  const ttY = (z) => 0.445 - 0.368 * (z + 0.41);
  [-0.2, 0.03].forEach((z) => {
    const guide = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0028, 6, 14), frameMat);
    guide.position.set(0.026, ttY(z) + 0.004, z);
    chassisPivot.add(guide);
  });
  const brakeCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.035, 0.422, -0.415),
    new THREE.Vector3(0.03, ttY(-0.34) + 0.006, -0.34),
    new THREE.Vector3(0.027, ttY(-0.2) + 0.006, -0.2),
    new THREE.Vector3(0.027, ttY(-0.06) + 0.006, -0.06),
    new THREE.Vector3(0.028, ttY(0.05) + 0.006, 0.05),
    new THREE.Vector3(0.03, 0.268, 0.13),
    new THREE.Vector3(0.02, 0.3, 0.25),
    new THREE.Vector3(0.0, 0.318, 0.34),
  ]);
  chassisPivot.add(new THREE.Mesh(new THREE.TubeGeometry(brakeCableCurve, 48, 0.003, 8, false), cableMat));

  // ============================================================
  // 2. REAR SWINGARM (pivots at BB for rear suspension)
  // ============================================================
  const rearSwingarmGroup = new THREE.Group();
  rearSwingarmGroup.position.copy(bbPos);
  chassisPivot.add(rearSwingarmGroup);

  const localRearAxle = rearAxleRest.clone().sub(bbPos);
  const localSeatCluster = seatCluster.clone().sub(bbPos);

  [-1, 1].forEach((xs) => {
    // Chainstay: hugs the BB, then bows outside the tire, then back in to the dropout
    const cs = [
      new THREE.Vector3(xs * 0.03, 0, 0.02),
      new THREE.Vector3(xs * 0.032, 0.004, 0.085),
      new THREE.Vector3(xs * 0.072, 0.012, 0.215),
      new THREE.Vector3(xs * 0.072, 0.017, 0.345),
      new THREE.Vector3(xs * 0.058, localRearAxle.y, localRearAxle.z),
    ];
    rearSwingarmGroup.add(createTubeChain(cs, [0.0125, 0.0135, 0.0148, 0.0148, 0.016], frameMat));

    // Seatstay: slim, bows outside the tire
    const ss = [
      new THREE.Vector3(xs * 0.03, localSeatCluster.y, localSeatCluster.z),
      new THREE.Vector3(xs * 0.072, 0.17, 0.246),
      new THREE.Vector3(xs * 0.072, 0.106, 0.345),
      new THREE.Vector3(xs * 0.058, localRearAxle.y + 0.012, localRearAxle.z),
    ];
    rearSwingarmGroup.add(createTubeChain(ss, [0.012, 0.0125, 0.0125, 0.015], frameMat));

    // Rear dropout plate
    const dropout = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.052, 0.05), frameMat);
    dropout.position.set(xs * 0.058, localRearAxle.y, localRearAxle.z);
    dropout.castShadow = true;
    rearSwingarmGroup.add(dropout);
  });

  // Seatstay bridge arch + rear U-brake body (clears the tire)
  const archCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.071, 0.097, 0.36),
    new THREE.Vector3(-0.06, 0.21, 0.36),
    new THREE.Vector3(-0.035, 0.275, 0.36),
    new THREE.Vector3(0, 0.295, 0.36),
    new THREE.Vector3(0.035, 0.275, 0.36),
    new THREE.Vector3(0.06, 0.21, 0.36),
    new THREE.Vector3(0.071, 0.097, 0.36),
  ]);
  rearSwingarmGroup.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 36, 0.0095, 10, false), frameMat));
  const brakeBody = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.026, 0.036), glossBlackMat);
  brakeBody.position.set(0, 0.314, 0.36);
  rearSwingarmGroup.add(brakeBody);
  [-1, 1].forEach((s) => {
    rearSwingarmGroup.add(
      createTubeBetween(new THREE.Vector3(s * 0.022, 0.31, 0.36), new THREE.Vector3(s * 0.066, 0.2, 0.36), 0.0065, 0.0065, glossBlackMat, 10)
    );
  });

  // ============================================================
  // 3. DRIVETRAIN
  // ============================================================
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bbPos);
  chassisPivot.add(crankGroup);

  // Toothed front sprocket (30T, drive side)
  const sprocket = new THREE.Mesh(createGearGeometry(30, 0.0675, 0.0625, 0.005, 5, 0.011, 0.042, 0.016), glossBlackMat);
  sprocket.position.x = 0.048;
  crankGroup.add(sprocket);

  // Crank arms + platform pedals
  const pedalMeshes = [];
  [
    { side: 0.068, angle: -0.4 },
    { side: -0.068, angle: Math.PI - 0.4 },
  ].forEach(({ side, angle }) => {
    const armLen = 0.165;
    const endY = Math.sin(angle) * armLen;
    const endZ = Math.cos(angle) * armLen;
    crankGroup.add(createTubeBetween(new THREE.Vector3(side, 0, 0), new THREE.Vector3(side, endY, endZ), 0.0125, 0.0165, glossBlackMat));

    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 20).rotateZ(Math.PI / 2), glossBlackMat);
    boss.position.set(side, 0, 0);
    crankGroup.add(boss);
    const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.012, 16).rotateZ(Math.PI / 2), glossBlackMat);
    eye.position.set(side, endY, endZ);
    crankGroup.add(eye);

    const pedal = createPedal(side, matteBlackMat, glossBlackMat);
    pedal.position.set(side + (side > 0 ? 0.045 : -0.045), endY, endZ);
    crankGroup.add(pedal);
    pedalMeshes.push(pedal);
  });

  // Chain: top & bottom runs + wraps around the sprocket and the rear cog
  const chainX = 0.048;
  const frontPitchR = 0.0645;
  const rearPitchR = 0.0235;
  rearSwingarmGroup.add(
    createChainRun(new THREE.Vector3(chainX, frontPitchR, 0), new THREE.Vector3(chainX, localRearAxle.y + rearPitchR, localRearAxle.z), chainTex)
  );
  rearSwingarmGroup.add(
    createChainRun(new THREE.Vector3(chainX, -frontPitchR, 0), new THREE.Vector3(chainX, localRearAxle.y - rearPitchR, localRearAxle.z), chainTex)
  );
  const frontArc = createChainArc(frontPitchR, true, chainDarkMat);
  frontArc.position.set(chainX, 0, 0);
  rearSwingarmGroup.add(frontArc);
  const rearArc = createChainArc(rearPitchR, false, chainDarkMat);
  rearArc.position.set(chainX, localRearAxle.y, localRearAxle.z);
  rearSwingarmGroup.add(rearArc);

  // ============================================================
  // 4. STEERING + FRONT FORK
  // ============================================================
  // steeringPivot holds the head-tube rake; steeringGroup is what actually turns.
  const steeringPivot = new THREE.Group();
  steeringPivot.position.copy(headTop);
  steeringPivot.quaternion.copy(rakeQuat);
  chassisPivot.add(steeringPivot);

  const steeringGroup = new THREE.Group();
  steeringPivot.add(steeringGroup);

  // Headset spacers + top-load stem with 4-bolt faceplate
  const spacer = new THREE.Mesh(new THREE.CylinderGeometry(0.0245, 0.0245, 0.016, 20), glossBlackMat);
  spacer.position.y = 0.008;
  steeringGroup.add(spacer);
  const steerClamp = new THREE.Mesh(new THREE.CylinderGeometry(0.0235, 0.0235, 0.036, 20), glossBlackMat);
  steerClamp.position.set(0, 0.034, 0);
  steeringGroup.add(steerClamp);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.034, 0.06), glossBlackMat);
  stem.position.set(0, 0.033, -0.02);
  steeringGroup.add(stem);
  const barClamp = new THREE.Mesh(new THREE.CylinderGeometry(0.0195, 0.0195, 0.05, 20).rotateZ(Math.PI / 2), glossBlackMat);
  barClamp.position.set(0, 0.042, -0.042);
  steeringGroup.add(barClamp);
  const faceplate = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.04, 0.008), glossBlackMat);
  faceplate.position.set(0, 0.042, -0.058);
  steeringGroup.add(faceplate);
  [-0.017, 0.017].forEach((bx) => {
    [0.029, 0.055].forEach((by) => {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0036, 0.006, 8).rotateX(Math.PI / 2), nutMat);
      bolt.position.set(bx, by, -0.063);
      steeringGroup.add(bolt);
    });
  });
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.006, 16), nutMat);
  topCap.position.set(0, 0.054, -0.005);
  steeringGroup.add(topCap);

  // 2-piece BMX bars (tall, upswept, backswept) + crossbar
  const barGroup = new THREE.Group();
  barGroup.position.set(0, 0.042, -0.042);
  steeringGroup.add(barGroup);

  const makeBarCurve = (s) =>
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(s * 0.07, 0.004, 0),
      new THREE.Vector3(s * 0.125, 0.05, 0.004),
      new THREE.Vector3(s * 0.152, 0.13, 0.012),
      new THREE.Vector3(s * 0.18, 0.185, 0.024),
      new THREE.Vector3(s * 0.215, 0.21, 0.036),
      new THREE.Vector3(s * 0.34, 0.225, 0.06),
    ]);

  [-1, 1].forEach((s) => {
    const curve = makeBarCurve(s);
    barGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.0125, 12, false), glossBlackMat));

    // Rubber chevron grips along the final stretch of the bar, with a flange at the inner end
    const end = curve.getPointAt(1);
    const tan = curve.getTangentAt(1).normalize();
    const gripStart = end.clone().addScaledVector(tan, -0.12);
    barGroup.add(createTubeBetween(gripStart, end, 0.0165, 0.0165, gripMat, 24));
    barGroup.add(createTubeBetween(gripStart.clone().addScaledVector(tan, -0.001), gripStart.clone().addScaledVector(tan, 0.004), 0.0235, 0.0235, gripMat, 24));
    const capEnd = new THREE.Mesh(new THREE.SphereGeometry(0.0165, 16, 10), gripMat);
    capEnd.position.copy(end);
    barGroup.add(capEnd);

    // Right-hand rear brake lever + perch
    if (s > 0) {
      const perch = gripStart.clone().addScaledVector(tan, 0.022);
      const perchMesh = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.024, 0.026), glossBlackMat);
      perchMesh.position.copy(perch).add(new THREE.Vector3(0, 0.002, -0.014));
      barGroup.add(perchMesh);

      const p0 = perch.clone().add(new THREE.Vector3(0, 0.006, -0.026));
      const p1 = p0.clone().add(new THREE.Vector3(-0.04, 0.0, -0.022));
      const p2 = p1.clone().add(new THREE.Vector3(-0.05, -0.004, -0.012));
      const p3 = p2.clone().add(new THREE.Vector3(-0.016, -0.018, -0.004));
      const leverCurve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      barGroup.add(new THREE.Mesh(new THREE.TubeGeometry(leverCurve, 20, 0.0052, 8, false), glossBlackMat));

      // Brake cable: leaves the lever, loops around the bars, drops to the head tube
      const cableCurve = new THREE.CatmullRomCurve3([
        perch.clone().add(new THREE.Vector3(0, 0.002, -0.026)),
        new THREE.Vector3(0.26, 0.19, -0.08),
        new THREE.Vector3(0.22, 0.07, -0.17),
        new THREE.Vector3(0.12, -0.05, -0.12),
        new THREE.Vector3(0.05, -0.095, -0.02),
        new THREE.Vector3(0.035, -0.092, 0.042),
      ]);
      barGroup.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 56, 0.0032, 8, false), cableMat));
    }
  });

  // Crossbar + orange "UBXX" logo on the front
  barGroup.add(createTubeBetween(new THREE.Vector3(-0.15, 0.13, 0.012), new THREE.Vector3(0.15, 0.13, 0.012), 0.0095, 0.0095, glossBlackMat));
  const barLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.1, 0.018),
    new THREE.MeshBasicMaterial({
      map: createDecalTexture('UBXX', {
        color: '#ff8c24',
        weight: '900',
        style: 'italic',
        family: 'Arial Black, Impact, Arial, sans-serif',
        spacing: 10,
        w: 1024,
        h: 184,
        fill: 0.7,
      }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  barLogo.position.set(0.05, 0.13, 0.0022);
  barLogo.rotation.y = Math.PI; // faces forward
  barGroup.add(barLogo);

  // Fork: orange crown + fat upper legs (fixed to steering)
  const forkCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.14, 20).rotateZ(Math.PI / 2), frameMat);
  forkCrown.position.set(0, -0.15, -0.003);
  steeringGroup.add(forkCrown);
  const crownSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0265, 0.0265, 0.028, 22), frameMat);
  crownSleeve.position.set(0, -0.146, 0);
  steeringGroup.add(crownSleeve);

  [-1, 1].forEach((s) => {
    steeringGroup.add(
      createTubeBetween(new THREE.Vector3(s * 0.056, -0.15, -0.003), new THREE.Vector3(s * 0.056, -0.29, -0.009), 0.0205, 0.0225, frameMat, 22)
    );
  });

  // Lower fork legs + dropouts (slide for front suspension). Dropouts land on the front axle.
  const axleLocal = frontAxleRest.clone().sub(headTop).applyQuaternion(rakeQuat.clone().invert());
  const frontLowerForkGroup = new THREE.Group();
  steeringGroup.add(frontLowerForkGroup);

  [-1, 1].forEach((s) => {
    const pts = [
      new THREE.Vector3(s * 0.056, -0.27, -0.008),
      new THREE.Vector3(s * 0.055, -0.34, -0.013),
      new THREE.Vector3(s * 0.054, -0.41, -0.019),
      new THREE.Vector3(s * 0.0535, axleLocal.y + 0.018, axleLocal.z),
    ];
    frontLowerForkGroup.add(createTubeChain(pts, [0.0195, 0.0185, 0.017, 0.0155], frameMat));

    const frontDropout = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.052, 0.042), frameMat);
    frontDropout.position.set(s * 0.058, axleLocal.y + 0.004, axleLocal.z);
    frontDropout.castShadow = true;
    frontLowerForkGroup.add(frontDropout);
  });

  // ============================================================
  // 5. WHEELS (added to the scene by the caller; physics drives them)
  // ============================================================
  const wheelRadius = 0.255;
  const wheelMats = { tireMat, rimMat: glossBlackMat, hubMat: glossBlackMat, spokeMat, nipMat, nutMat };
  const frontWheelMesh = createBMXWheel(wheelRadius, wheelMats);
  const rearWheelMesh = createBMXWheel(wheelRadius, wheelMats, { cog: true });

  // Shadows on everything
  rootGroup.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // ============================================================
  // LIVE RIG ANIMATION SYNC
  // ============================================================
  function updateRig({
    steerAngle = 0,
    frontCompression = 0, // meters compressed (0 = full extension)
    rearCompression = 0, // meters compressed
    wheelSpinDelta = 0,
    leanAngle = 0,
  }) {
    // 1. Steer handlebars & fork (rake is held by steeringPivot, so it is never overwritten)
    steeringGroup.rotation.y = steerAngle;

    // 2. Slide lower fork legs up along the steering axis
    frontLowerForkGroup.position.y = frontCompression;

    // 3. Pivot rear swingarm around the bottom bracket
    rearSwingarmGroup.rotation.x = -rearCompression * 2.1;

    // 4. Spin crankset & keep pedals level
    crankGroup.rotation.x += wheelSpinDelta * 0.55;
    pedalMeshes.forEach((pedal) => {
      pedal.rotation.x = -crankGroup.rotation.x;
    });

    // 5. Carving lean
    chassisPivot.rotation.z = THREE.MathUtils.lerp(chassisPivot.rotation.z, leanAngle, 0.15);
  }

  function setFrameColor(color) {
    frameMat.color.set(color);
    gripMat.color.set(color);
  }

  return {
    rootGroup,
    frontWheelMesh,
    rearWheelMesh,
    wheelRadius,
    updateRig,
    setFrameColor,
  };
}

// Alias with the new brand name (same function, same return shape)
export const createUBXXBMX = createMongooseBMX;