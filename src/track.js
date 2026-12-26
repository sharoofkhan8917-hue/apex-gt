import * as THREE from 'three';
import {
  createAsphaltTextures,
  createBarrierTexture,
  createBannerTexture,
  createCheckerTexture,
  createChevronTexture,
  createCrowdTexture,
  createKerbTexture,
  createTerrainTexture,
} from './textures.js';

export const TRACK_HALF_WIDTH = 8.2;
export const KERB_WIDTH = 1.35;
export const WALL_OFFSET = 11.6;
const SAMPLES = 420;

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildRibbon(samples, dStart, dEnd, yOffsetStart, yOffsetEnd, uScale = 1, vScale = 1, closed = true) {
  const n = samples.length;
  const count = closed ? n + 1 : n;
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices = [];

  let accumDist = 0;
  for (let i = 0; i < count; i++) {
    const s = samples[i % n];
    if (i > 0) {
      const prev = samples[(i - 1) % n];
      accumDist += s.pos.distanceTo(prev.pos);
    }

    const pL = s.pos.clone().addScaledVector(s.right, dStart);
    pL.y += yOffsetStart;
    const pR = s.pos.clone().addScaledVector(s.right, dEnd);
    pR.y += yOffsetEnd;

    const vi = i * 2;
    positions[vi * 3] = pL.x;
    positions[vi * 3 + 1] = pL.y;
    positions[vi * 3 + 2] = pL.z;

    positions[(vi + 1) * 3] = pR.x;
    positions[(vi + 1) * 3 + 1] = pR.y;
    positions[(vi + 1) * 3 + 2] = pR.z;

    normals[vi * 3] = 0; normals[vi * 3 + 1] = 1; normals[vi * 3 + 2] = 0;
    normals[(vi + 1) * 3] = 0; normals[(vi + 1) * 3 + 1] = 1; normals[(vi + 1) * 3 + 2] = 0;

    const vCoord = (accumDist / 24) * vScale;
    uvs[vi * 2] = 0; uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = uScale; uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < count - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWall(samples, dOffset, height = 1.45, thickness = 0.55) {
  const n = samples.length;
  const count = n + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  let dist = 0;
  const flipU = dOffset > 0;
  for (let i = 0; i < count; i++) {
    const s = samples[i % n];
    if (i > 0) dist += s.pos.distanceTo(samples[(i - 1) % n].pos);
    const v = dist / 14;

    const baseInner = s.pos.clone().addScaledVector(s.right, dOffset);
    const baseOuter = s.pos.clone().addScaledVector(s.right, dOffset + (dOffset > 0 ? thickness : -thickness));

    // 4 verts per slice: bottom-inner, top-inner, top-outer, bottom-outer
    positions.push(
      baseInner.x, baseInner.y - 0.15, baseInner.z,
      baseInner.x, baseInner.y + height, baseInner.z,
      baseOuter.x, baseOuter.y + height, baseOuter.z,
      baseOuter.x, baseOuter.y - 0.15, baseOuter.z
    );
    uvs.push(flipU ? -v : v, 0, flipU ? -v : v, 1, flipU ? -v : v, 0.85, flipU ? -v : v, 0);

    if (i < count - 1) {
      const o = i * 4;
      const nO = (i + 1) * 4;
      const flip = dOffset > 0;
      const addQuad = (a, b, c, d) => {
        if (flip) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      };
      addQuad(o + 0, nO + 0, nO + 1, o + 1); // inner face
      addQuad(o + 1, nO + 1, nO + 2, o + 2); // top face
      addQuad(o + 2, nO + 2, nO + 3, o + 3); // outer face
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createTrack(scene, maxAniso = 8) {
  const trackGroup = new THREE.Group();
  scene.add(trackGroup);

  // Grand Prix closed circuit control points (x, elevation y, z)
  // Clockwise flowing circuit with long main straight (+Z), fast sweeping S, hairpin, ridge, chicane
  const controlPts = [
    new THREE.Vector3(0, 0.0, 0),          // Start/Finish straight heading +Z
    new THREE.Vector3(0, 0.0, 140),        // End of start straight
    new THREE.Vector3(-18, 2.5, 235),      // Turn 1 braking & sweep right
    new THREE.Vector3(-95, 6.2, 285),      // Climbing left-hander
    new THREE.Vector3(-195, 11.0, 265),    // Fast ridge arc
    new THREE.Vector3(-255, 14.5, 185),    // Alpine crest apex
    new THREE.Vector3(-225, 12.0, 88),     // Flowing S entry
    new THREE.Vector3(-140, 8.0, 32),      // Fast inner kink
    new THREE.Vector3(-165, 6.0, -70),     // Technical hairpin approach
    new THREE.Vector3(-245, 9.2, -165),    // West hairpin wide
    new THREE.Vector3(-195, 11.8, -268),   // South ridge launch
    new THREE.Vector3(-82, 7.5, -285),     // Back straight acceleration
    new THREE.Vector3(25, 3.2, -238),      // Downhill chicane entry
    new THREE.Vector3(48, 1.0, -148),      // Final sweeping corner onto straight
    new THREE.Vector3(12, 0.2, -78),       // Align smoothly to start straight
  ];

  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
  const up = new THREE.Vector3(0, 1, 0);

  // Precompute dense spline lookup table
  const samples = [];
  let totalLength = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const t = i / SAMPLES;
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const flatTan = new THREE.Vector3(tan.x, 0, tan.z).normalize();
    const right = new THREE.Vector3().crossVectors(flatTan, up).normalize();
    const prevPos = i > 0 ? samples[i - 1].pos : curve.getPointAt((SAMPLES - 1) / SAMPLES);
    if (i > 0) totalLength += pos.distanceTo(prevPos);
    samples.push({
      index: i,
      t,
      pos,
      tan,
      flatTan,
      right,
      yaw: Math.atan2(flatTan.x, flatTan.z),
      pitch: -Math.asin(Math.max(-0.5, Math.min(0.5, tan.y))),
      curvature: 0,
    });
  }
  totalLength += samples[0].pos.distanceTo(samples[SAMPLES - 1].pos);

  // Compute local signed curvature for chevron warning signs and AI braking
  for (let i = 0; i < SAMPLES; i++) {
    const prev = samples[(i - 5 + SAMPLES) % SAMPLES].flatTan;
    const next = samples[(i + 5) % SAMPLES].flatTan;
    const crossY = prev.z * next.x - prev.x * next.z;
    const dot = Math.max(-1, Math.min(1, prev.dot(next)));
    samples[i].curvature = Math.acos(dot) * (crossY >= 0 ? 1 : -1);
  }

  // PBR Textures
  const asphalt = createAsphaltTextures(maxAniso);
  const kerbTex = createKerbTexture(maxAniso);
  const barrierTex = createBarrierTexture(maxAniso);
  const terrainTex = createTerrainTexture(maxAniso);
  const checkerTex = createCheckerTexture(maxAniso);
  const chevronTex = createChevronTexture(maxAniso);
  const crowdTex = createCrowdTexture(maxAniso);

  // 1. Main Asphalt Road Surface (lifted slightly + polygonOffset so zero terrain bleed!)
  const roadGeo = buildRibbon(samples, -TRACK_HALF_WIDTH, TRACK_HALF_WIDTH, 0.14, 0.14, 1, 1);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    bumpMap: asphalt.bumpMap,
    bumpScale: 0.08,
    roughnessMap: asphalt.roughnessMap,
    roughness: 0.88,
    metalness: 0.16,
    envMapIntensity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  trackGroup.add(roadMesh);

  // 2. Red/White FIA Apex Kerbs (left and right edges)
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    roughness: 0.65,
    metalness: 0.05,
  });
  const leftKerb = new THREE.Mesh(
    buildRibbon(samples, -TRACK_HALF_WIDTH - KERB_WIDTH, -TRACK_HALF_WIDTH + 0.05, 0.19, 0.15, 1, 1),
    kerbMat
  );
  const rightKerb = new THREE.Mesh(
    buildRibbon(samples, TRACK_HALF_WIDTH - 0.05, TRACK_HALF_WIDTH + KERB_WIDTH, 0.15, 0.19, 1, 1),
    kerbMat
  );
  leftKerb.receiveShadow = true;
  rightKerb.receiveShadow = true;
  trackGroup.add(leftKerb, rightKerb);

  // 3. Gravel / Concrete Runoff Apron extending to walls + embankment skirt
  const runoffMat = new THREE.MeshStandardMaterial({
    color: 0x45443e,
    roughness: 0.96,
    metalness: 0.02,
  });
  const leftRunoff = new THREE.Mesh(
    buildRibbon(samples, -WALL_OFFSET - 1.4, -TRACK_HALF_WIDTH - KERB_WIDTH + 0.05, -0.05, 0.14, 1, 1),
    runoffMat
  );
  const rightRunoff = new THREE.Mesh(
    buildRibbon(samples, TRACK_HALF_WIDTH + KERB_WIDTH - 0.05, WALL_OFFSET + 1.4, 0.14, -0.05, 1, 1),
    runoffMat
  );
  leftRunoff.receiveShadow = true;
  rightRunoff.receiveShadow = true;
  trackGroup.add(leftRunoff, rightRunoff);

  // 4. Outer Concrete / Sponsor Safety Barriers
  const wallMat = new THREE.MeshStandardMaterial({
    map: barrierTex,
    roughness: 0.78,
    metalness: 0.12,
    envMapIntensity: 0.5,
  });
  const leftWall = new THREE.Mesh(buildWall(samples, -WALL_OFFSET, 1.45, 0.55), wallMat);
  const rightWall = new THREE.Mesh(buildWall(samples, WALL_OFFSET, 1.45, 0.55), wallMat);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  trackGroup.add(leftWall, rightWall);

  // 5. Checkered Start/Finish Line
  const checkerGeo = new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.94, 2.2);
  checkerGeo.rotateX(-Math.PI / 2);
  const checker = new THREE.Mesh(
    checkerGeo,
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.76,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  checker.position.set(samples[0].pos.x, samples[0].pos.y + 0.165, samples[0].pos.z);
  checker.rotation.y = samples[0].yaw;
  checker.receiveShadow = true;
  trackGroup.add(checker);

  // 6. Sculpted Alpine Terrain Mesh (deep depression beneath road corridor -> zero z-fighting/bleed!)
  const terrainSize = 1150;
  const segs = 148;
  const terrGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrGeo.rotateX(-Math.PI / 2);
  const tPos = terrGeo.attributes.position;

  const coarse = [];
  for (let i = 0; i < SAMPLES; i += 2) coarse.push(samples[i].pos);

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);

    let minD2 = Infinity;
    let nearestY = 0;
    for (let j = 0; j < coarse.length; j++) {
      const dx = vx - coarse[j].x;
      const dz = vz - coarse[j].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        nearestY = coarse[j].y;
      }
    }
    const dist = Math.sqrt(minD2);
    const radialFromCenter = Math.hypot(vx + 70, vz);

    // Rolling hills + distant dramatic mountains
    const hill =
      Math.sin(vx * 0.011) * Math.cos(vz * 0.012) * 14 +
      Math.sin(vx * 0.024 + vz * 0.018) * 5.5 +
      Math.max(0, radialFromCenter - 295) * 0.34;
    const rawY = nearestY - 0.65 + Math.max(-2.0, hill);

    // Hard flat depression under road + walls up to dist=22m, smooth blend out to 56m
    const blend = Math.max(0, Math.min(1, (dist - 22) / 34));
    const smoothBlend = blend * blend * (3 - 2 * blend);
    const corridorFloor = nearestY - 2.35;
    const finalY = corridorFloor * (1 - smoothBlend) + rawY * smoothBlend;
    tPos.setY(i, finalY);
  }
  terrGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    terrGeo,
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      roughness: 0.96,
      metalness: 0.01,
      color: 0x8ea077,
    })
  );
  terrainMesh.receiveShadow = true;
  trackGroup.add(terrainMesh);

  // 7. Start/Finish Overhead Gantry + F1-style 5 Countdown Light Pods
  const gantry = new THREE.Group();
  const s0 = samples[0];
  gantry.position.copy(s0.pos);
  gantry.rotation.y = s0.yaw;

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, metalness: 0.72, roughness: 0.38, envMapIntensity: 0.7 });
  const pillarGeo = new THREE.BoxGeometry(1.1, 9.8, 1.1);
  [-WALL_OFFSET - 0.4, WALL_OFFSET + 0.4].forEach((xPos) => {
    const p = new THREE.Mesh(pillarGeo, metalMat);
    p.position.set(xPos, 4.9, 0);
    p.castShadow = true;
    gantry.add(p);
  });

  const bannerTex = createBannerTexture('APEX GT', 'GRAND PRIX CIRCUIT • MONTE VISTA', '#ff4422');
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(WALL_OFFSET * 2 + 2.6, 2.2, 1.2),
    [
      metalMat, metalMat, metalMat, metalMat,
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: 0x140805, emissiveIntensity: 0.3, roughness: 0.55 }),
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: 0x140805, emissiveIntensity: 0.3, roughness: 0.55 }),
    ]
  );
  beam.position.set(0, 8.8, 0);
  beam.castShadow = true;
  gantry.add(beam);

  const countdownLights = [];
  const podHousing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.15, 0.45), metalMat);
  podHousing.position.set(0, 6.75, -0.55);
  gantry.add(podHousing);
  for (let i = 0; i < 5; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: 0x260808,
      emissive: 0xff1111,
      emissiveIntensity: 0.1,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 20), lMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set((i - 2) * 1.02, 6.75, -0.78);
    gantry.add(bulb);
    countdownLights.push(lMat);
  }
  trackGroup.add(gantry);

  // Two secondary sponsor arches around the lap
  [
    { idx: 145, title: 'NITRO SECTOR 2', sub: 'TURBO ZONE', color: '#00aaff' },
    { idx: 295, title: 'APEX RIDGE', sub: 'FASTEST SECTOR', color: '#ffb703' },
  ].forEach((a) => {
    const s = samples[a.idx];
    const ag = new THREE.Group();
    ag.position.copy(s.pos);
    ag.rotation.y = s.yaw;
    [-WALL_OFFSET - 0.3, WALL_OFFSET + 0.3].forEach((xp) => {
      const p = new THREE.Mesh(pillarGeo, metalMat);
      p.scale.y = 0.85;
      p.position.set(xp, 4.1, 0);
      p.castShadow = true;
      ag.add(p);
    });
    const tex = createBannerTexture(a.title, a.sub, a.color);
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_OFFSET * 2 + 2.0, 1.9, 0.9),
      [
        metalMat, metalMat, metalMat, metalMat,
        new THREE.MeshStandardMaterial({ map: tex, emissive: 0x0c121a, emissiveIntensity: 0.35, roughness: 0.55 }),
        new THREE.MeshStandardMaterial({ map: tex, emissive: 0x0c121a, emissiveIntensity: 0.35, roughness: 0.55 }),
      ]
    );
    b.position.set(0, 7.6, 0);
    b.castShadow = true;
    ag.add(b);
    trackGroup.add(ag);
  });

  // 8. Main Start/Finish Grandstand + Pit Garages + Architectural Control Tower
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x4b515c, roughness: 0.84, metalness: 0.08, envMapIntensity: 0.45 });
  const trimLightMat = new THREE.MeshStandardMaterial({ color: 0x7c8492, roughness: 0.65, metalness: 0.25, envMapIntensity: 0.55 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1a1f28, metalness: 0.6, roughness: 0.42, envMapIntensity: 0.6 });
  const accentStripMat = new THREE.MeshStandardMaterial({ color: 0xd82b1e, roughness: 0.4, emissive: 0x551008, emissiveIntensity: 0.45 });
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.92 });

  const gsGroup = new THREE.Group();
  gsGroup.position.set(27, -0.4, 42);

  const standBase = new THREE.Mesh(new THREE.BoxGeometry(16, 10.5, 88), concreteMat);
  standBase.position.set(6.5, 5.2, 0);
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  gsGroup.add(standBase);

  // Crowd slope angled toward the track (-X side!)
  const standSlope = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.9, 86), crowdMat);
  standSlope.position.set(-2.6, 5.6, 0);
  standSlope.rotation.z = 0.56;
  gsGroup.add(standSlope);

  const standRoof = new THREE.Mesh(new THREE.BoxGeometry(20, 0.9, 92), roofMat);
  standRoof.position.set(0.2, 13.6, 0);
  standRoof.rotation.z = -0.07;
  standRoof.castShadow = true;
  gsGroup.add(standRoof);

  const gsFascia = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 92), accentStripMat);
  gsFascia.position.set(-9.7, 12.9, 0);
  gsGroup.add(gsFascia);

  // Structural roof support columns
  for (let z = -38; z <= 38; z += 19) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 13.5, 0.65), metalMat);
    col.position.set(-5.8, 6.75, z);
    gsGroup.add(col);
  }
  trackGroup.add(gsGroup);

  // Opposite side Pit Lane Garages + Race Control Tower (charcoal slate + glass curtain walls)
  const pitGroup = new THREE.Group();
  pitGroup.position.set(-25, -0.4, 32);
  const pitBody = new THREE.Mesh(new THREE.BoxGeometry(12, 6.2, 72), concreteMat);
  pitBody.position.set(0, 3.1, 0);
  pitBody.castShadow = true;
  pitBody.receiveShadow = true;
  pitGroup.add(pitBody);

  const pitFascia = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.65, 72.4), accentStripMat);
  pitFascia.position.set(6.1, 6.0, 0);
  pitGroup.add(pitFascia);

  const towerGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0d1b2a,
    metalness: 0.45,
    roughness: 0.14,
    clearcoat: 0.9,
    envMapIntensity: 1.25,
  });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(11, 18.5, 12), concreteMat);
  tower.position.set(-1, 9.2, -30);
  tower.castShadow = true;
  tower.receiveShadow = true;
  pitGroup.add(tower);

  // Horizontal glass observation bands & architectural ribs
  [9.5, 14.2].forEach((hy) => {
    const tWin = new THREE.Mesh(new THREE.BoxGeometry(11.35, 3.2, 12.35), towerGlass);
    tWin.position.set(-1, hy, -30);
    pitGroup.add(tWin);
  });
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 13.2), trimLightMat);
  towerCap.position.set(-1, 18.7, -30);
  pitGroup.add(towerCap);
  const towerStripe = new THREE.Mesh(new THREE.BoxGeometry(12.35, 0.35, 13.35), accentStripMat);
  towerStripe.position.set(-1, 18.1, -30);
  pitGroup.add(towerStripe);

  // Garage doors + illuminated bay headers
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.55, metalness: 0.5 });
  for (let z = -22; z <= 26; z += 11) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.9, 7.4), doorMat);
    door.position.set(6.05, 1.95, z);
    pitGroup.add(door);
    const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 7.6), trimLightMat);
    hdr.position.set(6.05, 4.15, z);
    pitGroup.add(hdr);
  }
  trackGroup.add(pitGroup);

  // 9. Turn Chevron Warning Boards (auto-placed on outside of sharp bends)
  const chevronMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissive: 0x331c00,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  const boardGeo = new THREE.BoxGeometry(1.7, 1.1, 0.14);
  for (let i = 0; i < SAMPLES; i += 4) {
    const s = samples[i];
    if (Math.abs(s.curvature) < 0.24) continue;
    const outerSide = s.curvature > 0 ? 1 : -1;
    const bp = s.pos.clone().addScaledVector(s.right, outerSide * (WALL_OFFSET + 1.1));
    const board = new THREE.Mesh(boardGeo, chevronMat);
    board.position.set(bp.x, bp.y + 1.75, bp.z);
    board.rotation.y = s.yaw;
    if (outerSide < 0) board.rotation.y += Math.PI;
    trackGroup.add(board);
  }

  // 10. Trackside Floodlight Towers (emissive lamps glow nicely in Golden Hour / Cyber Dusk)
  const lampMaterials = [];
  const poleGeo = new THREE.CylinderGeometry(0.18, 0.28, 12.5, 8);
  const headGeo = new THREE.BoxGeometry(2.6, 0.7, 0.55);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: 0xffe4b5,
    emissiveIntensity: 1.4,
  });
  lampMaterials.push(lampMat);

  for (let i = 0; i < SAMPLES; i += 28) {
    const s = samples[i];
    const side = (i / 28) % 2 === 0 ? -1 : 1;
    const pos = s.pos.clone().addScaledVector(s.right, side * (WALL_OFFSET + 2.4));
    const pole = new THREE.Mesh(poleGeo, metalMat);
    pole.position.set(pos.x, pos.y + 6.2, pos.z);
    pole.castShadow = true;
    trackGroup.add(pole);

    const head = new THREE.Mesh(headGeo, lampMat);
    head.position.set(pos.x - s.right.x * side * 0.9, pos.y + 12.2, pos.z - s.right.z * side * 0.9);
    head.rotation.y = s.yaw + Math.PI / 2;
    trackGroup.add(head);
  }

  // 11. Instanced Alpine Cypress / Pine Forest + Boulders
  const rand = seededRand(90210);
  const treePositions = [];
  for (let attempt = 0; attempt < 2200 && treePositions.length < 440; attempt++) {
    const tx = (rand() - 0.52) * 760;
    const tz = (rand() - 0.5) * 760;
    // Reject if near track or grandstand
    let ok = true;
    if (tx > -45 && tx < 58 && tz > -20 && tz < 100) continue;
    for (let j = 0; j < coarse.length; j++) {
      const dx = tx - coarse[j].x;
      const dz = tz - coarse[j].z;
      if (dx * dx + dz * dz < 21 * 21) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;

    // Match terrain height
    let minD2 = Infinity;
    let nearestY = 0;
    for (let j = 0; j < coarse.length; j++) {
      const d2 = (tx - coarse[j].x) ** 2 + (tz - coarse[j].z) ** 2;
      if (d2 < minD2) {
        minD2 = d2;
        nearestY = coarse[j].y;
      }
    }
    const radialFromCenter = Math.hypot(tx + 70, tz);
    const hill =
      Math.sin(tx * 0.011) * Math.cos(tz * 0.012) * 14 +
      Math.sin(tx * 0.024 + tz * 0.018) * 5.5 +
      Math.max(0, radialFromCenter - 295) * 0.34;
    const ty = nearestY - 0.55 + Math.max(-2.5, hill);
    treePositions.push({ x: tx, y: ty, z: tz, sc: 0.78 + rand() * 0.88, rot: rand() * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 3.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.95 });
  const cone1Geo = new THREE.ConeGeometry(2.6, 8.2, 7);
  const cone2Geo = new THREE.ConeGeometry(2.0, 6.2, 7);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x264628, roughness: 0.9 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const cones1 = new THREE.InstancedMesh(cone1Geo, foliageMat, treePositions.length);
  const cones2 = new THREE.InstancedMesh(cone2Geo, foliageMat, treePositions.length);
  cones1.castShadow = true;
  cones2.castShadow = true;
  cones1.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  treePositions.forEach((tp, i) => {
    dummy.position.set(tp.x, tp.y + 1.4 * tp.sc, tp.z);
    dummy.rotation.set(0, tp.rot, 0);
    dummy.scale.setScalar(tp.sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tp.x, tp.y + 6.0 * tp.sc, tp.z);
    dummy.updateMatrix();
    cones1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tp.x, tp.y + 9.2 * tp.sc, tp.z);
    dummy.updateMatrix();
    cones2.setMatrixAt(i, dummy.matrix);

    colorTmp.setHSL(0.27 + (rand() - 0.5) * 0.05, 0.34 + rand() * 0.14, 0.21 + rand() * 0.12);
    cones1.setColorAt(i, colorTmp);
    cones2.setColorAt(i, colorTmp.clone().offsetHSL(0, 0, 0.04));
  });
  trackGroup.add(trunks, cones1, cones2);

  // Fast nearest spline point query
  function getNearestInfo(x, z, hintIdx = -1) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    if (hintIdx >= 0) {
      for (let off = -28; off <= 28; off++) {
        const idx = (hintIdx + off + SAMPLES) % SAMPLES;
        const p = samples[idx].pos;
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
      // Fallback full scan if far from hint
      if (bestD2 > 34 * 34) hintIdx = -1;
    }
    if (hintIdx < 0) {
      for (let i = 0; i < SAMPLES; i++) {
        const p = samples[i].pos;
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
    }
    const s = samples[bestIdx];
    const dx = x - s.pos.x;
    const dz = z - s.pos.z;
    const lateral = dx * s.right.x + dz * s.right.z;
    return { sample: s, index: bestIdx, lateral, dist: Math.sqrt(bestD2) };
  }

  function setCountdownLights(stage) {
    // stage: 0 = off, 1..5 = red pods lit, 6 = GO green
    countdownLights.forEach((mat, i) => {
      if (stage === 6) {
        mat.color.setHex(0x0a3b18);
        mat.emissive.setHex(0x18ff66);
        mat.emissiveIntensity = 4.2;
      } else if (i < stage) {
        mat.color.setHex(0x550606);
        mat.emissive.setHex(0xff1414);
        mat.emissiveIntensity = 4.5;
      } else {
        mat.color.setHex(0x260808);
        mat.emissive.setHex(0xff1111);
        mat.emissiveIntensity = 0.08;
      }
    });
  }

  function setLampIntensity(val) {
    lampMaterials.forEach((m) => (m.emissiveIntensity = val));
  }

  return {
    samples,
    totalLength,
    getNearestInfo,
    setCountdownLights,
    setLampIntensity,
    asphaltMat: roadMat,
    minimapPoints: samples.filter((_, i) => i % 3 === 0).map((s) => ({ x: s.pos.x, z: s.pos.z })),
  };
}
