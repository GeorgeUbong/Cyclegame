import * as THREE from 'three';

// --- PROCEDURAL JERSEY & HELMET TEXTURES ---
function createJerseyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Black upper torso & royal blue lower waist/sleeve accents
  ctx.fillStyle = '#141619';
  ctx.fillRect(0, 0, 512, 340);

  const blueGrad = ctx.createLinearGradient(0, 320, 0, 512);
  blueGrad.addColorStop(0, '#141619');
  blueGrad.addColorStop(0.35, '#1949a8');
  blueGrad.addColorStop(1, '#123885');
  ctx.fillStyle = blueGrad;
  ctx.fillRect(0, 320, 512, 192);

  // White athletic chest graphics
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 44px Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GIANT', 256, 205);

  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(140, 222, 232, 6);

  ctx.fillStyle = '#d1d5db';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('FACTORY OFF-ROAD TEAM', 256, 246);

  // Back pocket stripe
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 410, 512, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSleeveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141619';
  ctx.fillRect(0, 0, 256, 175);

  // Royal blue cuff band
  ctx.fillStyle = '#1949a8';
  ctx.fillRect(0, 175, 256, 81);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 26px Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GIANT', 128, 110);

  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('MAXXIS', 128, 222);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- TWO-BONE ANALYTICAL IK SOLVER ---
// Positions Upper Limb (A -> Joint) and Lower Limb (Joint -> B) cleanly in 3D
function solveTwoBoneIK(rootPos, targetPos, bendDirHint, len1, len2) {
  const diff = new THREE.Vector3().subVectors(targetPos, rootPos);
  const maxReach = (len1 + len2) * 0.992;
  const minReach = Math.abs(len1 - len2) + 0.01;
  const dist = THREE.MathUtils.clamp(diff.length(), minReach, maxReach);

  const dir = diff.clone().normalize();

  // Law of cosines for angle at root shoulder/hip
  const cosAngle = THREE.MathUtils.clamp(
    (len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist),
    -1,
    1
  );
  const angle = Math.acos(cosAngle);

  // Orthonormal bend plane
  const bendAxis = new THREE.Vector3().crossVectors(dir, bendDirHint).normalize();
  if (bendAxis.lengthSq() < 0.001) {
    bendAxis.set(1, 0, 0);
  }
  const orthoBend = new THREE.Vector3().crossVectors(bendAxis, dir).normalize();

  const jointPos = rootPos
    .clone()
    .addScaledVector(dir, Math.cos(angle) * len1)
    .addScaledVector(orthoBend, Math.sin(angle) * len1);

  return jointPos;
}

// ============================================================
// SCULPTING HELPERS
// ============================================================

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Smoothly sample a list of numbers at fractional index f
function sampleSeries(arr, f) {
  const n = arr.length;
  if (n === 1) return arr[0];
  const i = Math.min(n - 2, Math.max(0, Math.floor(f)));
  const t = Math.min(1, Math.max(0, f - i));
  return catmull(arr[Math.max(0, i - 1)], arr[i], arr[i + 1], arr[Math.min(n - 1, i + 2)], t);
}

// Piecewise smooth multiplier along a limb: [[t, multiplier], ...]
function sampleProfile(profile, t) {
  if (!profile) return 1;
  const n = profile.length;
  if (t <= profile[0][0]) return profile[0][1];
  if (t >= profile[n - 1][0]) return profile[n - 1][1];
  let i = 0;
  while (i < n - 2 && t > profile[i + 1][0]) i++;
  const u = (t - profile[i][0]) / (profile[i + 1][0] - profile[i][0]);
  return catmull(
    profile[Math.max(0, i - 1)][1],
    profile[i][1],
    profile[i + 1][1],
    profile[Math.min(n - 1, i + 2)][1],
    u
  );
}

// Loft smooth super-elliptical cross-sections along +Y.
// sections (ascending y): { y, rx, rz, cx?, cz?, n? }  (n = squareness, 2 = ellipse)
// u runs around the body (u = 0.5 faces -Z, the front), v runs bottom -> top.
function loftY(sections, opts = {}) {
  const { radial = 28, sub = 4, capBottom = false, capTop = false, lipBottom = 0, lipTop = 0 } = opts;
  const n = sections.length;
  const get = (key, d = 0) => sections.map((s) => (s[key] !== undefined ? s[key] : d));
  const ys = get('y');
  const rxs = get('rx');
  const rzs = get('rz');
  const cxs = get('cx');
  const czs = get('cz');
  const ns = get('n', 2);
  const yMin = ys[0];
  const yMax = ys[n - 1];
  const total = (n - 1) * sub + 1;

  const rings = [];
  for (let k = 0; k < total; k++) {
    const f = k / sub;
    rings.push({
      y: sampleSeries(ys, f),
      rx: Math.max(0.0006, sampleSeries(rxs, f)),
      rz: Math.max(0.0006, sampleSeries(rzs, f)),
      cx: sampleSeries(cxs, f),
      cz: sampleSeries(czs, f),
      n: Math.max(1.6, sampleSeries(ns, f)),
      kind: 0,
    });
  }
  if (lipBottom) {
    const r = rings[0];
    rings.unshift({ ...r, y: r.y - 0.0008, rx: Math.max(0.0006, r.rx - lipBottom), rz: Math.max(0.0006, r.rz - lipBottom) });
  }
  if (lipTop) {
    const r = rings[rings.length - 1];
    rings.push({ ...r, y: r.y + 0.0008, rx: Math.max(0.0006, r.rx - lipTop), rz: Math.max(0.0006, r.rz - lipTop) });
  }
  if (capBottom) {
    const r = rings[0];
    rings.unshift({ ...r, y: r.y - 0.0006, rx: 0.0001, rz: 0.0001, kind: -1 });
  }
  if (capTop) {
    const r = rings[rings.length - 1];
    rings.push({ ...r, y: r.y + 0.0006, rx: 0.0001, rz: 0.0001, kind: 1 });
  }

  const stride = radial + 1;
  const positions = new Float32Array(rings.length * stride * 3);
  const uvs = new Float32Array(rings.length * stride * 2);
  const indices = [];

  rings.forEach((r, k) => {
    const v = Math.min(1, Math.max(0, (r.y - yMin) / (yMax - yMin || 1)));
    const e = 2 / r.n;
    for (let i = 0; i <= radial; i++) {
      const th = (i / radial) * Math.PI * 2;
      const s = Math.sin(th);
      const c = Math.cos(th);
      const sx = Math.sign(s) * Math.pow(Math.abs(s), e);
      const sz = Math.sign(c) * Math.pow(Math.abs(c), e);
      const idx = k * stride + i;
      positions[idx * 3] = r.cx + r.rx * sx;
      positions[idx * 3 + 1] = r.y;
      positions[idx * 3 + 2] = r.cz + r.rz * sz;
      uvs[idx * 2] = i / radial;
      uvs[idx * 2 + 1] = v;
    }
  });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < radial; i++) {
      const a = k * stride + i;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // smooth the seam + flatten the caps
  const nor = geo.attributes.normal;
  rings.forEach((r, k) => {
    const a = k * stride;
    const b = a + radial;
    if (r.kind !== 0) {
      for (let i = 0; i <= radial; i++) nor.setXYZ(a + i, 0, r.kind, 0);
    } else {
      const v = new THREE.Vector3(nor.getX(a) + nor.getX(b), nor.getY(a) + nor.getY(b), nor.getZ(a) + nor.getZ(b)).normalize();
      nor.setXYZ(a, v.x, v.y, v.z);
      nor.setXYZ(b, v.x, v.y, v.z);
    }
  });
  nor.needsUpdate = true;
  return geo;
}

// Muscled, tapered limb. Origin at the top joint, extends along +Z (so .lookAt() aims it).
// The same call with tStart/tEnd/inflate builds a sleeve / shorts / sock shell that
// hugs the skin limb exactly.
function createLimbMesh(rTop, rBottom, length, material, opts = {}) {
  const {
    profile = null,
    ex = 1,
    ey = 0.93,
    tStart = 0,
    tEnd = 1,
    inflate = 0,
    twist = 0,
    capStart = true,
    capEnd = true,
    lipStart = 0,
    lipEnd = 0,
    steps = 14,
  } = opts;

  const count = Math.max(4, Math.round(steps * (tEnd - tStart)));
  const sections = [];
  for (let j = count; j >= 0; j--) {
    const t = tStart + (tEnd - tStart) * (j / count);
    const r = (rTop + (rBottom - rTop) * t) * sampleProfile(profile, t) + inflate;
    sections.push({ y: -t * length, rx: r * ex, rz: r * ey, n: 2 });
  }
  const geo = loftY(sections, {
    radial: 24,
    sub: 2,
    capBottom: capEnd,
    capTop: capStart,
    lipBottom: lipEnd,
    lipTop: lipStart,
  });
  geo.rotateX(-Math.PI / 2);
  if (twist) geo.rotateZ(twist);

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function aimLimb(obj, startPos, endPos) {
  obj.position.copy(startPos);
  // lookAt expects a world-space target; positions here are in riderGroup space
  const target = obj.parent ? obj.parent.localToWorld(endPos.clone()) : endPos;
  obj.lookAt(target);
}

// Average the normals across the UV seam of a SphereGeometry
function fixSphereSeam(geo, wSeg, hSeg) {
  const n = geo.attributes.normal;
  for (let iy = 0; iy <= hSeg; iy++) {
    const a = iy * (wSeg + 1);
    const b = a + wSeg;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
}

// Simple tube between two points (for frames, straps, temple arms)
function tubeBetween(p1, p2, r, material, radial = 8) {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, radial), material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

// ============================================================
// SCULPTED HEAD (skull, brow, cheek taper, squared jaw, chin)
// ============================================================
function createHeadGeometry() {
  const W = 40;
  const H = 32;
  const geo = new THREE.SphereGeometry(1, W, H);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i); // front of the face is -Z

    let X = x * 0.073;
    let Y = y * 0.095;
    let Z = z * 0.084;

    const low = Math.max(0, -y); // 0 -> 1 toward the chin
    X *= 1 - 0.34 * Math.pow(low, 1.4); // face narrows toward the chin
    Z *= 1 - 0.14 * Math.pow(low, 2);

    // squarer jaw angles
    const jaw = Math.max(0, -y - 0.12) * Math.max(0, Math.abs(x) - 0.3);
    X *= 1 + 0.12 * jaw;
    Z += 0.006 * jaw;

    // chin projection
    if (z < 0 && y < -0.35) Z -= 0.01 * Math.pow((-y - 0.35) / 0.65, 1.3) * -z;

    // brow ridge
    if (z < -0.4 && y > 0.05 && y < 0.5) Z -= 0.006 * Math.sin(((y - 0.05) / 0.45) * Math.PI) * -z;

    // longer back of the skull
    if (z > 0) Z += 0.008 * z * (0.5 + 0.5 * Math.max(0, y));

    p.setXYZ(i, X, 0.105 + Y, -0.008 + Z);
  }
  geo.computeVertexNormals();
  fixSphereSeam(geo, W, H);
  return geo;
}

// Lower-face shell (short stubble like the reference rider)
function createStubbleGeometry(headGeo) {
  const pos = headGeo.attributes.position;
  const idx = headGeo.index.array;
  const keep = [];
  const test = (i) => pos.getY(i) < 0.082 && pos.getY(i) > 0.012 && pos.getZ(i) < 0.012;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    if (test(a) && test(b) && test(c)) keep.push(a, b, c);
  }
  const g = headGeo.clone();
  g.setIndex(keep);
  const gp = g.attributes.position;
  const gn = g.attributes.normal;
  for (let i = 0; i < gp.count; i++) {
    gp.setXYZ(i, gp.getX(i) + gn.getX(i) * 0.0009, gp.getY(i) + gn.getY(i) * 0.0009, gp.getZ(i) + gn.getZ(i) * 0.0009);
  }
  return g;
}

// ============================================================
// SCULPTED HAND: palm, four wrapped fingers, thumb (wraps the BMX grip)
// The hand origin is the grip centre; the bar axis is local X.
// ============================================================
function createHand(side, skinMat) {
  const g = new THREE.Group();

  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skinMat);
  palm.scale.set(0.044, 0.018, 0.034);
  palm.position.set(0, 0.031, 0.008);
  g.add(palm);

  // Back of hand / knuckle ridge
  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMat);
  knuckle.scale.set(0.043, 0.014, 0.014);
  knuckle.position.set(0, 0.03, -0.018);
  g.add(knuckle);

  // inner -> outer: index, middle, ring, pinky
  const tubes = [0.0098, 0.0102, 0.0095, 0.0082];
  const arcs = [1.35, 1.38, 1.36, 1.28];
  for (let k = 0; k < 4; k++) {
    const geo = new THREE.TorusGeometry(0.0255 + k * 0.0003, tubes[k], 8, 18, arcs[k] * Math.PI);
    geo.rotateZ(-0.75 * Math.PI);
    geo.rotateY(Math.PI / 2);
    const finger = new THREE.Mesh(geo, skinMat);
    finger.position.x = side * (-0.031 + 0.0207 * k);
    g.add(finger);
  }

  // Thumb wraps the other way, under the grip
  const thumbGeo = new THREE.TorusGeometry(0.0275, 0.0105, 8, 14, 0.95 * Math.PI);
  thumbGeo.rotateZ(0.95 * Math.PI);
  thumbGeo.rotateY(Math.PI / 2);
  const thumb = new THREE.Mesh(thumbGeo, skinMat);
  thumb.position.x = -side * 0.046;
  g.add(thumb);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skinMat);
  thenar.scale.set(0.016, 0.015, 0.022);
  thenar.position.set(-side * 0.034, 0.024, 0.012);
  g.add(thenar);

  return g;
}

// ============================================================
// SCULPTED CYCLING SHOE (toe box, instep, raised collar, sole, velcro straps)
// Origin at the centre of the shoe, toe toward -Z (same footprint as before).
// ============================================================
function createShoe(upperMat, soleMat, strapMat) {
  const g = new THREE.Group();
  const bot = -0.017;

  // [lengthwise position heel -> toe, half-width, top height]
  const prof = [
    [-0.0825, 0.006, 0.004],
    [-0.074, 0.022, 0.022],
    [-0.055, 0.03, 0.036],
    [-0.03, 0.032, 0.038],
    [-0.005, 0.032, 0.031],
    [0.02, 0.033, 0.025],
    [0.045, 0.035, 0.018],
    [0.068, 0.029, 0.012],
    [0.08, 0.014, 0.006],
  ];
  const upperGeo = loftY(
    prof.map(([y, hw, top]) => ({ y, rx: hw, rz: (top - bot) / 2, cz: (top + bot) / 2, n: 2.8 })),
    { radial: 28, sub: 3, capBottom: true, capTop: true }
  );
  upperGeo.rotateX(-Math.PI / 2);
  g.add(new THREE.Mesh(upperGeo, upperMat));

  const soleProf = [
    [-0.085, 0.012],
    [-0.078, 0.024],
    [-0.05, 0.032],
    [0, 0.034],
    [0.045, 0.037],
    [0.07, 0.031],
    [0.083, 0.016],
    [0.087, 0.006],
  ];
  const soleGeo = loftY(
    soleProf.map(([y, hw]) => ({ y, rx: hw, rz: 0.0035, cz: -0.02, n: 2.4 })),
    { radial: 24, sub: 3, capBottom: true, capTop: true }
  );
  soleGeo.rotateX(-Math.PI / 2);
  g.add(new THREE.Mesh(soleGeo, soleMat));

  // Velcro straps over the instep
  [
    { z: -0.03, top: 0.0225, w: 0.066 },
    { z: -0.055, top: 0.0155, w: 0.06 },
  ].forEach(({ z, top, w }) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.004, 0.012), strapMat);
    strap.position.set(0, top + 0.0012, z);
    g.add(strap);
  });

  return g;
}

// --- MAIN RIDER BUILDER ---
export function createBMXRider() {
  const riderGroup = new THREE.Group();

  // Materials matching skin tone & cycling kit
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc98a63, // Warm sunlit tan skin tone
    roughness: 0.62,
    metalness: 0.02,
  });

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(),
    roughness: 0.72,
  });

  const sleeveMat = new THREE.MeshStandardMaterial({
    map: createSleeveTexture(),
    roughness: 0.72,
  });

  const shortsMat = new THREE.MeshStandardMaterial({
    color: 0x16171a, // Matte black cycling bib shorts
    roughness: 0.82,
  });

  const sockMat = new THREE.MeshStandardMaterial({
    color: 0x121315,
    roughness: 0.85,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x26282c, // Dark charcoal MTB/cycling shoes
    roughness: 0.55,
    metalness: 0.15,
  });

  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0x2d3035, // Matte dark grey vented helmet
    roughness: 0.38,
    metalness: 0.25,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x2b2416, // Amber-smoke shield sunglasses
    roughness: 0.12,
    metalness: 0.85,
    side: THREE.DoubleSide,
  });

  // small detail materials
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.9 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x6b7078, roughness: 0.7 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xb06c58, roughness: 0.55 });
  const stubbleMat = new THREE.MeshStandardMaterial({
    color: 0x33241b,
    roughness: 1,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // --- 1. PELVIS & ATHLETIC V-TAPER TORSO ---
  const pelvisGroup = new THREE.Group();
  // Positioned right on top of the pivotal saddle
  pelvisGroup.position.set(0, 0.42, 0.17);
  riderGroup.add(pelvisGroup);

  // Hips, glutes & bib-short waist
  const pelvisMesh = new THREE.Mesh(
    loftY(
      [
        { y: -0.085, rx: 0.062, rz: 0.06, cz: 0.004, n: 2 },
        { y: -0.05, rx: 0.112, rz: 0.082, cz: 0.01, n: 2.2 },
        { y: -0.005, rx: 0.128, rz: 0.09, cz: 0.008, n: 2.3 },
        { y: 0.035, rx: 0.122, rz: 0.085, cz: 0.004, n: 2.3 },
        { y: 0.065, rx: 0.114, rz: 0.08, cz: 0.002, n: 2.2 },
      ],
      { radial: 32, sub: 4, capBottom: true, capTop: true }
    ),
    shortsMat
  );
  pelvisMesh.castShadow = true;
  pelvisGroup.add(pelvisMesh);

  // Spine / Torso leaning forward toward BMX handlebars
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.04, 0);
  torsoGroup.rotation.x = -0.44; // Athletic forward attack lean
  pelvisGroup.add(torsoGroup);

  // Lofted V-taper: narrow waist -> ribcage -> pecs -> shoulder line -> trapezius slope -> neck
  const chestMesh = new THREE.Mesh(
    loftY(
      [
        { y: -0.05, rx: 0.118, rz: 0.084, cz: 0.004, n: 2.2 },
        { y: 0.01, rx: 0.11, rz: 0.079, cz: 0.004, n: 2.2 },
        { y: 0.09, rx: 0.128, rz: 0.088, cz: 0.0, n: 2.3 },
        { y: 0.17, rx: 0.15, rz: 0.097, cz: -0.002, n: 2.5 },
        { y: 0.25, rx: 0.166, rz: 0.101, cz: -0.004, n: 2.6 },
        { y: 0.318, rx: 0.172, rz: 0.093, cz: 0.0, n: 2.5 },
        { y: 0.352, rx: 0.12, rz: 0.074, cz: 0.004, n: 2.3 },
        { y: 0.378, rx: 0.062, rz: 0.056, cz: 0.006, n: 2.1 },
        { y: 0.392, rx: 0.048, rz: 0.047, cz: 0.006, n: 2 },
      ],
      { radial: 36, sub: 4, capBottom: true, capTop: true }
    ),
    jerseyMat
  );
  chestMesh.castShadow = true;
  torsoGroup.add(chestMesh);

  // Shoulder Deltoid Caps
  [-0.165, 0.165].forEach((xSide) => {
    const delt = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), sleeveMat);
    delt.scale.set(0.058, 0.066, 0.056);
    delt.position.set(xSide, 0.34, 0);
    delt.castShadow = true;
    torsoGroup.add(delt);
  });

  // --- 2. HEAD, VENTED HELMET & CYCLING SUNGLASSES ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.39, -0.01);
  // Counter-pitch head upward so rider looks ahead down the trail
  headGroup.rotation.x = 0.38;
  torsoGroup.add(headGroup);

  // Neck with trapezius flare
  const neck = new THREE.Mesh(
    loftY(
      [
        { y: -0.02, rx: 0.056, rz: 0.052, cz: 0.004, n: 2 },
        { y: 0.0, rx: 0.046, rz: 0.044, cz: 0.004, n: 2 },
        { y: 0.03, rx: 0.041, rz: 0.042, cz: 0.003, n: 2 },
        { y: 0.065, rx: 0.04, rz: 0.043, cz: 0.001, n: 2 },
      ],
      { radial: 20, sub: 3, capTop: true }
    ),
    skinMat
  );
  neck.castShadow = true;
  headGroup.add(neck);

  // Sculpted cranium, brow, cheek taper and jaw
  const headGeo = createHeadGeometry();
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Short stubble over the jaw and cheeks
  headGroup.add(new THREE.Mesh(createStubbleGeometry(headGeo), stubbleMat));

  // Ears
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 12), skinMat);
    ear.scale.set(0.01, 0.026, 0.018);
    ear.position.set(s * 0.073, 0.103, 0.004);
    ear.rotation.z = s * 0.12;
    headGroup.add(ear);
  });

  // Nose (bridge, tip, wings)
  const noseBridge = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), skinMat);
  noseBridge.scale.set(0.011, 0.024, 0.016);
  noseBridge.position.set(0, 0.092, -0.081);
  noseBridge.rotation.x = 0.35;
  headGroup.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 12, 10), skinMat);
  noseTip.position.set(0, 0.077, -0.09);
  headGroup.add(noseTip);
  [-1, 1].forEach((s) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 10, 8), skinMat);
    wing.position.set(s * 0.0095, 0.075, -0.083);
    headGroup.add(wing);
  });

  // Lips
  const lips = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), lipMat);
  lips.scale.set(0.022, 0.0065, 0.011);
  lips.position.set(0, 0.049, -0.074);
  headGroup.add(lips);

  // Wrap-around shield sunglasses: curved lens, semi-rimless top frame, nose bridge, temple arms
  const lensArc = 2.1;
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.084, 0.04, 32, 1, true, Math.PI - lensArc / 2, lensArc),
    visorMat
  );
  lens.position.set(0, 0.112, -0.008);
  headGroup.add(lens);

  const rimGeo = new THREE.TorusGeometry(0.0885, 0.0032, 6, 28, lensArc);
  rimGeo.rotateZ(-Math.PI / 2 - lensArc / 2);
  rimGeo.rotateX(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, sockMat);
  rim.position.set(0, 0.133, -0.008);
  headGroup.add(rim);

  [-1, 1].forEach((s) => {
    headGroup.add(
      tubeBetween(new THREE.Vector3(s * 0.0745, 0.12, -0.05), new THREE.Vector3(s * 0.078, 0.12, 0.034), 0.0035, sockMat)
    );
    const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), sockMat);
    pad.scale.set(0.004, 0.011, 0.006);
    pad.position.set(s * 0.012, 0.094, -0.088);
    headGroup.add(pad);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.006, 0.008), sockMat);
  bridge.position.set(0, 0.123, -0.095);
  headGroup.add(bridge);

  // Vented helmet: low at the back & temples, rim rises above the glasses at the brow
  const helmetGroup = new THREE.Group();
  helmetGroup.position.set(0, 0.112, -0.002);
  helmetGroup.scale.set(0.95, 1.05, 1.12);
  helmetGroup.rotation.x = 0.3;
  headGroup.add(helmetGroup);

  const helmetR = 0.098;
  const shellGeo = new THREE.SphereGeometry(helmetR, 44, 28, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const helmetShell = new THREE.Mesh(shellGeo, helmetMat);
  helmetShell.castShadow = true;
  helmetGroup.add(helmetShell);

  // padded rim
  const rimY = helmetR * Math.cos(Math.PI * 0.55);
  const rimR = helmetR * Math.sin(Math.PI * 0.55);
  const helmetRim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.0045, 8, 40).rotateX(Math.PI / 2), sockMat);
  helmetRim.position.y = rimY;
  helmetGroup.add(helmetRim);

  // Raised aero ridges that follow the shell from brow to nape
  [-0.05, -0.017, 0.017, 0.05].forEach((xo) => {
    const rr = helmetR + 0.003;
    const r = Math.sqrt(rr * rr - xo * xo);
    const pts = [];
    for (let a = -72; a <= 72; a += 12) {
      const t = (a * Math.PI) / 180;
      pts.push(new THREE.Vector3(xo, r * Math.cos(t), r * Math.sin(t)));
    }
    const ridge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.0065, 6, false), helmetMat);
    ridge.castShadow = true;
    helmetGroup.add(ridge);
  });

  // Rear retention dial
  const dial = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.02, 0.012), sockMat);
  dial.position.set(0, -0.012, 0.094);
  dial.rotation.x = -0.45;
  helmetGroup.add(dial);

  // Chin strap V-yoke
  [-1, 1].forEach((s) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.078, 0.13, -0.012),
      new THREE.Vector3(s * 0.076, 0.098, -0.012),
      new THREE.Vector3(s * 0.052, 0.062, -0.03),
      new THREE.Vector3(s * 0.026, 0.036, -0.05),
    ]);
    headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0038, 6, false), sockMat));
  });

  // --- 3. ARTICULATED ARMS (SLEEVED BICEPS + FOREARMS + HANDS ON GRIPS) ---
  const upperArmLen = 0.23;
  const forearmLen = 0.22;

  const upperArmProfile = [
    [0, 1.0],
    [0.2, 1.07],
    [0.45, 1.1],
    [0.75, 0.92],
    [1, 0.82],
  ];
  const forearmProfile = [
    [0, 1.0],
    [0.2, 1.1],
    [0.5, 0.97],
    [1, 0.9],
  ];

  // Muscular skin arm with a short sleeve and blue cuff (like the reference jersey)
  function createUpperArm(side) {
    const g = new THREE.Group();
    g.add(createLimbMesh(0.046, 0.038, upperArmLen, skinMat, { profile: upperArmProfile, ey: 0.94 }));
    g.add(
      createLimbMesh(0.046, 0.038, upperArmLen, sleeveMat, {
        profile: upperArmProfile,
        ey: 0.94,
        tStart: 0,
        tEnd: 0.56,
        inflate: 0.0035,
        lipEnd: 0.0035,
        capStart: false,
        capEnd: false,
        twist: -side * 0.75 * Math.PI,
      })
    );
    return g;
  }

  // Forearm stops just short of the grip centre so it sits under the hand
  function createForearm() {
    const g = new THREE.Group();
    g.add(createLimbMesh(0.036, 0.026, forearmLen - 0.022, skinMat, { profile: forearmProfile, ey: 0.9 }));
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), skinMat);
    g.add(elbow);
    return g;
  }

  const leftUpperArm = createUpperArm(-1);
  const leftForearm = createForearm();
  const leftHand = createHand(-1, skinMat);

  const rightUpperArm = createUpperArm(1);
  const rightForearm = createForearm();
  const rightHand = createHand(1, skinMat);

  riderGroup.add(leftUpperArm, leftForearm, leftHand, rightUpperArm, rightForearm, rightHand);

  // --- 4. ARTICULATED LEGS (THIGHS, SHINS WITH SOCKS, CYCLING SHOES) ---
  const thighLen = 0.31;
  const shinLen = 0.31;

  const thighProfile = [
    [0, 1.0],
    [0.3, 1.07],
    [0.65, 1.0],
    [1, 0.86],
  ];
  const shinProfile = [
    [0, 0.98],
    [0.18, 1.12],
    [0.4, 1.07],
    [0.7, 0.93],
    [1, 0.9],
  ];

  // Muscular thigh with black shorts ending above the knee
  function createThigh() {
    const g = new THREE.Group();
    g.add(createLimbMesh(0.068, 0.052, thighLen, skinMat, { profile: thighProfile, ey: 0.96 }));
    g.add(
      createLimbMesh(0.068, 0.052, thighLen, shortsMat, {
        profile: thighProfile,
        ey: 0.96,
        tStart: 0,
        tEnd: 0.66,
        inflate: 0.0045,
        lipEnd: 0.0045,
        capStart: false,
        capEnd: false,
      })
    );
    return g;
  }

  // Calf with bare knee and a crew sock
  function createShin() {
    const g = new THREE.Group();
    g.add(createLimbMesh(0.046, 0.031, shinLen, skinMat, { profile: shinProfile, ey: 0.95 }));
    g.add(
      createLimbMesh(0.046, 0.031, shinLen, sockMat, {
        profile: shinProfile,
        ey: 0.95,
        tStart: 0.42,
        tEnd: 1,
        inflate: 0.003,
        lipStart: 0.003,
        capStart: false,
        capEnd: false,
      })
    );
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.045, 18, 14), skinMat);
    knee.scale.set(1, 1.08, 0.98);
    g.add(knee);
    return g;
  }

  // Left Leg (Plants on ground when idle; pedals when riding)
  const leftThigh = createThigh();
  const leftShinGroup = createShin();
  const leftShoe = createShoe(shoeMat, soleMat, strapMat);

  // Right Leg (Always stays on right pedal)
  const rightThigh = createThigh();
  const rightShinGroup = createShin();
  const rightShoe = createShoe(shoeMat, soleMat, strapMat);

  riderGroup.add(leftThigh, leftShinGroup, leftShoe, rightThigh, rightShinGroup, rightShoe);

  riderGroup.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  stubbleMatSafe(stubbleMat);

  // --- 5. PER-FRAME POSE & IK ANIMATION UPDATE ---
  // Smooth blend between 0 (Idle: left foot on ground) and 1 (Riding: both feet pedaling)
  let rideBlend = 0;

  function updateRider({
    crankAngle = 0,
    steerAngle = 0,
    frontCompression = 0,
    rearCompression = 0,
    motionFactor = 0, // 0 = stationary idle, >0 = active riding
    chassisHeight = 0.45,
    dt = 0.016,
  }) {
    // Smoothly transition between Idle Foot-Down stance and Active Pedaling
    const targetPose = motionFactor > 0.03 ? 1.0 : 0.0;
    rideBlend = THREE.MathUtils.lerp(rideBlend, targetPose, Math.min(dt * 6.5, 1));

    // Slight body shift: leans subtly left toward planted foot when idle, centers when riding
    const idleHipShiftX = (1 - rideBlend) * -0.028;
    const idleHipRoll = (1 - rideBlend) * 0.06;
    const pedalBobY = Math.abs(Math.sin(crankAngle)) * 0.014 * rideBlend;

    pelvisGroup.position.set(
      idleHipShiftX,
      0.415 - rearCompression * 0.35 + pedalBobY,
      0.17
    );
    pelvisGroup.rotation.z = idleHipRoll;

    // Torso absorbs bumps and leans slightly into turns
    torsoGroup.rotation.x = -0.44 - (frontCompression - rearCompression) * 0.65;
    torsoGroup.rotation.y = steerAngle * 0.25;
    headGroup.rotation.y = -steerAngle * 0.15;

    riderGroup.updateMatrixWorld(true);

    // --- ARM IK: HANDS LOCKED TO BMX HANDLEBAR GRIPS ---
    // Approximate handlebar grip locations in bike local space (accounting for steer & fork compression)
    const gripY = 0.67 - frontCompression * 0.4;
    const gripZ = -0.44;
    const gripHalfSpan = 0.275;

    const leftGripTarget = new THREE.Vector3(
      -gripHalfSpan * Math.cos(steerAngle) + gripZ * Math.sin(steerAngle) * 0.15,
      gripY,
      gripZ - gripHalfSpan * Math.sin(steerAngle)
    );
    const rightGripTarget = new THREE.Vector3(
      gripHalfSpan * Math.cos(steerAngle) - gripZ * Math.sin(steerAngle) * 0.15,
      gripY,
      gripZ + gripHalfSpan * Math.sin(steerAngle)
    );

    const leftShoulderWorld = new THREE.Vector3(-0.165, 0.34, 0);
    torsoGroup.localToWorld(leftShoulderWorld);
    riderGroup.worldToLocal(leftShoulderWorld);

    const rightShoulderWorld = new THREE.Vector3(0.165, 0.34, 0);
    torsoGroup.localToWorld(rightShoulderWorld);
    riderGroup.worldToLocal(rightShoulderWorld);

    // Elbows flare slightly outward and backward
    const leftElbow = solveTwoBoneIK(
      leftShoulderWorld,
      leftGripTarget,
      new THREE.Vector3(-0.65, -0.3, 0.7),
      upperArmLen,
      forearmLen
    );
    const rightElbow = solveTwoBoneIK(
      rightShoulderWorld,
      rightGripTarget,
      new THREE.Vector3(0.65, -0.3, 0.7),
      upperArmLen,
      forearmLen
    );

    aimLimb(leftUpperArm, leftShoulderWorld, leftElbow);
    aimLimb(leftForearm, leftElbow, leftGripTarget);
    leftHand.position.copy(leftGripTarget);
    leftHand.rotation.y = steerAngle;

    aimLimb(rightUpperArm, rightShoulderWorld, rightElbow);
    aimLimb(rightForearm, rightElbow, rightGripTarget);
    rightHand.position.copy(rightGripTarget);
    rightHand.rotation.y = steerAngle;

    // --- LEG IK: PEDALING vs IDLE FOOT-ON-GROUND ---
    const armLen = 0.165;
    const rightCrankAngle = crankAngle - 0.4;
    const leftCrankAngle = crankAngle + Math.PI - 0.4;

    // Right Pedal Position (Rider's right foot stays on pedal at all times)
    const rightPedalTarget = new THREE.Vector3(
      0.115,
      Math.sin(rightCrankAngle) * armLen + 0.022,
      Math.cos(rightCrankAngle) * armLen
    );

    // Left Pedal Position (Used during active riding)
    const leftPedalTarget = new THREE.Vector3(
      -0.115,
      Math.sin(leftCrankAngle) * armLen + 0.022,
      Math.cos(leftCrankAngle) * armLen
    );

    // Left Ground Support Position (Planted firmly on the dirt road when idle)
    const groundLocalY = -chassisHeight + 0.024;
    const leftGroundTarget = new THREE.Vector3(
      -0.25,
      groundLocalY,
      0.06
    );

    // Blend Left Foot smoothly between Ground Support (idle) and Left Pedal (riding)
    const activeLeftFootTarget = leftGroundTarget.clone().lerp(leftPedalTarget, rideBlend);

    // Hip Joint Positions in riderGroup local space
    const leftHipPos = new THREE.Vector3(-0.085, -0.02, -0.02);
    pelvisGroup.localToWorld(leftHipPos);
    riderGroup.worldToLocal(leftHipPos);

    const rightHipPos = new THREE.Vector3(0.085, -0.02, -0.02);
    pelvisGroup.localToWorld(rightHipPos);
    riderGroup.worldToLocal(rightHipPos);

    // Knees bend forward (-Z) and slightly outward
    const leftKnee = solveTwoBoneIK(
      leftHipPos,
      activeLeftFootTarget,
      new THREE.Vector3(-0.18, 0.15, -0.95),
      thighLen,
      shinLen
    );
    const rightKnee = solveTwoBoneIK(
      rightHipPos,
      rightPedalTarget,
      new THREE.Vector3(0.18, 0.15, -0.95),
      thighLen,
      shinLen
    );

    aimLimb(leftThigh, leftHipPos, leftKnee);
    aimLimb(leftShinGroup, leftKnee, activeLeftFootTarget);
    leftShoe.position.copy(activeLeftFootTarget).add(new THREE.Vector3(0, 0.01, -0.025));
    // Angle shoe outward slightly when planted on the ground, straight forward on pedal
    leftShoe.rotation.y = (1 - rideBlend) * 0.28;
    leftShoe.rotation.x = rideBlend * Math.cos(leftCrankAngle) * 0.18;

    aimLimb(rightThigh, rightHipPos, rightKnee);
    aimLimb(rightShinGroup, rightKnee, rightPedalTarget);
    rightShoe.position.copy(rightPedalTarget).add(new THREE.Vector3(0, 0.01, -0.025));
    rightShoe.rotation.x = Math.cos(rightCrankAngle) * 0.18;
  }

  return {
    riderGroup,
    updateRider,
  };
}

// The stubble shell is a transparent overlay, so it must not cast shadows
function stubbleMatSafe(mat) {
  mat.shadowSide = THREE.FrontSide;
}