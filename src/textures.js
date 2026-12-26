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

function configureTex(tex, rx, ry, maxAniso = 8, isSRGB = false) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = maxAniso;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads real Poly Haven CC0 photogrammetry PBR maps (diffuse, OpenGL normal, roughness).
 */
export function loadRealPBRTextures(maxAniso = 8) {
  const loader = new THREE.TextureLoader();
  const load = (url, rx, ry, srgb) => {
    const t = loader.load(url);
    return configureTex(t, rx, ry, maxAniso, srgb);
  };

  return {
    asphalt: {
      map: load('./assets/asphalt_diff.jpg', 2, 175, true),
      normalMap: load('./assets/asphalt_nor.jpg', 2, 175, false),
      roughnessMap: load('./assets/asphalt_rough.jpg', 2, 175, false),
    },
    grass: {
      map: load('./assets/grass_diff.jpg', 46, 46, true),
      normalMap: load('./assets/grass_nor.jpg', 46, 46, false),
      roughnessMap: load('./assets/grass_rough.jpg', 46, 46, false),
    },
    concrete: {
      map: load('./assets/concrete_diff.jpg', 3, 2, true),
      normalMap: load('./assets/concrete_nor.jpg', 3, 2, false),
      roughnessMap: load('./assets/concrete_rough.jpg', 3, 2, false),
    },
  };
}

/**
 * High-resolution architectural curtain-wall glass facade with aluminum mullions
 * and subtle warm lit interior race-control office depth.
 */
export function createGlassFacadeTexture(maxAniso = 8) {
  const w = 512, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = seededRand(404);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0c1622');
  bg.addColorStop(0.5, '#16283d');
  bg.addColorStop(1, '#0b121c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle office interior bays & horizontal venetian light bands
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 8; col++) {
      const bx = col * 64 + 4;
      const by = row * 128 + 6;
      const lit = rand() > 0.35;
      if (lit) {
        const g = ctx.createLinearGradient(bx, by, bx, by + 116);
        g.addColorStop(0, `rgba(255,212,155,${0.26 + rand() * 0.22})`);
        g.addColorStop(0.5, `rgba(120,160,205,${0.12 + rand() * 0.1})`);
        g.addColorStop(1, 'rgba(10,16,24,0.1)');
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, 56, 116);
        // Monitor silhouettes / desk horizon
        ctx.fillStyle = 'rgba(12,18,28,0.55)';
        ctx.fillRect(bx, by + 84, 56, 32);
      }
      // Subtle diagonal glass specular reflection streak
      ctx.fillStyle = 'rgba(200,225,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(bx + 8, by);
      ctx.lineTo(bx + 26, by);
      ctx.lineTo(bx + 4, by + 116);
      ctx.lineTo(bx, by + 116);
      ctx.fill();
    }
  }

  // Crisp aluminum mullions
  ctx.fillStyle = '#1b2028';
  for (let x = 0; x <= w; x += 64) ctx.fillRect(x - 3, 0, 6, h);
  for (let y = 0; y <= h; y += 128) ctx.fillRect(0, y - 4, w, 8);
  ctx.fillStyle = '#2d3440';
  ctx.fillRect(0, 56, w, 3);
  ctx.fillRect(0, 184, w, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return configureTex(tex, 1, 1, maxAniso, true);
}

/**
 * Alpha-cutout botanical evergreen pine/cypress tree branch card (eliminates 1998 cone look!).
 */
export function createTreeCardTexture() {
  const w = 256, h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = seededRand(8123);

  ctx.clearRect(0, 0, w, h);

  // Dark woody trunk spine
  ctx.fillStyle = '#2c2219';
  ctx.beginPath();
  ctx.moveTo(120, 504);
  ctx.lineTo(136, 504);
  ctx.lineTo(131, 90);
  ctx.lineTo(125, 90);
  ctx.closePath();
  ctx.fill();

  // Layered organic evergreen boughs with hundreds of soft needle strokes
  for (let i = 0; i < 42; i++) {
    const t = i / 41; // 0 bottom -> 1 top
    const y = 445 - t * 380;
    const span = (1 - t * 0.86) * 108 + (rand() - 0.5) * 18;
    const sides = [-1, 1];
    sides.forEach((s) => {
      const tipX = 128 + s * (span * (0.65 + rand() * 0.35));
      const tipY = y + 18 + (rand() - 0.3) * 26;
      // Branch bough strokes
      for (let k = 0; k < 22; k++) {
        const f = k / 21;
        const bx = 128 + (tipX - 128) * f + (rand() - 0.5) * 12;
        const by = y + (tipY - y) * f + (rand() - 0.5) * 12;
        const light = 16 + Math.floor(t * 22 + rand() * 20);
        const green = 42 + Math.floor(t * 26 + rand() * 32);
        const blue = 18 + Math.floor(t * 8 + rand() * 14);
        ctx.fillStyle = `rgb(${light},${green},${blue})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, 7 + rand() * 8, 4 + rand() * 5, s * (0.25 + rand() * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  // Crown tip tufts
  for (let k = 0; k < 26; k++) {
    const bx = 128 + (rand() - 0.5) * 28;
    const by = 40 + rand() * 58;
    ctx.fillStyle = `rgb(${26 + Math.floor(rand() * 24)},${64 + Math.floor(rand() * 28)},${28 + Math.floor(rand() * 14)})`;
    ctx.beginPath();
    ctx.ellipse(bx, by, 6 + rand() * 6, 4 + rand() * 5, (rand() - 0.5) * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Alpha-cutout steel safety catch-fence wire mesh texture.
 */
export function createFenceTexture(maxAniso = 8) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(42,46,52,0.85)';
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 128, 0);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(30,34,40,0.92)';
  ctx.fillRect(0, 0, 128, 5);
  ctx.fillRect(0, 62, 128, 4);
  const tex = new THREE.CanvasTexture(c);
  return configureTex(tex, 60, 1, maxAniso, true);
}

/**
 * FIA red/white apex kerb texture with subtle tire rubber scuffing.
 */
export function createKerbTexture(maxAniso = 8) {
  const c = makeCanvas(128, 256);
  const ctx = c.getContext('2d');
  const rand = seededRand(881);

  ctx.fillStyle = '#a81c1c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#d4d4cf';
  ctx.fillRect(0, 128, 128, 128);

  // Rumble groove relief stripes
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(0, y, 128, 4);
  }
  // Heavy black rubber tire marks
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(18,18,22,${rand() * 0.28})`;
    ctx.fillRect(rand() * 128, rand() * 256, 3 + rand() * 14, 4 + rand() * 20);
  }

  const tex = new THREE.CanvasTexture(c);
  return configureTex(tex, 1, 210, maxAniso, true);
}

/**
 * Weathered concrete / Armco racing barrier with sponsor markings.
 */
export function createBarrierTexture(maxAniso = 8) {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const rand = seededRand(193);

  ctx.fillStyle = '#6c7078';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#4e5259';
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 96, 512, 32);

  // Concrete expansion seams + bottom grime gradient
  const grime = ctx.createLinearGradient(0, 92, 0, 128);
  grime.addColorStop(0, 'rgba(20,22,24,0)');
  grime.addColorStop(1, 'rgba(18,18,16,0.65)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 92, 512, 36);

  ctx.fillStyle = 'rgba(20,22,26,0.65)';
  ctx.fillRect(0, 0, 4, 128);
  ctx.fillRect(256, 0, 4, 128);

  // Clean sponsor fascia plate
  ctx.fillStyle = '#b92020';
  ctx.fillRect(0, 40, 512, 10);
  ctx.fillStyle = '#12151a';
  ctx.fillRect(0, 50, 512, 44);

  ctx.font = '900 25px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8ecf2';
  ctx.fillText('APEX  GT   •   MONTE VISTA', 256, 72);

  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = `rgba(18,18,22,${rand() * 0.16})`;
    ctx.fillRect(rand() * 512, rand() * 128, 3, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  return configureTex(tex, 1, 1, maxAniso, true);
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
      ctx.fillStyle = w ? '#d6d8dc' : '#121316';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Corner warning chevron sign.
 */
export function createChevronTexture(maxAniso = 8) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#121519';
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
 * Brake distance board texture ('150', '100', '50').
 */
export function createDistanceBoardTexture(label) {
  const c = makeCanvas(128, 160);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, 128, 160);
  ctx.strokeStyle = '#1a1c20';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 152);
  ctx.font = '900 58px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#111418';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Grandstand spectator texture.
 */
export function createCrowdTexture(maxAniso = 8) {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const rand = seededRand(503);
  const palette = ['#c02935', '#d9dde2', '#2f5d80', '#d69704', '#1f7068', '#1d2d3d', '#8c3333', '#22262e'];

  ctx.fillStyle = '#20242b';
  ctx.fillRect(0, 0, 512, 256);

  for (let row = 0; row < 14; row++) {
    const y = row * 18 + 6;
    ctx.fillStyle = '#16191f';
    ctx.fillRect(0, y + 10, 512, 6);
    for (let x = 2; x < 512; x += 8) {
      if (rand() < 0.16) continue;
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x, y + 2, 6, 9);
      ctx.fillStyle = '#cfa885';
      ctx.fillRect(x + 1.5, y - 2, 3.2, 3.2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  return configureTex(tex, 5, 1, maxAniso, true);
}

/**
 * Overhead gantry / sponsor banner texture.
 */
export function createBannerTexture(title = 'APEX GT', subtitle = 'GRAND PRIX CIRCUIT', accent = '#e6391f') {
  const c = makeCanvas(1024, 160);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#0a0d12');
  g.addColorStop(0.5, '#171c25');
  g.addColorStop(1, '#0a0d12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 160);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 8);
  ctx.fillRect(0, 152, 1024, 8);
  ctx.fillRect(36, 32, 10, 96);
  ctx.fillRect(978, 32, 10, 96);

  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f0f3f7';
  ctx.fillText(title, 512, 68);

  ctx.font = '700 21px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillText(subtitle, 512, 122);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft radial sprite texture for tire smoke, flames, and glows.
 */
export function createRadialGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.5, inner.replace(/[\d.]+\)$/, '0.42)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
