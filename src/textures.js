import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureRepeat(tex, rx, ry, maxAniso = 8) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates weathered Grand Prix asphalt PBR textures (color, bump, roughness)
 * with racing rubber grooves, aggregate speckle, subtle dashed centerline, and white edge lines.
 */
export function createAsphaltTextures(maxAniso = 8) {
  const size = 512;
  const rand = seededRand(4219);

  // Albedo canvas
  const colC = makeCanvas(size, size);
  const ctx = colC.getContext('2d');
  ctx.fillStyle = '#1b1e23';
  ctx.fillRect(0, 0, size, size);

  // Subtle tonal asphalt patches
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 75;
    const shade = 20 + Math.floor(rand() * 18);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${shade},${shade + 2},${shade + 5},0.28)`);
    g.addColorStop(1, 'rgba(27,30,35,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Darker tire-wear racing grooves along lanes (u ~ 0.30, 0.70)
  [0.29, 0.36, 0.64, 0.71].forEach((uPos) => {
    const gx = ctx.createLinearGradient((uPos - 0.05) * size, 0, (uPos + 0.05) * size, 0);
    gx.addColorStop(0, 'rgba(6,7,9,0)');
    gx.addColorStop(0.5, 'rgba(6,7,9,0.44)');
    gx.addColorStop(1, 'rgba(6,7,9,0)');
    ctx.fillStyle = gx;
    ctx.fillRect((uPos - 0.06) * size, 0, 0.12 * size, size);
  });

  // Fine aggregate grain
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const bumpC = makeCanvas(size, size);
  const bCtx = bumpC.getContext('2d');
  const bImg = bCtx.createImageData(size, size);
  const bd = bImg.data;

  const roughC = makeCanvas(size, size);
  const rCtx = roughC.getContext('2d');
  const rImg = rCtx.createImageData(size, size);
  const rd = rImg.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = (rand() - 0.5) * 24;
      const micro = rand() > 0.96 ? 22 : 0;
      d[idx] = Math.max(0, Math.min(255, d[idx] + n + micro));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + n + micro));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + n + micro));

      const bv = Math.max(0, Math.min(255, 128 + n * 3.4));
      bd[idx] = bd[idx + 1] = bd[idx + 2] = bv;
      bd[idx + 3] = 255;

      // Roughness: tire grooves slightly glossier, patches slightly damp for crisp specular sheen
      const u = x / size;
      const groove =
        Math.exp(-Math.pow((u - 0.32) / 0.09, 2)) + Math.exp(-Math.pow((u - 0.68) / 0.09, 2));
      const dampPatch = Math.sin(y * 0.036 + x * 0.015) * Math.cos(x * 0.025 - y * 0.012);
      let rv = 215 - groove * 55 - Math.max(0, dampPatch) * 58 + (rand() - 0.5) * 24;
      rv = Math.max(85, Math.min(248, rv));
      rd[idx] = rd[idx + 1] = rd[idx + 2] = rv;
      rd[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Crisp track edge solid white lines
  ctx.fillStyle = 'rgba(225,228,234,0.92)';
  ctx.fillRect(size * 0.03, 0, size * 0.022, size);
  ctx.fillRect(size * 0.948, 0, size * 0.022, size);

  // Subtle dashed center racing guide
  ctx.fillStyle = 'rgba(210,214,220,0.42)';
  ctx.fillRect(size * 0.494, size * 0.06, size * 0.012, size * 0.24);
  ctx.fillRect(size * 0.494, size * 0.56, size * 0.012, size * 0.24);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  configureRepeat(map, 1, 160, maxAniso);

  const bumpMap = new THREE.CanvasTexture(bumpC);
  configureRepeat(bumpMap, 1, 160, maxAniso);

  const roughnessMap = new THREE.CanvasTexture(roughC);
  configureRepeat(roughnessMap, 1, 160, maxAniso);

  return { map, bumpMap, roughnessMap };
}

/**
 * FIA red/white apex kerb texture with subtle tire rubber scuffing.
 */
export function createKerbTexture(maxAniso = 8) {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  const rand = seededRand(881);

  ctx.fillStyle = '#c62424';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#e8e8e6';
  ctx.fillRect(0, 128, 128, 128);

  // Concrete edge seam + rumble ribs
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 128, 3);
  }
  // Scuff streaks
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(20,20,24,${rand() * 0.22})`;
    ctx.fillRect(rand() * 128, rand() * 256, 3 + rand() * 12, 2 + rand() * 16);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return configureRepeat(tex, 1, 180, maxAniso);
}

/**
 * Weathered concrete / Armco racing barrier with sponsor markings.
 */
export function createBarrierTexture(maxAniso = 8) {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const rand = seededRand(193);

  ctx.fillStyle = '#b4b8be';
  ctx.fillRect(0, 0, 512, 128);

  // Concrete horizontal shadow strips
  ctx.fillStyle = '#8b9099';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 96, 512, 32);

  // Panel seams
  ctx.fillStyle = 'rgba(40,42,46,0.5)';
  ctx.fillRect(0, 0, 4, 128);
  ctx.fillRect(256, 0, 4, 128);

  // Racing accent stripe
  ctx.fillStyle = '#d42a2a';
  ctx.fillRect(0, 42, 512, 12);
  ctx.fillStyle = '#181b20';
  ctx.fillRect(0, 54, 512, 42);

  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3f5f8';
  ctx.fillText('APEX  GT   •   TURBO SERIES', 256, 75);

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(30,30,32,${rand() * 0.12})`;
    ctx.fillRect(rand() * 512, rand() * 128, 3, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return configureRepeat(tex, 1, 1, maxAniso);
}

/**
 * Alpine meadow grass & soil PBR texture for terrain.
 */
export function createTerrainTexture(maxAniso = 8) {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rand = seededRand(712);

  ctx.fillStyle = '#3c522d';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 68;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rand();
    if (tone < 0.45) {
      g.addColorStop(0, 'rgba(72,96,46,0.34)');
    } else if (tone < 0.8) {
      g.addColorStop(0, 'rgba(42,60,31,0.35)');
    } else {
      g.addColorStop(0, 'rgba(98,92,62,0.22)');
    }
    g.addColorStop(1, 'rgba(60,82,45,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 4500; i++) {
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? 'rgba(110,136,68,0.16)' : 'rgba(28,38,20,0.2)';
    ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return configureRepeat(tex, 52, 52, maxAniso);
}

/**
 * Carbon fiber weave texture for aero parts (splitter, wing, diffuser, skirts).
 */
export function createCarbonTexture(maxAniso = 8) {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const odd = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = odd ? '#2a2d33' : '#181a1f';
      ctx.fillRect(x, y, 4, 8);
      ctx.fillStyle = odd ? '#101215' : '#25282e';
      ctx.fillRect(x + 4, y, 4, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return configureRepeat(tex, 8, 8, maxAniso);
}

/**
 * Checkered start/finish line strip.
 */
export function createCheckerTexture(maxAniso = 8) {
  const c = makeCanvas(512, 64);
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      const w = ((x / sq) + (y / sq)) % 2 === 0;
      ctx.fillStyle = w ? '#eceef1' : '#141518';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Corner warning chevron sign (black & high-vis amber/red).
 */
export function createChevronTexture(maxAniso = 8) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15181c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ff9810';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(32, 16);
  ctx.lineTo(86, 64);
  ctx.lineTo(32, 112);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Grandstand spectator texture.
 */
export function createCrowdTexture(maxAniso = 8) {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  const rand = seededRand(503);
  const palette = ['#e63946', '#f1faee', '#457b9d', '#ffb703', '#2a9d8f', '#264653', '#ff595e', '#d9d9d9'];

  ctx.fillStyle = '#333840';
  ctx.fillRect(0, 0, 256, 128);

  for (let row = 0; row < 10; row++) {
    const y = row * 12 + 4;
    ctx.fillStyle = '#252930';
    ctx.fillRect(0, y + 6, 256, 4);
    for (let x = 2; x < 256; x += 6) {
      if (rand() < 0.14) continue;
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x, y + 1, 4, 6);
      ctx.fillStyle = '#e0be9f';
      ctx.fillRect(x + 1, y - 2, 2.5, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return configureRepeat(tex, 6, 1, maxAniso);
}

/**
 * Overhead gantry / sponsor banner texture.
 */
export function createBannerTexture(title = 'APEX GT', subtitle = 'GRAND PRIX CIRCUIT', accent = '#ff4b1f') {
  const c = makeCanvas(1024, 160);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#0e1116');
  g.addColorStop(0.5, '#1b2029');
  g.addColorStop(1, '#0e1116');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 160);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 150, 1024, 10);
  ctx.fillRect(42, 34, 12, 92);
  ctx.fillRect(970, 34, 12, 92);

  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8f9fb';
  ctx.fillText(title, 512, 68);

  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(subtitle, 512, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft radial sprite texture for tire smoke, flames, and car contact shadow.
 */
export function createRadialGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.5, inner.replace(/[\d.]+\)$/, '0.45)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}
