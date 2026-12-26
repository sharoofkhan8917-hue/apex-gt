import * as THREE from 'three';
import {
  createBannerTexture,
  createBarrierTexture,
  createCheckerTexture,
  createChevronTexture,
  createCrowdTexture,
  createDistanceBoardTexture,
  createFenceTexture,
  createGlassFacadeTexture,
  createKerbTexture,
  createTreeCardTexture,
  loadRealPBRTextures,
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
    if (i > 0) accumDist += s.pos.distanceTo(samples[(i - 1) % n].pos);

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
      const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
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
      addQuad(o + 0, nO + 0, nO + 1, o + 1);
      addQuad(o + 1, nO + 1, nO + 2, o + 2);
      addQuad(o + 2, nO + 2, nO + 3, o + 3);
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

  const controlPts = [
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0, 0.0, 140),
    new THREE.Vector3(-18, 2.5, 235),
    new THREE.Vector3(-95, 6.2, 285),
    new THREE.Vector3(-195, 11.0, 265),
    new THREE.Vector3(-255, 14.5, 185),
    new THREE.Vector3(-225, 12.0, 88),
    new THREE.Vector3(-140, 8.0, 32),
    new THREE.Vector3(-165, 6.0, -70),
    new THREE.Vector3(-245, 9.2, -165),
    new THREE.Vector3(-195, 11.8, -268),
    new THREE.Vector3(-82, 7.5, -285),
    new THREE.Vector3(25, 3.2, -238),
    new THREE.Vector3(48, 1.0, -148),
    new THREE.Vector3(12, 0.2, -78),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
  const up = new THREE.Vector3(0, 1, 0);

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

  for (let i = 0; i < SAMPLES; i++) {
    const prev = samples[(i - 5 + SAMPLES) % SAMPLES].flatTan;
    const next = samples[(i + 5) % SAMPLES].flatTan;
    const crossY = prev.z * next.x - prev.x * next.z;
    const dot = Math.max(-1, Math.min(1, prev.dot(next)));
    samples[i].curvature = Math.acos(dot) * (crossY >= 0 ? 1 : -1);
  }

  // Real Poly Haven CC0 Photogrammetry PBR Textures
  const pbr = loadRealPBRTextures(maxAniso);
  const kerbTex = createKerbTexture(maxAniso);
  const barrierTex = createBarrierTexture(maxAniso);
  const checkerTex = createCheckerTexture(maxAniso);
  const chevronTex = createChevronTexture(maxAniso);
  const crowdTex = createCrowdTexture(maxAniso);
  const glassFacadeTex = createGlassFacadeTexture(maxAniso);
  const fenceTex = createFenceTexture(maxAniso);
  const treeCardTex = createTreeCardTexture();

  // 1. Real Photogrammetry Asphalt Road Surface
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x3a3e46, // rich dark wet-sheen Grand Prix tarmac over photogrammetry detail
    map: pbr.asphalt.map,
    normalMap: pbr.asphalt.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: pbr.asphalt.roughnessMap,
    roughness: 0.72,
    metalness: 0.1,
    envMapIntensity: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const roadMesh = new THREE.Mesh(
    buildRibbon(samples, -TRACK_HALF_WIDTH, TRACK_HALF_WIDTH, 0.14, 0.14, 1, 1),
    roadMat
  );
  roadMesh.receiveShadow = true;
  trackGroup.add(roadMesh);

  // Dedicated razor-sharp white painted track boundary lines
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xd9dde2,
    roughness: 0.65,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const leftLine = new THREE.Mesh(
    buildRibbon(samples, -TRACK_HALF_WIDTH + 0.25, -TRACK_HALF_WIDTH + 0.50, 0.152, 0.152, 1, 1),
    lineMat
  );
  const rightLine = new THREE.Mesh(
    buildRibbon(samples, TRACK_HALF_WIDTH - 0.50, TRACK_HALF_WIDTH - 0.25, 0.152, 0.152, 1, 1),
    lineMat
  );
  leftLine.receiveShadow = true;
  rightLine.receiveShadow = true;
  trackGroup.add(leftLine, rightLine);

  // 2. Red/White FIA Apex Kerbs
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    roughness: 0.68,
    metalness: 0.06,
  });
  const leftKerb = new THREE.Mesh(
    buildRibbon(samples, -TRACK_HALF_WIDTH - KERB_WIDTH, -TRACK_HALF_WIDTH + 0.05, 0.20, 0.15, 1, 1),
    kerbMat
  );
  const rightKerb = new THREE.Mesh(
    buildRibbon(samples, TRACK_HALF_WIDTH - 0.05, TRACK_HALF_WIDTH + KERB_WIDTH, 0.15, 0.20, 1, 1),
    kerbMat
  );
  leftKerb.receiveShadow = true;
  rightKerb.receiveShadow = true;
  trackGroup.add(leftKerb, rightKerb);

  // 3. Gravel / Concrete Runoff Apron extending to walls
  const runoffMat = new THREE.MeshStandardMaterial({
    color: 0x625e56,
    map: pbr.concrete.map,
    normalMap: pbr.concrete.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: pbr.concrete.roughnessMap,
    roughness: 0.96,
    metalness: 0.02,
  });
  const leftRunoff = new THREE.Mesh(
    buildRibbon(samples, -WALL_OFFSET - 1.6, -TRACK_HALF_WIDTH - KERB_WIDTH + 0.05, -0.05, 0.14, 1, 1),
    runoffMat
  );
  const rightRunoff = new THREE.Mesh(
    buildRibbon(samples, TRACK_HALF_WIDTH + KERB_WIDTH - 0.05, WALL_OFFSET + 1.6, 0.14, -0.05, 1, 1),
    runoffMat
  );
  leftRunoff.receiveShadow = true;
  rightRunoff.receiveShadow = true;
  trackGroup.add(leftRunoff, rightRunoff);

  // 4. Outer Concrete / Sponsor Safety Barriers
  const wallMat = new THREE.MeshStandardMaterial({
    map: barrierTex,
    roughness: 0.78,
    metalness: 0.14,
    envMapIntensity: 0.65,
  });
  const leftWall = new THREE.Mesh(buildWall(samples, -WALL_OFFSET, 1.45, 0.55), wallMat);
  const rightWall = new THREE.Mesh(buildWall(samples, WALL_OFFSET, 1.45, 0.55), wallMat);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  trackGroup.add(leftWall, rightWall);

  // Alpha-cutout steel catch fence above start/finish main straight barriers
  const straightSamples = [];
  for (let i = SAMPLES - 28; i < SAMPLES + 36; i++) straightSamples.push(samples[i % SAMPLES]);
  const fenceMat = new THREE.MeshStandardMaterial({
    map: fenceTex,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.7,
    transparent: true,
  });
  [-WALL_OFFSET - 0.15, WALL_OFFSET + 0.15].forEach((sideOffset) => {
    const fGeo = new THREE.BufferGeometry();
    const fp = [];
    const fu = [];
    const fi = [];
    for (let i = 0; i < straightSamples.length; i++) {
      const s = straightSamples[i];
      const base = s.pos.clone().addScaledVector(s.right, sideOffset);
      fp.push(base.x, base.y + 1.45, base.z, base.x, base.y + 3.85, base.z);
      const u = i / straightSamples.length;
      fu.push(u, 0, u, 1);
      if (i < straightSamples.length - 1) {
        const o = i * 2;
        fi.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
    fGeo.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    fGeo.setIndex(fi);
    fGeo.computeVertexNormals();
    trackGroup.add(new THREE.Mesh(fGeo, fenceMat));
  });

  // 5. Checkered Start/Finish Line
  const checkerGeo = new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.9, 2.2);
  checkerGeo.rotateX(-Math.PI / 2);
  const checker = new THREE.Mesh(
    checkerGeo,
    new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    })
  );
  checker.position.set(samples[0].pos.x, samples[0].pos.y + 0.165, samples[0].pos.z);
  checker.rotation.y = samples[0].yaw;
  checker.receiveShadow = true;
  trackGroup.add(checker);

  // 6. Real Poly Haven Photogrammetry Alpine Terrain with Slope-based Rock Vertex Coloring
  const terrainSize = 1150;
  const segs = 156;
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
    const radial = Math.hypot(vx + 70, vz);
    const ridge = Math.abs(Math.sin(vx * 0.0085 + vz * 0.005) * Math.cos(vz * 0.009 - vx * 0.004));
    const hill =
      Math.sin(vx * 0.011) * Math.cos(vz * 0.012) * 16 +
      Math.sin(vx * 0.025 + vz * 0.019) * 6.5 +
      Math.max(0, radial - 285) * (0.38 + ridge * 0.25);
    const rawY = nearestY - 0.65 + Math.max(-2.0, hill);

    const blend = Math.max(0, Math.min(1, (dist - 22) / 36));
    const smoothBlend = blend * blend * (3 - 2 * blend);
    tPos.setY(i, (nearestY - 2.45) * (1 - smoothBlend) + rawY * smoothBlend);
  }
  terrGeo.computeVertexNormals();

  // Blend granite rock color on steep slopes & alpine ridge peaks, natural olive-meadow elsewhere
  const tNorm = terrGeo.attributes.normal;
  const colors = new Float32Array(tPos.count * 3);
  const cTmp = new THREE.Color();
  const cGrass = new THREE.Color(0x88996c);
  const cRock = new THREE.Color(0x75706a);
  const cPeak = new THREE.Color(0x9a9690);
  for (let i = 0; i < tPos.count; i++) {
    const ny = tNorm.getY(i);
    const vy = tPos.getY(i);
    const rockAmt = Math.max(0, Math.min(1, (0.93 - ny) * 5.2));
    cTmp.copy(cGrass).lerp(cRock, rockAmt);
    if (vy > 52) cTmp.lerp(cPeak, Math.min(1, (vy - 52) / 48));
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMesh = new THREE.Mesh(
    terrGeo,
    new THREE.MeshStandardMaterial({
      map: pbr.grass.map,
      normalMap: pbr.grass.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: pbr.grass.roughnessMap,
      roughness: 0.96,
      metalness: 0.01,
      vertexColors: true,
    })
  );
  terrainMesh.receiveShadow = true;
  trackGroup.add(terrainMesh);

  // 7. Overhead Start/Finish Gantry + F1-style 5 Countdown Light Pods
  const gantry = new THREE.Group();
  const s0 = samples[0];
  gantry.position.copy(s0.pos);
  gantry.rotation.y = s0.yaw;

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, metalness: 0.78, roughness: 0.34, envMapIntensity: 1.0 });
  const pillarGeo = new THREE.BoxGeometry(1.15, 9.8, 1.15);
  [-WALL_OFFSET - 0.4, WALL_OFFSET + 0.4].forEach((xPos) => {
    const p = new THREE.Mesh(pillarGeo, metalMat);
    p.position.set(xPos, 4.9, 0);
    p.castShadow = true;
    gantry.add(p);
  });

  const bannerTex = createBannerTexture('APEX GT', 'GRAND PRIX CIRCUIT • MONTE VISTA', '#e8341c');
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(WALL_OFFSET * 2 + 2.6, 2.2, 1.2),
    [
      metalMat, metalMat, metalMat, metalMat,
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: 0x140805, emissiveIntensity: 0.3, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: 0x140805, emissiveIntensity: 0.3, roughness: 0.5 }),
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

  // Two secondary sponsor arches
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
        new THREE.MeshStandardMaterial({ map: tex, emissive: 0x0c121a, emissiveIntensity: 0.35, roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ map: tex, emissive: 0x0c121a, emissiveIntensity: 0.35, roughness: 0.5 }),
      ]
    );
    b.position.set(0, 7.6, 0);
    b.castShadow = true;
    ag.add(b);
    trackGroup.add(ag);
  });

  // 8. Architectural Grandstand + Pit Garages + Mullioned Glass Control Tower
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x737882,
    map: pbr.concrete.map,
    normalMap: pbr.concrete.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: pbr.concrete.roughnessMap,
    roughness: 0.86,
    metalness: 0.08,
    envMapIntensity: 0.65,
  });
  const trimLightMat = new THREE.MeshStandardMaterial({ color: 0x454b56, roughness: 0.5, metalness: 0.55, envMapIntensity: 0.95 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x181c23, metalness: 0.68, roughness: 0.36, envMapIntensity: 0.95 });
  const accentStripMat = new THREE.MeshStandardMaterial({ color: 0xd4261a, roughness: 0.4, emissive: 0x440c06, emissiveIntensity: 0.35 });
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTex, roughness: 0.92 });

  const gsGroup = new THREE.Group();
  gsGroup.position.set(27, -0.4, 42);
  const standBase = new THREE.Mesh(new THREE.BoxGeometry(16, 10.5, 88), concreteMat);
  standBase.position.set(6.5, 5.2, 0);
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  gsGroup.add(standBase);

  const standSlope = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.9, 86), crowdMat);
  standSlope.position.set(-2.6, 5.6, 0);
  standSlope.rotation.z = 0.56;
  gsGroup.add(standSlope);

  const standRoof = new THREE.Mesh(new THREE.BoxGeometry(21, 0.9, 92), roofMat);
  standRoof.position.set(0.2, 13.6, 0);
  standRoof.rotation.z = -0.07;
  standRoof.castShadow = true;
  gsGroup.add(standRoof);

  // Steel roof truss beams underneath canopy
  for (let z = -38; z <= 38; z += 19) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.65, 13.6, 0.65), metalMat);
    col.position.set(-5.8, 6.8, z);
    gsGroup.add(col);
    const truss = new THREE.Mesh(new THREE.BoxGeometry(18, 0.55, 0.45), metalMat);
    truss.position.set(0.2, 13.0, z);
    truss.rotation.z = -0.07;
    gsGroup.add(truss);
  }
  const gsFascia = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 92), accentStripMat);
  gsFascia.position.set(-10.1, 12.8, 0);
  gsGroup.add(gsFascia);
  trackGroup.add(gsGroup);

  // Pit Lane Garages + Mullioned Glass Race Control Tower
  const pitGroup = new THREE.Group();
  pitGroup.position.set(-25, -0.4, 32);
  const pitBody = new THREE.Mesh(new THREE.BoxGeometry(12, 6.2, 72), concreteMat);
  pitBody.position.set(0, 3.1, 0);
  pitBody.castShadow = true;
  pitBody.receiveShadow = true;
  pitGroup.add(pitBody);

  const pitFascia = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 72.4), accentStripMat);
  pitFascia.position.set(6.1, 6.0, 0);
  pitGroup.add(pitFascia);

  const towerGlassMat = new THREE.MeshPhysicalMaterial({
    map: glassFacadeTex,
    metalness: 0.55,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.65,
  });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(11, 19.0, 12.5), concreteMat);
  tower.position.set(-1, 9.5, -30);
  tower.castShadow = true;
  tower.receiveShadow = true;
  pitGroup.add(tower);

  [8.4, 12.8, 16.4].forEach((hy) => {
    const tWin = new THREE.Mesh(new THREE.BoxGeometry(11.35, 3.0, 12.85), towerGlassMat);
    tWin.position.set(-1, hy, -30);
    pitGroup.add(tWin);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.35, 13.4), trimLightMat);
    ledge.position.set(-1, hy - 1.65, -30);
    pitGroup.add(ledge);
  });
  const towerCap = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.9, 13.8), roofMat);
  towerCap.position.set(-1, 19.4, -30);
  pitGroup.add(towerCap);
  const towerStripe = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.35, 13.9), accentStripMat);
  towerStripe.position.set(-1, 18.8, -30);
  pitGroup.add(towerStripe);

  // Rooftop antenna spire
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 6.5, 8), metalMat);
  antenna.position.set(-1, 22.8, -30);
  pitGroup.add(antenna);

  // Warm recessed pit garage bays
  const bayMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    emissive: 0x3a2a14,
    emissiveIntensity: 0.35,
    roughness: 0.7,
  });
  for (let z = -22; z <= 26; z += 11) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.9, 7.4), bayMat);
    door.position.set(6.05, 1.95, z);
    pitGroup.add(door);
    const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 7.6), trimLightMat);
    hdr.position.set(6.05, 4.15, z);
    pitGroup.add(hdr);
  }
  trackGroup.add(pitGroup);

  // 9. Turn Chevron Boards, Tire Wall Stacks, and Braking Distance Boards (150 / 100 / 50)
  const chevronMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissive: 0x331c00,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const boardGeo = new THREE.BoxGeometry(1.7, 1.1, 0.14);
  const tireWallMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.92, metalness: 0.05 });
  const tireGeo = new THREE.TorusGeometry(0.42, 0.19, 8, 14);
  tireGeo.rotateX(Math.PI / 2);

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

    // 3D stacked rubber tire barriers against the concrete wall on corners
    const tp = s.pos.clone().addScaledVector(s.right, outerSide * (WALL_OFFSET - 0.52));
    for (let row = 0; row < 2; row++) {
      const tire = new THREE.Mesh(tireGeo, tireWallMat);
      tire.position.set(tp.x, tp.y + 0.3 + row * 0.4, tp.z);
      tire.castShadow = true;
      trackGroup.add(tire);
    }
  }

  // Braking distance marker boards approaching Turn 1
  [
    { idx: 28, label: '150' },
    { idx: 35, label: '100' },
    { idx: 42, label: '50' },
  ].forEach((m) => {
    const s = samples[m.idx];
    const tex = createDistanceBoardTexture(m.label);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.45, 0.12),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    const pos = s.pos.clone().addScaledVector(s.right, WALL_OFFSET - 0.4);
    sign.position.set(pos.x, pos.y + 2.35, pos.z);
    sign.rotation.y = s.yaw;
    trackGroup.add(sign);
  });

  // 10. Trackside Floodlight Towers
  const lampMaterials = [];
  const poleGeo = new THREE.CylinderGeometry(0.16, 0.28, 12.8, 10);
  const headGeo = new THREE.BoxGeometry(2.6, 0.65, 0.55);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e0,
    emissive: 0xffe4b5,
    emissiveIntensity: 1.5,
  });
  lampMaterials.push(lampMat);

  for (let i = 0; i < SAMPLES; i += 28) {
    const s = samples[i];
    const side = (i / 28) % 2 === 0 ? -1 : 1;
    const pos = s.pos.clone().addScaledVector(s.right, side * (WALL_OFFSET + 2.4));
    const pole = new THREE.Mesh(poleGeo, metalMat);
    pole.position.set(pos.x, pos.y + 6.4, pos.z);
    pole.castShadow = true;
    trackGroup.add(pole);

    const head = new THREE.Mesh(headGeo, lampMat);
    head.position.set(pos.x - s.right.x * side * 0.9, pos.y + 12.4, pos.z - s.right.z * side * 0.9);
    head.rotation.y = s.yaw + Math.PI / 2;
    trackGroup.add(head);
  }

  // 11. Realistic Alpha-Cutout Botanical Evergreen Trees (3 crossed cards per tree — NO 1998 cones!)
  const rand = seededRand(90210);
  const treePositions = [];
  for (let attempt = 0; attempt < 1800 && treePositions.length < 320; attempt++) {
    const tx = (rand() - 0.52) * 760;
    const tz = (rand() - 0.5) * 760;
    if (tx > -48 && tx < 62 && tz > -24 && tz < 106) continue;
    let ok = true;
    for (let j = 0; j < coarse.length; j++) {
      const dx = tx - coarse[j].x;
      const dz = tz - coarse[j].z;
      if (dx * dx + dz * dz < 21 * 21) { ok = false; break; }
    }
    if (!ok) continue;

    let minD2 = Infinity;
    let nearestY = 0;
    for (let j = 0; j < coarse.length; j++) {
      const d2 = (tx - coarse[j].x) ** 2 + (tz - coarse[j].z) ** 2;
      if (d2 < minD2) { minD2 = d2; nearestY = coarse[j].y; }
    }
    const radial = Math.hypot(tx + 70, tz);
    const ridge = Math.abs(Math.sin(tx * 0.0085 + tz * 0.005) * Math.cos(tz * 0.009 - tx * 0.004));
    const hill =
      Math.sin(tx * 0.011) * Math.cos(tz * 0.012) * 16 +
      Math.sin(tx * 0.025 + tz * 0.019) * 6.5 +
      Math.max(0, radial - 285) * (0.38 + ridge * 0.25);
    const ty = nearestY - 0.65 + Math.max(-2.0, hill);
    treePositions.push({ x: tx, y: ty, z: tz, sc: 0.78 + rand() * 0.96, rot: rand() * Math.PI * 2 });
  }

  const cardGeo = new THREE.PlaneGeometry(7.6, 14.0);
  cardGeo.translate(0, 6.6, 0);
  const treeMat = new THREE.MeshStandardMaterial({
    map: treeCardTex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.55,
  });

  // 3 crossed planes per tree -> realistic 3D volumetric silhouette (no alpha-discard shadow lag!)
  const instA = new THREE.InstancedMesh(cardGeo, treeMat, treePositions.length);
  const instB = new THREE.InstancedMesh(cardGeo, treeMat, treePositions.length);
  const instC = new THREE.InstancedMesh(cardGeo, treeMat, treePositions.length);
  instA.castShadow = false; instB.castShadow = false; instC.castShadow = false;
  instA.receiveShadow = true; instB.receiveShadow = true; instC.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  treePositions.forEach((tp, i) => {
    colorTmp.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.16 + rand() * 0.12, 0.78 + rand() * 0.25);
    [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((ang, idx) => {
      dummy.position.set(tp.x, tp.y - 0.35, tp.z);
      dummy.rotation.set(0, tp.rot + ang, 0);
      dummy.scale.set(tp.sc * (0.9 + (idx % 2) * 0.14), tp.sc, tp.sc);
      dummy.updateMatrix();
      if (idx === 0) { instA.setMatrixAt(i, dummy.matrix); instA.setColorAt(i, colorTmp); }
      else if (idx === 1) { instB.setMatrixAt(i, dummy.matrix); instB.setColorAt(i, colorTmp); }
      else { instC.setMatrixAt(i, dummy.matrix); instC.setColorAt(i, colorTmp); }
    });
  });
  trackGroup.add(instA, instB, instC);

  function getNearestInfo(x, z, hintIdx = -1) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    if (hintIdx >= 0) {
      for (let off = -28; off <= 28; off++) {
        const idx = (hintIdx + off + SAMPLES) % SAMPLES;
        const p = samples[idx].pos;
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < bestD2) { bestD2 = d2; bestIdx = idx; }
      }
      if (bestD2 > 34 * 34) hintIdx = -1;
    }
    if (hintIdx < 0) {
      for (let i = 0; i < SAMPLES; i++) {
        const p = samples[i].pos;
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
      }
    }
    const s = samples[bestIdx];
    const dx = x - s.pos.x;
    const dz = z - s.pos.z;
    const lateral = dx * s.right.x + dz * s.right.z;
    return { sample: s, index: bestIdx, lateral, dist: Math.sqrt(bestD2) };
  }

  function setCountdownLights(stage) {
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
