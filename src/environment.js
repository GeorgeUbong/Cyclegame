import * as THREE from 'three';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ============================================================
// SMALL UTILITIES (seeded RNG, value noise, smoothstep)
// ============================================================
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

function hash2(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440670441);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let xf = x - xi;
  let yf = y - yi;
  xf = xf * xf * (3 - 2 * xf);
  yf = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

function fbm2(x, y, oct = 3) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x * f + i * 13.7, y * f + i * 7.1);
    n += a;
    f *= 2.03;
    a *= 0.5;
  }
  return s / n;
}

function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  let xf = x - xi;
  let yf = y - yi;
  let zf = z - zi;
  xf = xf * xf * (3 - 2 * xf);
  yf = yf * yf * (3 - 2 * yf);
  zf = zf * zf * (3 - 2 * zf);
  const c000 = hash3(xi, yi, zi);
  const c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi);
  const c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1);
  const c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1);
  const c111 = hash3(xi + 1, yi + 1, zi + 1);
  const x00 = c000 + (c100 - c000) * xf;
  const x10 = c010 + (c110 - c010) * xf;
  const x01 = c001 + (c101 - c001) * xf;
  const x11 = c011 + (c111 - c011) * xf;
  const y0 = x00 + (x10 - x00) * yf;
  const y1 = x01 + (x11 - x01) * yf;
  return y0 + (y1 - y0) * zf;
}

function fbm3(x, y, z, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise3(x * f + i * 11.3, y * f + i * 5.7, z * f + i * 3.1);
    n += a;
    f *= 2.03;
    a *= 0.5;
  }
  return s / n;
}

// GLSL-style smoothstep(edge0, edge1, x). Works with edge0 > edge1 too.
function sstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ============================================================
// 1. SKY: hazy blue-grey horizon, flat-based cumulus bank, layered high cloud
//    (all clouds are 3D noise on the view direction, so there is no seam or pole pinch)
// ============================================================
const SKY_STOPS = [
  [-90, 159, 161, 134],
  [-4, 169, 173, 160],
  [0, 188, 199, 211], // pale haze right at the horizon
  [1.3, 0, 0, 0], // darker blue band under the cloud bank (filled per pixel)
  [5, 148, 170, 202],
  [25, 136, 164, 202],
  [90, 117, 146, 192],
];

function skyGradient(e, dark, out) {
  SKY_STOPS[3][1] = 166 + (111 - 166) * dark;
  SKY_STOPS[3][2] = 181 + (136 - 181) * dark;
  SKY_STOPS[3][3] = 201 + (173 - 201) * dark;
  let i = 0;
  while (i < SKY_STOPS.length - 2 && e > SKY_STOPS[i + 1][0]) i++;
  const a = SKY_STOPS[i];
  const b = SKY_STOPS[i + 1];
  const t = Math.min(1, Math.max(0, (e - a[0]) / (b[0] - a[0])));
  out[0] = a[1] + (b[1] - a[1]) * t;
  out[1] = a[2] + (b[2] - a[2]) * t;
  out[2] = a[3] + (b[3] - a[3]) * t;
}

function createSteppeSkyTexture(sunDir, W = 2048) {
  const H = W / 2;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const sx = sunDir.x;
  const sy = sunDir.y;
  const sz = sunDir.z;

  // ---- base gradient ----
  const img = ctx.createImageData(W, H);
  const px = img.data;
  const col = [0, 0, 0];
  for (let j = 0; j < H; j++) {
    const theta = ((j + 0.5) / H) * Math.PI;
    const eDeg = 90 - theta / DEG;
    const st = Math.sin(theta);
    const perPixel = eDeg > -0.5 && eDeg < 6;
    if (!perPixel) skyGradient(eDeg, 0.5, col);
    for (let i = 0; i < W; i++) {
      if (perPixel) {
        const phi = ((i + 0.5) / W) * TAU;
        const dark = fbm3(-Math.cos(phi) * st * 1.7 + 3.1, 1.3, Math.sin(phi) * st * 1.7, 2);
        skyGradient(eDeg, sstep(0.3, 0.7, dark), col);
      }
      const idx = (j * W + i) * 4;
      px[idx] = col[0];
      px[idx + 1] = col[1];
      px[idx + 2] = col[2];
      px[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // ---- layer A: high layered cloud (computed at low res, upscaled) ----
  const gw = W / 2;
  const gh = H / 4; // covers zenith -> horizon
  const aCanvas = document.createElement('canvas');
  aCanvas.width = gw;
  aCanvas.height = gh;
  const aCtx = aCanvas.getContext('2d');
  const aImg = aCtx.createImageData(gw, gh);
  const ad = aImg.data;
  for (let j = 0; j < gh; j++) {
    const theta = ((j + 0.5) / gh) * (Math.PI / 2);
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    const eDeg = 90 - theta / DEG;
    const ramp = sstep(3, 14, eDeg);
    for (let i = 0; i < gw; i++) {
      const idx = (j * gw + i) * 4;
      if (ramp <= 0) {
        ad[idx + 3] = 0;
        continue;
      }
      const phi = ((i + 0.5) / gw) * TAU;
      const dx = -Math.cos(phi) * st;
      const dz = Math.sin(phi) * st;
      const n = fbm3(dx * 3.4, ct * 10, dz * 3.4, 4);
      const n2 = fbm3(dx * 7 + 9, ct * 18, dz * 7, 3);
      const cov = sstep(0.46, 0.72, n);
      const tone = sstep(0.3, 0.75, n2);
      ad[idx] = 169 + (230 - 169) * tone;
      ad[idx + 1] = 179 + (234 - 179) * tone;
      ad[idx + 2] = 198 + (241 - 198) * tone;
      ad[idx + 3] = cov * ramp * 0.82 * 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  ctx.drawImage(aCanvas, 0, 0, gw, gh, 0, 0, W, H / 2);

  // ---- layer B: cumulus bank hugging the horizon (flat bases, bright billowing tops) ----
  const rowStart = Math.floor(((90 - 28) / 180) * H);
  const rowEnd = Math.floor(H / 2);
  const bh = rowEnd - rowStart;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = W;
  bCanvas.height = bh;
  const bCtx = bCanvas.getContext('2d');
  const bImg = bCtx.createImageData(W, bh);
  const bd = bImg.data;

  const FX = 11;
  const FY = 26;
  const cumDensity = (x, z, eDeg, top, base) => {
    const t = (eDeg - base) / (top - base);
    if (t <= 0 || t > 1.05) return 0;
    const s = sstep(0, 0.1, t) * (1 - sstep(0.45, 1.0, t));
    const n = fbm3(x * FX, eDeg * DEG * FY, z * FX, 5);
    return sstep(0, 0.25, n * 0.95 + s * 0.55 - 0.46);
  };

  for (let j = 0; j < bh; j++) {
    const row = rowStart + j;
    const theta = ((row + 0.5) / H) * Math.PI;
    const st = Math.sin(theta);
    const dy = Math.cos(theta);
    const eDeg = 90 - theta / DEG;
    for (let i = 0; i < W; i++) {
      const idx = (j * W + i) * 4;
      const phi = ((i + 0.5) / W) * TAU;
      const dx = -Math.cos(phi) * st;
      const dz = Math.sin(phi) * st;

      const az = noise3(dx * 2.0 + 5.1, 3.3, dz * 2.0 - 2.2);
      const top = 7 + 16 * sstep(0.3, 0.8, az) + 4 * sstep(0.1, -0.9, dz);
      const base = 1.15 + 0.5 * noise3(dx * 5, 7.7, dz * 5);

      if (eDeg < base || eDeg > top * 1.05) {
        bd[idx + 3] = 0;
        continue;
      }
      const dens = cumDensity(dx, dz, eDeg, top, base);
      if (dens <= 0.003) {
        bd[idx + 3] = 0;
        continue;
      }

      // Sample toward the sun to find which side of each billow is lit
      const sd = dx * sx + dy * sy + dz * sz;
      let tx = sx - dx * sd;
      let ty = sy - dy * sd;
      let tz = sz - dz * sd;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      const dens2 = cumDensity(dx + tx * 0.03, dz + tz * 0.03, eDeg + (ty * 0.03) / DEG, top, base);

      let light = Math.min(1, Math.max(0, 0.58 + 1.7 * (dens - dens2)));
      const t = (eDeg - base) / (top - base);
      light *= 0.5 + 0.5 * sstep(0, 0.4, t); // darker flat undersides
      const k = Math.pow(light, 0.8);
      let r = 142 + (255 - 142) * k;
      let g = 154 + (254 - 154) * k;
      let b = 176 + (251 - 176) * k;
      if (light > 0.85) {
        const w = (light - 0.85) / 0.15;
        r += (255 - r) * 0.5 * w;
        g += (246 - g) * 0.5 * w;
        b += (232 - b) * 0.5 * w;
      }
      bd[idx] = r;
      bd[idx + 1] = g;
      bd[idx + 2] = b;
      bd[idx + 3] = Math.min(1, dens * 1.5) * 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  ctx.drawImage(bCanvas, 0, rowStart);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ============================================================
// 2. GROUND DETAIL TEXTURES (neutral colour + bump, so the ground feels moderately rough)
//    Colour comes from vertex colours + shader; these only add tiling micro-detail.
// ============================================================
function createGroundDetailTextures(size = 1024) {
  const rng = makeRng(20240611);
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return c;
  };
  const cCanvas = mk();
  const bCanvas = mk();
  const c = cCanvas.getContext('2d');
  const b = bCanvas.getContext('2d');

  c.fillStyle = '#ebe7da';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);

  // draw a feature and its wrapped copies so the tile is seamless
  const wrap = (x, y, m, fn) => {
    const ox = x < m ? size : x > size - m ? -size : 0;
    const oy = y < m ? size : y > size - m ? -size : 0;
    fn(x, y);
    if (ox) fn(x + ox, y);
    if (oy) fn(x, y + oy);
    if (ox && oy) fn(x + ox, y + oy);
  };

  const blob = (ctx, x, y, r, rgba0, rgba1) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba0);
    g.addColorStop(1, rgba1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  };

  // grass tussocks
  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 8 + rng() * 20;
    const dark = rng() > 0.45;
    wrap(x, y, r, (px, py) => {
      blob(c, px, py, r, dark ? 'rgba(120,116,96,0.24)' : 'rgba(255,252,238,0.30)', 'rgba(0,0,0,0)');
      blob(b, px, py, r, 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0)');
    });
  }
  // bare pits between tufts
  for (let i = 0; i < 700; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 3 + rng() * 6;
    wrap(x, y, r, (px, py) => {
      blob(c, px, py, r, 'rgba(90,84,70,0.38)', 'rgba(0,0,0,0)');
      blob(b, px, py, r, 'rgba(0,0,0,0.38)', 'rgba(0,0,0,0)');
    });
  }
  // dry blades / fibres
  c.lineCap = 'round';
  b.lineCap = 'round';
  const fibreCols = ['rgba(118,112,92,0.38)', 'rgba(255,250,230,0.40)', 'rgba(190,180,150,0.38)'];
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const ang = -Math.PI / 2 + (rng() - 0.5) * 1.3;
    const len = 5 + rng() * 12;
    const ci = Math.floor(rng() * 3);
    const lw = 0.7 + rng() * 0.9;
    wrap(x, y, len, (px, py) => {
      const ex = px + Math.cos(ang) * len;
      const ey = py + Math.sin(ang) * len;
      c.strokeStyle = fibreCols[ci];
      c.lineWidth = lw;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(ex, ey);
      c.stroke();
      b.strokeStyle = ci === 0 ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.3)';
      b.lineWidth = lw;
      b.beginPath();
      b.moveTo(px, py);
      b.lineTo(ex, ey);
      b.stroke();
    });
  }
  // little pebbles / soil crumbs
  for (let i = 0; i < 260; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.5 + rng() * 2;
    wrap(x, y, r + 2, (px, py) => {
      c.fillStyle = 'rgba(80,74,60,0.35)';
      c.beginPath();
      c.ellipse(px + 1, py + 1, r, r * 0.8, 0, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(214,207,186,0.9)';
      c.beginPath();
      c.ellipse(px, py, r, r * 0.8, 0, 0, TAU);
      c.fill();
      blob(b, px, py, r * 1.4, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)');
    });
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 8;

  return { map, bump };
}

// ============================================================
// 3. GRASS TUFT / TALL STALK TEXTURES (neutral grey-white, tinted per instance)
// ============================================================
function createGrassTuftTexture() {
  const W = 256;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const rng = makeRng(77);

  for (let i = 0; i < 110; i++) {
    const bx = 128 + (rng() + rng() + rng() - 1.5) * 60;
    const h = 70 + rng() * 150;
    const lean = (rng() - 0.5) * 110;
    const tipX = bx + lean;
    const tipY = H - h;
    const w = 2.2 + rng() * 2.6;
    const cpX = bx + lean * 0.25 + (rng() - 0.5) * 10;
    const cpY = H - h * 0.55;

    const g = ctx.createLinearGradient(0, H, 0, tipY);
    g.addColorStop(0, 'rgb(118,118,106)');
    g.addColorStop(0.5, 'rgb(205,203,190)');
    g.addColorStop(1, 'rgb(246,242,226)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - w, H);
    ctx.quadraticCurveTo(cpX - w * 0.6, cpY, tipX, tipY);
    ctx.quadraticCurveTo(cpX + w * 0.6, cpY, bx + w, H);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createStalkTexture() {
  const W = 128;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  const rng = makeRng(311);
  ctx.lineCap = 'round';

  for (let i = 0; i < 7; i++) {
    const bx = 24 + rng() * 80;
    const topY = 18 + rng() * 60;
    const tipX = bx + (rng() - 0.5) * 36;
    const g = ctx.createLinearGradient(0, H, 0, topY);
    g.addColorStop(0, 'rgb(150,150,134)');
    g.addColorStop(1, 'rgb(244,240,222)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.8 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(bx, H);
    ctx.quadraticCurveTo(bx + (tipX - bx) * 0.2, H * 0.55, tipX, topY);
    ctx.stroke();

    // feathery seed head
    ctx.lineWidth = 1.1;
    for (let k = 0; k < 11; k++) {
      const a = -Math.PI / 2 + (k / 10 - 0.5) * 1.1;
      const len = 14 + rng() * 14;
      ctx.beginPath();
      ctx.moveTo(tipX, topY + 6);
      ctx.lineTo(tipX + Math.cos(a) * len, topY + 6 + Math.sin(a) * len);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCrossedQuadGeometry(w, h) {
  const hw = w / 2;
  const y0 = -0.02; // sink slightly into the ground
  const positions = new Float32Array([
    -hw, y0, 0, hw, y0, 0, hw, h + y0, 0, -hw, h + y0, 0,
    0, y0, -hw, 0, y0, hw, 0, h + y0, hw, 0, h + y0, -hw,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  const normals = new Float32Array(8 * 3);
  for (let i = 0; i < 8; i++) normals[i * 3 + 1] = 1; // up-facing normals so tufts shade like the ground
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return geo;
}

// ============================================================
// 4. GROUND SHADER PATCH
//    Adds, in world/pattern space (so it never tiles and always scrolls with the track):
//    - fine meadow variation: silver wormwood, straw, dark green tufts, bare soil
//    - sandy road with ragged grassy edges, golden dry-grass fringe, two wheel ruts
// ============================================================
function patchGroundShader(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSteppePos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSteppePos = transformed;');

    const pars = /* glsl */ `
      uniform float uSteppeScroll;
      uniform float uTrackX;
      uniform float uRoadHalf;
      uniform float uPathK;
      uniform float uPathAmp;
      uniform vec3 uRoad;
      uniform vec3 uRut;
      uniform vec3 uFringe;
      uniform vec3 uSilver;
      uniform vec3 uDarkGreen;
      uniform vec3 uSoil;
      varying vec3 vSteppePos;

      float st_h(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float st_vn(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = st_h(i);
        float b = st_h(i + vec2(1.0, 0.0));
        float c = st_h(i + vec2(0.0, 1.0));
        float d = st_h(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float st_fbm(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          s += a * st_vn(p);
          p = p * 2.03 + vec2(17.1, 9.2);
          a *= 0.5;
        }
        return s / 0.9375;
      }
      float st_pathCenter(float z) {
        float t = (z - uSteppeScroll) * uPathK;
        return uTrackX + sin(t) * uPathAmp + sin(t * 2.0 + 1.3) * uPathAmp * 0.28;
      }
    `;

    const body = /* glsl */ `
      {
        vec3 meadowBase = diffuseColor.rgb;
        vec2 sp = vec2(vSteppePos.x, vSteppePos.z - uSteppeScroll);
        float cx = st_pathCenter(vSteppePos.z);
        float dxr = vSteppePos.x - cx;

        // ---- meadow micro variation ----
        float cl = st_fbm(sp * 1.9);
        float fine = st_vn(sp * 22.0);
        float stk = st_vn(vec2(sp.x * 9.0, sp.y * 2.2) + 4.0);
        float silver = smoothstep(0.50, 0.78, st_fbm(vec2(sp.x * 0.45, sp.y * 0.30) + 3.1));
        float tuft = smoothstep(0.74, 0.92, st_vn(sp * 2.6 + 11.0));
        float soil = smoothstep(0.80, 0.96, st_vn(sp * 1.25 + 2.0));

        vec3 m = meadowBase * (0.78 + 0.42 * cl) * (0.86 + 0.26 * fine) * (0.92 + 0.16 * stk);
        m = mix(m, uSilver * (0.85 + 0.3 * fine), silver * 0.45);
        m = mix(m, uDarkGreen * (0.8 + 0.4 * fine), tuft * 0.5);
        m = mix(m, uSoil, soil * 0.35);

        // ---- road: ragged edge ----
        float ragged = (st_fbm(vec2(sp.y * 1.1, sp.x * 0.7)) - 0.5) * 0.9
                     + (st_vn(vec2(sp.y * 6.0, sp.x * 3.5)) - 0.5) * 0.25;
        float d = abs(dxr) - uRoadHalf + ragged;
        float roadMask = 1.0 - smoothstep(-0.12, 0.10, d);

        // golden dry-grass fringe just outside the road
        float fr = (1.0 - smoothstep(0.0, 1.25, d)) * smoothstep(-0.2, 0.15, d);
        fr *= 0.55 + 0.45 * st_vn(vec2(sp.y * 4.0, sp.x * 2.0) + 5.0);
        m = mix(m, uFringe * (0.8 + 0.4 * fine) * (0.85 + 0.3 * cl), fr * 0.85);

        // ---- road surface: pale sandy dust, two wheel ruts, faint streaks ----
        float rd = dxr + (st_vn(vec2(sp.y * 0.7, 3.0)) - 0.5) * 0.35;
        float gL = (rd + 0.74) / 0.20;
        float gR = (rd - 0.74) / 0.20;
        float rut = clamp(exp(-gL * gL) + exp(-gR * gR), 0.0, 1.0);
        float gC = rd / 0.42;
        float crown = exp(-gC * gC);

        vec3 road = uRoad * (0.90 + 0.18 * st_fbm(sp * vec2(5.0, 3.0)));
        road *= 0.94 + 0.10 * st_vn(sp * 48.0);
        road *= 1.0 - 0.10 * st_vn(vec2(sp.x * 14.0, sp.y * 0.9));
        road = mix(road, uRut, rut * 0.65);
        road *= 1.0 + 0.05 * crown;

        // grass creeping onto the road edge
        float creep = smoothstep(-0.6, -0.05, d) * smoothstep(0.55, 0.8, st_vn(sp * 5.0)) * 0.8;
        road = mix(road, m, creep);

        diffuseColor.rgb = mix(m, road, roadMask);
      }
    `;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + pars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + body);
  };
  material.customProgramCacheKey = () => 'steppe-ground-v2';
}

// ============================================================
// 5. MAIN ENVIRONMENT BUILDER
// ============================================================
export function createSteppeEnvironment(scene, options = {}) {
  const {
    terrainWidth = 75,
    terrainDepth = 75,
    trackOffsetX = 0, // centre of the dirt road (shift right to match the photo)
    trackWidth = 2.6, // road is ~1.2x this wide with its ragged edges
    grassCount = 4200,
    stalkCount = 800,
    treeCount = 360,
    groundRoughness = 0.85, // strength of the ground bump (0 = smooth, 1.5 = very rough)
    textureTileSize = 4, // metres covered by one detail-texture tile
    pathAmplitude = 1.2, // how much the road meanders
    skyResolution = 2048, // 1024 = faster start-up, 4096 = crisper clouds
    fogDensity = 0.011,
    sunIntensity = 1.7,
    hemiIntensity = 1.3,
  } = options;

  const envGroup = new THREE.Group();
  scene.add(envGroup);

  const sunPos = new THREE.Vector3(18, 28, -14);
  const sunDir = sunPos.clone().normalize();

  // Everything periodic (road path, grass wrap) shares this period so nothing pops.
  const grassDepth = terrainDepth * 0.9;
  const halfDepth = grassDepth / 2;
  const pathPeriod = grassDepth;
  const pathK = TAU / pathPeriod;
  const scrollWrap = pathPeriod * 40; // keeps shader floats precise on long rides
  const roadHalf = trackWidth * 0.62;

  const pathCenterAt = (z, scrollZ = 0) => {
    const t = (z - scrollZ) * pathK;
    return trackOffsetX + Math.sin(t) * pathAmplitude + Math.sin(t * 2 + 1.3) * pathAmplitude * 0.28;
  };

  // ---------- A. Sky dome, haze & fog ----------
  const fogColor = new THREE.Color(0xb2b8b8);
  const skyTex = createSteppeSkyTexture(sunDir, skyResolution);
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 48, 32),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
  );
  skyDome.renderOrder = -1000;
  skyDome.frustumCulled = false;
  envGroup.add(skyDome);

  scene.background = fogColor.clone();
  scene.fog = new THREE.FogExp2(fogColor, fogDensity);

  // ---------- B. Light: soft, slightly overcast daylight ----------
  const hemiLight = new THREE.HemisphereLight(0xcfdcec, 0x8a8468, hemiIntensity);
  envGroup.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff6e6, sunIntensity);
  sunLight.position.copy(sunPos);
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
  sunLight.shadow.normalBias = 0.02;
  sunLight.shadow.radius = 2.5;
  envGroup.add(sunLight);

  // ---------- C. Ground material (rough, bump-mapped, shader-detailed) ----------
  const { map: groundMap, bump: groundBump } = createGroundDetailTextures(1024);
  const repU = terrainWidth / textureTileSize;
  const repV = terrainDepth / textureTileSize;
  groundMap.repeat.set(repU, repV);
  groundBump.repeat.set(repU, repV);

  const groundUniforms = {
    uSteppeScroll: { value: 0 },
    uTrackX: { value: trackOffsetX },
    uRoadHalf: { value: roadHalf },
    uPathK: { value: pathK },
    uPathAmp: { value: pathAmplitude },
    uRoad: { value: new THREE.Color('#d0b99a') }, // pale sandy-pink dirt
    uRut: { value: new THREE.Color('#a68e72') }, // darker packed wheel tracks
    uFringe: { value: new THREE.Color('#aa9c6a') }, // golden dry grass beside the road
    uSilver: { value: new THREE.Color('#bfc4b2') }, // silver wormwood
    uDarkGreen: { value: new THREE.Color('#5e6b4b') },
    uSoil: { value: new THREE.Color('#b5a68a') },
  };

  const groundMaterial = new THREE.MeshStandardMaterial({
    map: groundMap,
    bumpMap: groundBump,
    bumpScale: groundRoughness,
    vertexColors: true,
    roughness: 0.97,
    metalness: 0.0,
  });
  patchGroundShader(groundMaterial, groundUniforms);

  // Broad colour of the meadow: sage <-> silver <-> straw <-> olive bands running across the view
  const cSage = new THREE.Color('#97a085');
  const cSilver = new THREE.Color('#b0b5a1');
  const cStraw = new THREE.Color('#bfb07c');
  const cOlive = new THREE.Color('#8a8a68');
  const tmpColor = new THREE.Color();

  function applySteppeVertexColors(geometry, scrollZ = 0) {
    const pos = geometry.attributes.position;
    let colAttr = geometry.attributes.color;
    if (!colAttr || colAttr.count !== pos.count) {
      colAttr = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
      geometry.setAttribute('color', colAttr);
    }

    groundUniforms.uSteppeScroll.value = scrollZ % scrollWrap;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i) - scrollZ;

      const bandA = fbm2(vz * 0.06, vx * 0.03, 3); // broad depth bands
      const bandB = fbm2(vz * 0.3 + 40, vx * 0.18, 3); // mid-size patches
      const bandC = noise2(vx * 0.9 + 7, vz * 0.7); // small mottling

      tmpColor.copy(cSage).lerp(cSilver, sstep(0.38, 0.65, bandA));
      tmpColor.lerp(cStraw, sstep(0.48, 0.72, bandB) * 0.7);
      tmpColor.lerp(cOlive, (1 - sstep(0.2, 0.45, bandB)) * 0.45);
      tmpColor.multiplyScalar(0.9 + bandC * 0.18);

      colAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
    }
    colAttr.needsUpdate = true;
  }

  // ---------- D. Far steppe so the terrain edge melts into the haze ----------
  const farGround = new THREE.Mesh(
    new THREE.CircleGeometry(92, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x9b9b78, roughness: 1, metalness: 0 })
  );
  farGround.position.y = -0.25;
  envGroup.add(farGround);

  // ---------- E. Instanced grass tufts + tall dry stalks ----------
  const tuftMat = new THREE.MeshStandardMaterial({
    map: createGrassTuftTexture(),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
  });
  const stalkMat = new THREE.MeshStandardMaterial({
    map: createStalkTexture(),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
  });

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  function createScatter(geo, mat, count, { minScale, maxScale, tints }) {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false; // matrices change every frame
    const items = [];
    const palette = tints.map((h) => new THREE.Color(h));
    const clear = roadHalf + 0.35;

    for (let i = 0; i < count; i++) {
      // bell-shaped across the width (dense near the action), uniform along the wrapping Z axis
      const bell = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
      let x = bell * terrainWidth * 0.95;
      const z = (Math.random() - 0.5) * grassDepth;

      // keep the road itself clear (road path is periodic, so this stays valid while scrolling)
      const pc = pathCenterAt(z, 0);
      if (Math.abs(x - pc) < clear) {
        x = pc + (x >= pc ? 1 : -1) * (clear + Math.random() * 1.8);
      }

      const scale = minScale + Math.random() * (maxScale - minScale);
      const rotY = Math.random() * Math.PI;
      items.push({ x, z, scale, rotY });

      tint.copy(palette[Math.floor(Math.random() * palette.length)]);
      tint.multiplyScalar(0.85 + Math.random() * 0.3);
      mesh.setColorAt(i, tint);

      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    envGroup.add(mesh);

    const update = (scrollZ, sampleHeightFn) => {
      const span = halfDepth * 2;
      for (let i = 0; i < count; i++) {
        const it = items[i];
        let wz = (it.z + scrollZ + halfDepth) % span;
        if (wz < 0) wz += span;
        wz -= halfDepth;
        const y = sampleHeightFn ? sampleHeightFn(it.x, wz) : 0;
        dummy.position.set(it.x, y, wz);
        dummy.rotation.set(0, it.rotY, 0);
        dummy.scale.setScalar(it.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    return { mesh, update };
  }

  const tufts = createScatter(createCrossedQuadGeometry(0.5, 0.34), tuftMat, grassCount, {
    minScale: 0.6,
    maxScale: 1.5,
    tints: ['#a9b09a', '#b9bca8', '#b4b9a4', '#c2ad75', '#cbb98a', '#8b9370', '#7b8662', '#5f6c4c'],
  });
  const stalks = createScatter(createCrossedQuadGeometry(0.36, 0.7), stalkMat, stalkCount, {
    minScale: 0.7,
    maxScale: 1.4,
    tints: ['#d2c394', '#c9b886', '#b9b184', '#a9ae92'],
  });

  // ---------- F. Low, hazy treeline on the horizon (pines + leafy trees) ----------
  const treeGroup = new THREE.Group();
  const treePalette = ['#394a35', '#46573b', '#2f3d2c', '#52613f', '#3d4d38'].map((h) => new THREE.Color(h));
  const treeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });

  const pineGeo = new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0);
  const leafyGeo = new THREE.SphereGeometry(0.5, 7, 5).translate(0, 0.5, 0);
  const pines = new THREE.InstancedMesh(pineGeo, treeMat, treeCount);
  const leafy = new THREE.InstancedMesh(leafyGeo, treeMat, treeCount);
  let nPine = 0;
  let nLeafy = 0;

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * TAU + (Math.random() - 0.5) * 0.02;
    // leave gaps like the real horizon
    if (Math.sin(angle * 7) + Math.cos(angle * 13) < -0.65) continue;

    const dist = 52 + Math.random() * 34;
    const h = dist * (0.014 + Math.random() * 0.022); // reads as ~1-2 degrees tall, like the photo
    const isPine = Math.random() < 0.45;
    const w = h * (isPine ? 0.34 : 0.5) * (0.8 + Math.random() * 0.5);

    dummy.position.set(Math.cos(angle) * dist, -0.2, Math.sin(angle) * dist);
    dummy.rotation.set(0, Math.random() * TAU, 0);
    dummy.scale.set(w * 2, h, w * 2);
    dummy.updateMatrix();

    tint.copy(treePalette[Math.floor(Math.random() * treePalette.length)]);
    if (isPine) {
      pines.setMatrixAt(nPine, dummy.matrix);
      pines.setColorAt(nPine, tint);
      nPine++;
    } else {
      leafy.setMatrixAt(nLeafy, dummy.matrix);
      leafy.setColorAt(nLeafy, tint);
      nLeafy++;
    }
  }
  pines.count = nPine;
  leafy.count = nLeafy;
  pines.instanceMatrix.needsUpdate = true;
  leafy.instanceMatrix.needsUpdate = true;
  if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
  if (leafy.instanceColor) leafy.instanceColor.needsUpdate = true;
  treeGroup.add(pines, leafy);
  envGroup.add(treeGroup);

  // ---------- G. Per-frame scroll sync ----------
  function updateEnvironment(scrollZ, sampleHeightFn = null) {
    // scroll both detail textures at exactly the world speed
    const off = (-scrollZ / textureTileSize) % 1;
    groundMap.offset.y = off;
    groundBump.offset.y = off;

    // road / meadow shader pattern
    groundUniforms.uSteppeScroll.value = scrollZ % scrollWrap;

    tufts.update(scrollZ, sampleHeightFn);
    stalks.update(scrollZ, sampleHeightFn);
  }

  return {
    envGroup,
    groundMaterial,
    applySteppeVertexColors,
    updateEnvironment,
    // extras
    skyDome,
    farGround,
    groundUniforms,
    pathCenterAt, // road centre X at world Z (pass the current scrollZ as 2nd arg)
  };
}