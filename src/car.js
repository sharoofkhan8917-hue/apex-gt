import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createCarbonTexture, createRadialGlowTexture } from './textures.js';

export const PAINT_PRESETS = [
  { name: 'Rosso Corsa', hex: '#d81b28', metal: 0.72, rough: 0.16, clear: 1.0 },
  { name: 'Papaya GT', hex: '#ff6200', metal: 0.68, rough: 0.18, clear: 1.0 },
  { name: 'Electric Cyan', hex: '#00a8e8', metal: 0.78, rough: 0.14, clear: 1.0 },
  { name: 'Pearl White', hex: '#edf0f5', metal: 0.42, rough: 0.18, clear: 1.0 },
  { name: 'British Racing', hex: '#0e4d34', metal: 0.80, rough: 0.15, clear: 1.0 },
  { name: 'Stealth Carbon', hex: '#1c1f26', metal: 0.85, rough: 0.34, clear: 0.4 },
];

let sharedCarbonTex = null;
let sharedShadowTex = null;
let sharedFlameTex = null;

function ensureShared() {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonTexture(8);
  if (!sharedShadowTex) {
    sharedShadowTex = createRadialGlowTexture('rgba(0,0,0,0.82)', 'rgba(0,0,0,0)');
  }
  if (!sharedFlameTex) {
    sharedFlameTex = createRadialGlowTexture('rgba(255,205,120,0.95)', 'rgba(255,80,10,0)');
  }
}

function makeSideExtrude(points, width, bevelSize = 0.055, bevelThickness = 0.055) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 6,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  // Center along Z of extrude, then rotateY(-PI/2) so shape X -> +Z (forward), extrude depth -> X (width)
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createWheel(radius, width, caliperColor, brakeMatRef) {
  const pivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  pivot.add(spinGroup);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x17181b,
    roughness: 0.88,
    metalness: 0.06,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x2c3038,
    roughness: 0.24,
    metalness: 0.92,
    envMapIntensity: 1.5,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2ad,
    roughness: 0.16,
    metalness: 0.96,
    envMapIntensity: 1.8,
  });

  // Tire cylinder
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 32, 1);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  spinGroup.add(tire);

  // Sidewall beveled shoulder rings
  const shoulderGeo = new THREE.TorusGeometry(radius - 0.032, 0.034, 10, 32);
  shoulderGeo.rotateY(Math.PI / 2);
  [-1, 1].forEach((side) => {
    const sh = new THREE.Mesh(shoulderGeo, tireMat);
    sh.position.x = side * (width * 0.43);
    spinGroup.add(sh);
  });

  // Outer alloy barrel lip
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.67, radius * 0.67, width * 0.96, 28, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  spinGroup.add(barrel);

  const rimRingGeo = new THREE.TorusGeometry(radius * 0.65, 0.018, 10, 28);
  rimRingGeo.rotateY(Math.PI / 2);
  [-1, 1].forEach((side) => {
    const rr = new THREE.Mesh(rimRingGeo, lipMat);
    rr.position.x = side * (width * 0.46);
    spinGroup.add(rr);
  });

  // 10 Y-style forged spokes (on both outer sides)
  const spokeGeo = new THREE.BoxGeometry(0.022, radius * 0.56, 0.026);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const sp = new THREE.Mesh(spokeGeo, i % 2 === 0 ? lipMat : rimMat);
    sp.position.set(0, Math.cos(a) * radius * 0.34, Math.sin(a) * radius * 0.34);
    sp.rotation.x = -a + (i % 2 === 0 ? 0.16 : -0.16);
    sp.scale.x = width * 16;
    spinGroup.add(sp);
  }

  // Center-lock anodized nut
  const hubGeo = new THREE.CylinderGeometry(0.055, 0.065, width * 0.98, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, new THREE.MeshStandardMaterial({
    color: caliperColor,
    metalness: 0.85,
    roughness: 0.22,
  }));
  spinGroup.add(hub);

  // Ventilated steel brake disc (spins with wheel)
  const discGeo = new THREE.CylinderGeometry(radius * 0.49, radius * 0.49, 0.032, 24);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, brakeMatRef);
  spinGroup.add(disc);

  // Fixed brake caliper (mounted on pivot, doesn't spin)
  const caliperGeo = new THREE.BoxGeometry(0.11, 0.17, 0.09);
  const caliper = new THREE.Mesh(caliperGeo, new THREE.MeshStandardMaterial({
    color: caliperColor,
    metalness: 0.5,
    roughness: 0.28,
  }));
  caliper.position.set(0, 0.03, -radius * 0.42);
  pivot.add(caliper);

  return { pivot, spinGroup };
}

/**
 * Builds a sleek sculpted GT3/hypercar with PBR clearcoat paint, cockpit, carbon aero,
 * dynamic LED headlights/tail-lights, glowing brake rotors, and an optional Meshy GLB override slot.
 */
export function createSupercar(paintPreset = PAINT_PRESETS[0], isPlayer = false) {
  ensureShared();

  const root = new THREE.Group();
  const bodyTilt = new THREE.Group(); // pitch/roll suspension group
  root.add(bodyTilt);

  const proceduralGroup = new THREE.Group();
  bodyTilt.add(proceduralGroup);

  // Slot for user-dropped Meshy .glb model
  const customGroup = new THREE.Group();
  customGroup.visible = false;
  bodyTilt.add(customGroup);

  // Soft contact shadow directly under car (always grounded)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.05, 5.75),
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.035;
  root.add(shadowPlane);

  // Materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintPreset.hex),
    metalness: paintPreset.metal,
    roughness: paintPreset.rough,
    clearcoat: paintPreset.clear,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 1.28,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: sharedCarbonTex,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f1115,
    roughness: 0.72,
    metalness: 0.25,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a111a,
    metalness: 0.15,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.84,
    envMapIntensity: 2.2,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d6de,
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.8,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdff2ff,
    emissiveIntensity: 3.4,
    roughness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x550606,
    emissive: 0xff1616,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  const brakeDiscMat = new THREE.MeshStandardMaterial({
    color: 0x626770,
    metalness: 0.85,
    roughness: 0.34,
    emissive: 0xff4500,
    emissiveIntensity: 0,
  });

  // 1. Main sculpted center fuselage (+Z is forward)
  const mainProfile = [
    [-2.18, 0.26],
    [-2.20, 0.56],
    [-2.08, 0.80],
    [-1.45, 0.86],
    [-0.95, 0.92],
    [-0.45, 0.90],
    [0.65, 0.78],
    [1.45, 0.65],
    [2.05, 0.44],
    [2.24, 0.24],
    [2.16, 0.15],
    [-2.05, 0.16],
  ];
  const mainBody = new THREE.Mesh(makeSideExtrude(mainProfile, 1.56, 0.08, 0.08), paintMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  proceduralGroup.add(mainBody);

  // 2. Sculpted front fenders (muscular wide-body arches)
  const frontFenderProf = [
    [0.52, 0.24],
    [0.68, 0.78],
    [1.22, 0.82],
    [1.68, 0.72],
    [2.08, 0.48],
    [2.15, 0.24],
    [1.76, 0.22],
    [1.66, 0.44],
    [1.48, 0.56],
    [1.18, 0.56],
    [0.98, 0.42],
    [0.90, 0.22],
  ];
  const ffGeo = makeSideExtrude(frontFenderProf, 0.36, 0.055, 0.055);
  [-0.78, 0.78].forEach((xPos) => {
    const f = new THREE.Mesh(ffGeo, paintMat);
    f.position.x = xPos;
    f.castShadow = true;
    f.receiveShadow = true;
    proceduralGroup.add(f);
  });

  // 3. Sculpted rear wide-body haunches
  const rearFenderProf = [
    [-2.08, 0.34],
    [-2.02, 0.86],
    [-1.58, 0.95],
    [-1.06, 0.94],
    [-0.58, 0.85],
    [-0.45, 0.22],
    [-0.86, 0.22],
    [-0.98, 0.50],
    [-1.18, 0.62],
    [-1.52, 0.62],
    [-1.72, 0.49],
    [-1.82, 0.28],
  ];
  const rfGeo = makeSideExtrude(rearFenderProf, 0.38, 0.068, 0.068);
  [-0.77, 0.77].forEach((xPos) => {
    const f = new THREE.Mesh(rfGeo, paintMat);
    f.position.x = xPos;
    f.castShadow = true;
    f.receiveShadow = true;
    proceduralGroup.add(f);
  });

  // 4. Inner dark wheel wells & undertray floor (narrower rear so wide tires show cleanly)
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 4.02), darkTrimMat);
  floorMesh.position.set(0, 0.18, 0.08);
  proceduralGroup.add(floorMesh);

  // Dark recessed rear fascia panel + engine deck louver slats
  const rearFascia = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.34, 0.12), darkTrimMat);
  rearFascia.position.set(0, 0.58, -2.20);
  proceduralGroup.add(rearFascia);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.035, 0.12), carbonMat);
    slat.position.set(0, 0.88 - i * 0.012, -1.25 - i * 0.19);
    slat.rotation.x = 0.08;
    proceduralGroup.add(slat);
  }

  // 5. Sleek canopy / greenhouse dome
  const canopyProf = [
    [-1.42, 0.82],
    [-0.78, 1.07],
    [-0.12, 1.11],
    [0.36, 1.04],
    [0.98, 0.72],
    [0.65, 0.68],
    [-1.15, 0.72],
  ];
  const canopy = new THREE.Mesh(makeSideExtrude(canopyProf, 1.24, 0.06, 0.06), glassMat);
  canopy.castShadow = true;
  proceduralGroup.add(canopy);

  // Roof painted strip / intake spine
  const roofProf = [
    [-1.25, 0.88],
    [-0.65, 1.125],
    [-0.1, 1.145],
    [0.14, 1.115],
    [0.06, 1.07],
    [-0.55, 1.06],
    [-1.02, 0.88],
  ];
  const roof = new THREE.Mesh(makeSideExtrude(roofProf, 0.68, 0.03, 0.03), paintMat);
  proceduralGroup.add(roof);

  // Carbon roof scoop / shark fin
  const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.36), carbonMat);
  scoop.position.set(0, 1.155, -0.35);
  proceduralGroup.add(scoop);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.78), carbonMat);
  fin.position.set(0, 1.02, -1.36);
  fin.rotation.x = -0.18;
  proceduralGroup.add(fin);

  // Interior hint (seat backs & roll bar visible through tinted glass)
  const seatGeo = new THREE.BoxGeometry(0.36, 0.44, 0.22);
  [-0.28, 0.28].forEach((xPos) => {
    const seat = new THREE.Mesh(seatGeo, darkTrimMat);
    seat.position.set(xPos, 0.74, -0.18);
    seat.rotation.x = -0.22;
    proceduralGroup.add(seat);
  });

  // 6. Side air intakes & aero blades
  const intakeGeo = new THREE.BoxGeometry(0.16, 0.32, 0.72);
  [-0.84, 0.84].forEach((xPos) => {
    const intake = new THREE.Mesh(intakeGeo, darkTrimMat);
    intake.position.set(xPos, 0.49, -0.45);
    proceduralGroup.add(intake);
  });

  // 7. Carbon front splitter, dive planes, and hood vent
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.04, 0.62), carbonMat);
  splitter.position.set(0, 0.135, 2.09);
  splitter.castShadow = true;
  proceduralGroup.add(splitter);

  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.14), darkTrimMat);
  frontGrille.position.set(0, 0.27, 2.21);
  proceduralGroup.add(frontGrille);

  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.03, 0.42), carbonMat);
  hoodVent.position.set(0, 0.66, 1.46);
  hoodVent.rotation.x = 0.26;
  proceduralGroup.add(hoodVent);

  // Side skirts
  const skirtGeo = new THREE.BoxGeometry(0.22, 0.045, 2.08);
  [-0.95, 0.95].forEach((xPos) => {
    const sk = new THREE.Mesh(skirtGeo, carbonMat);
    sk.position.set(xPos, 0.145, -0.02);
    proceduralGroup.add(sk);
  });

  // Racing stripe accent down hood & roof
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: paintPreset.name === 'Pearl White' ? 0xd81b28 : 0xf4f6fa,
    roughness: 0.22,
    metalness: 0.3,
    clearcoat: 1.0,
  });
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 1.15), stripeMat);
  hoodStripe.position.set(0, 0.65, 1.45);
  hoodStripe.rotation.x = 0.275;
  proceduralGroup.add(hoodStripe);

  // 8. Rear carbon diffuser with vertical aero strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.38), carbonMat);
  diffuser.position.set(0, 0.24, -2.14);
  proceduralGroup.add(diffuser);
  for (let i = -2; i <= 2; i++) {
    const strake = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.34), carbonMat);
    strake.position.set(i * 0.31, 0.22, -2.18);
    proceduralGroup.add(strake);
  }

  // 9. Swan-neck GT3 Rear Carbon Wing
  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.048, 0.38), carbonMat);
  wingBlade.position.set(0, 1.15, -2.12);
  wingBlade.rotation.x = -0.11;
  wingBlade.castShadow = true;
  proceduralGroup.add(wingBlade);

  const endplateGeo = new THREE.BoxGeometry(0.032, 0.26, 0.46);
  [-0.99, 0.99].forEach((xPos) => {
    const ep = new THREE.Mesh(endplateGeo, paintMat);
    ep.position.set(xPos, 1.13, -2.12);
    ep.castShadow = true;
    proceduralGroup.add(ep);
  });

  const strutGeo = new THREE.BoxGeometry(0.04, 0.38, 0.14);
  [-0.44, 0.44].forEach((xPos) => {
    const st = new THREE.Mesh(strutGeo, darkTrimMat);
    st.position.set(xPos, 0.96, -2.02);
    st.rotation.x = 0.24;
    proceduralGroup.add(st);
  });

  // 10. Side aero mirrors
  [-0.96, 0.96].forEach((xPos) => {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.06), carbonMat);
    stalk.position.set(xPos * 0.85, 0.83, 0.56);
    proceduralGroup.add(stalk);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.075, 0.12), carbonMat);
    cap.position.set(xPos, 0.86, 0.54);
    proceduralGroup.add(cap);
  });

  // 11. Dual titanium exhaust pipes + nitro flame cones
  const exhaustFlames = [];
  const pipeGeo = new THREE.CylinderGeometry(0.056, 0.062, 0.18, 16, 1, true);
  pipeGeo.rotateX(Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.095, 0.72, 12);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.36);

  [-0.14, 0.14].forEach((xPos) => {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(xPos, 0.36, -2.26);
    proceduralGroup.add(pipe);

    const fMat = new THREE.MeshBasicMaterial({
      color: 0x3ec6ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(flameGeo, fMat);
    flame.position.set(xPos, 0.36, -2.31);
    flame.visible = false;
    bodyTilt.add(flame);
    exhaustFlames.push(flame);
  });

  // 12. Sharp LED DRL Headlight blades + Tail-light continuous bar
  [-0.68, 0.68].forEach((xPos) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.058, 0.18), headlightMat);
    hl.position.set(xPos, 0.45, 2.09);
    hl.rotation.y = xPos > 0 ? 0.25 : -0.25;
    hl.rotation.x = 0.2;
    proceduralGroup.add(hl);
  });

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.052, 0.07), taillightMat);
  tailBar.position.set(0, 0.65, -2.265);
  proceduralGroup.add(tailBar);
  [-0.76, 0.76].forEach((xPos) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.115, 0.08), taillightMat);
    pod.position.set(xPos, 0.65, -2.255);
    proceduralGroup.add(pod);
  });

  // Rear diffuser rain light (flashes/glows bright F1 style)
  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.05), taillightMat);
  rainLight.position.set(0, 0.24, -2.33);
  proceduralGroup.add(rainLight);

  // Real projector headlight SpotLight for Dusk / Cyber night mood (player only to save GPU)
  let headlightBeam = null;
  if (isPlayer) {
    headlightBeam = new THREE.SpotLight(0xeef6ff, 0, 58, Math.PI / 5.2, 0.55, 1.3);
    headlightBeam.position.set(0, 0.52, 2.1);
    headlightBeam.target.position.set(0, 0.1, 18);
    bodyTilt.add(headlightBeam);
    bodyTilt.add(headlightBeam.target);
  }

  // 13. Wheels (mounted to root so suspension roll tilts body independently!)
  const caliperColor = paintPreset.name === 'Rosso Corsa' ? 0xf5b301 : 0xd81b28;
  const wheelCoords = [
    { x: 0.92, y: 0.34, z: 1.33, r: 0.34, w: 0.28, front: true },  // FL
    { x: -0.92, y: 0.34, z: 1.33, r: 0.34, w: 0.28, front: true }, // FR
    { x: 0.99, y: 0.36, z: -1.34, r: 0.36, w: 0.37, front: false }, // RL
    { x: -0.99, y: 0.36, z: -1.34, r: 0.36, w: 0.37, front: false }, // RR
  ];
  const wheels = wheelCoords.map((wc) => {
    const wheel = createWheel(wc.r, wc.w, caliperColor, brakeDiscMat);
    wheel.pivot.position.set(wc.x, wc.y, wc.z);
    root.add(wheel.pivot);
    return { ...wheel, front: wc.front, radius: wc.r };
  });

  // Track Meshy GLB custom model rotation offset (user can rotate 90° if model faces sideways)
  let customModelNode = null;
  let customYawOffset = 0;

  return {
    root,
    bodyTilt,
    paintMat,
    stripeMat,
    taillightMat,
    headlightMat,
    headlightBeam,
    brakeDiscMat,
    exhaustFlames,
    wheels,
    proceduralGroup,
    customGroup,
    setPaint(preset) {
      paintMat.color.set(preset.hex);
      paintMat.metalness = preset.metal;
      paintMat.roughness = preset.rough;
      paintMat.clearcoat = preset.clear;
      stripeMat.color.set(preset.name === 'Pearl White' ? 0xd81b28 : 0xf4f6fa);
    },
    setBrakeGlow(amount) {
      taillightMat.emissiveIntensity = 1.6 + amount * 5.2;
      brakeDiscMat.emissiveIntensity = amount * 2.2;
    },
    setHeadlightIntensity(intensity) {
      headlightMat.emissiveIntensity = 2.6 + intensity * 0.04;
      if (headlightBeam) headlightBeam.intensity = intensity;
    },
    setNitroVisual(active, time) {
      exhaustFlames.forEach((f, idx) => {
        f.visible = active;
        if (active) {
          const flick = 0.8 + Math.sin(time * 65 + idx * 2.3) * 0.28 + Math.random() * 0.25;
          f.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, flick * 1.45);
          f.material.color.setHex(Math.random() > 0.35 ? 0x2ec8ff : 0xffaa33);
        }
      });
    },
    updateWheels(steerAngle, spinDelta) {
      wheels.forEach((w) => {
        if (w.front) w.pivot.rotation.y = steerAngle;
        w.spinGroup.rotation.x += spinDelta / w.radius;
      });
    },
    rotateCustomModel() {
      if (!customModelNode) return false;
      customYawOffset += Math.PI / 2;
      customModelNode.rotation.y = customYawOffset;
      return true;
    },
    clearCustomModel() {
      while (customGroup.children.length > 0) {
        customGroup.remove(customGroup.children[0]);
      }
      customModelNode = null;
      customGroup.visible = false;
      proceduralGroup.visible = true;
      wheels.forEach((w) => (w.pivot.visible = true));
    },
    /**
     * Loads a Meshy-generated (or any custom) .glb/.gltf car model, normalizes scale/grounding,
     * enhances PBR reflections, and swaps it straight onto the player's physics chassis!
     */
    loadCustomGLB(fileOrUrl) {
      return new Promise((resolve, reject) => {
        const loader = new GLTFLoader();
        const isFile = fileOrUrl instanceof File;
        const url = isFile ? URL.createObjectURL(fileOrUrl) : fileOrUrl;

        loader.load(
          url,
          (gltf) => {
            if (isFile) URL.revokeObjectURL(url);
            const model = gltf.scene;

            // Compute bounds to auto-scale to ~4.6m length and ground flush on y = 0
            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);

            const horizontalMax = Math.max(size.x, size.z, 0.001);
            const targetLength = 4.65;
            const scale = targetLength / horizontalMax;
            model.scale.setScalar(scale);

            // Auto-orient if longest axis is X instead of Z
            customYawOffset = size.x > size.z ? Math.PI / 2 : 0;
            model.rotation.y = customYawOffset;

            model.updateMatrixWorld(true);
            const box2 = new THREE.Box3().setFromObject(model);
            const center2 = new THREE.Vector3();
            box2.getCenter(center2);
            model.position.x -= center2.x;
            model.position.z -= center2.z;
            model.position.y -= box2.min.y;

            // Boost shadows and PBR reflections for Unreal-style look
            model.traverse((obj) => {
              if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach((m) => {
                  if (m && 'envMapIntensity' in m) {
                    m.envMapIntensity = 1.6;
                    m.needsUpdate = true;
                  }
                });
              }
            });

            while (customGroup.children.length > 0) {
              customGroup.remove(customGroup.children[0]);
            }
            customGroup.add(model);
            customModelNode = model;
            customGroup.visible = true;
            proceduralGroup.visible = false;
            wheels.forEach((w) => (w.pivot.visible = false)); // Meshy car GLBs typically include wheels

            resolve({ name: isFile ? fileOrUrl.name : 'Custom GLB', length: targetLength });
          },
          undefined,
          (err) => {
            if (isFile) URL.revokeObjectURL(url);
            reject(err);
          }
        );
      });
    },
  };
}
