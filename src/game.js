import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createSupercar, PAINT_PRESETS } from './car.js';
import { createTrack, TRACK_HALF_WIDTH, WALL_OFFSET } from './track.js';
import { EffectsManager } from './effects.js';
import { RaceAudio } from './audio.js';

const TOTAL_LAPS = 3;
const CAR_HALF_LENGTH = 2.2;
const CAR_HALF_WIDTH = 1.05;

const MOODS = {
  golden: {
    label: 'Golden Hour',
    elevation: 13,
    azimuth: 146,
    rayleigh: 1.65,
    mieCoefficient: 0.0055,
    mieDirectionalG: 0.82,
    cloudCoverage: 0.36,
    cloudDensity: 0.42,
    sunColor: 0xffd09b,
    sunIntensity: 2.35,
    hemiSky: 0xffe0ba,
    hemiGround: 0x2d2922,
    hemiIntensity: 0.56,
    fogColor: 0xc89a78,
    fogDensity: 0.00068,
    exposure: 0.86,
    bloomStrength: 0.16,
    bloomThreshold: 2.1,
    lampIntensity: 1.4,
    headlightIntensity: 14,
  },
  day: {
    label: 'Alpine Day',
    elevation: 44,
    azimuth: 122,
    rayleigh: 1.2,
    mieCoefficient: 0.003,
    mieDirectionalG: 0.78,
    cloudCoverage: 0.32,
    cloudDensity: 0.36,
    sunColor: 0xfff8eb,
    sunIntensity: 2.25,
    hemiSky: 0x9ed0ff,
    hemiGround: 0x38422d,
    hemiIntensity: 0.62,
    fogColor: 0xaec9e2,
    fogDensity: 0.00052,
    exposure: 0.88,
    bloomStrength: 0.1,
    bloomThreshold: 2.4,
    lampIntensity: 0.1,
    headlightIntensity: 0,
  },
  dusk: {
    label: 'Cyber Dusk',
    elevation: 2.2,
    azimuth: 162,
    rayleigh: 2.8,
    mieCoefficient: 0.012,
    mieDirectionalG: 0.85,
    cloudCoverage: 0.46,
    cloudDensity: 0.52,
    sunColor: 0xff8252,
    sunIntensity: 1.25,
    hemiSky: 0x5c72ba,
    hemiGround: 0x1c2030,
    hemiIntensity: 0.58,
    fogColor: 0x242842,
    fogDensity: 0.00125,
    exposure: 1.04,
    bloomStrength: 0.28,
    bloomThreshold: 1.35,
    lampIntensity: 4.2,
    headlightIntensity: 70,
  },
};

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function initGame(ui) {
  const container = document.getElementById('viewport');
  const width = window.innerWidth;
  const height = window.innerHeight;

  // WebGL2 Renderer with ACESFilmic tone mapping (Unreal-style dynamic range)
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(MOODS.golden.fogColor, MOODS.golden.fogDensity);

  const camera = new THREE.PerspectiveCamera(60, width / height, 0.2, 1600);

  // Post-processing composer (RenderPass -> UnrealBloomPass -> OutputPass)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    MOODS.golden.bloomStrength,
    0.55,
    MOODS.golden.bloomThreshold
  );
  composer.addPass(bloomPass);
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  // Procedural Atmospheric Sky Dome
  const sky = new Sky();
  sky.scale.setScalar(1200);
  scene.add(sky);

  // Lights
  const hemiLight = new THREE.HemisphereLight(0xffd7a8, 0x3b352c, 1.05);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffc88a, 3.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  const sSize = 56;
  sunLight.shadow.camera.left = -sSize;
  sunLight.shadow.camera.right = sSize;
  sunLight.shadow.camera.top = sSize;
  sunLight.shadow.camera.bottom = -sSize;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.08;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const sunDir = new THREE.Vector3();
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;

  // Track + Environment + Particles + Audio
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const track = createTrack(scene, maxAniso);
  const fx = new EffectsManager(scene);
  const audio = new RaceAudio();

  function bakeEnvironment(mood) {
    const phi = THREE.MathUtils.degToRad(90 - mood.elevation);
    const theta = THREE.MathUtils.degToRad(mood.azimuth);
    sunDir.setFromSphericalCoords(1, phi, theta);

    const su = sky.material.uniforms;
    su.sunPosition.value.copy(sunDir).multiplyScalar(500);
    su.rayleigh.value = mood.rayleigh;
    su.mieCoefficient.value = mood.mieCoefficient;
    su.mieDirectionalG.value = mood.mieDirectionalG;
    if (su.cloudCoverage) su.cloudCoverage.value = mood.cloudCoverage;
    if (su.cloudDensity) su.cloudDensity.value = mood.cloudDensity;

    // Bake sky into PMREM for photorealistic car clearcoat & glass reflections
    const envScene = new THREE.Scene();
    const skyClone = sky.clone();
    skyClone.material = sky.material.clone();
    if (skyClone.material.uniforms.showSunDisc) skyClone.material.uniforms.showSunDisc.value = 0;
    envScene.add(skyClone);
    const groundBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshBasicMaterial({ color: mood.hemiGround })
    );
    groundBounce.rotation.x = -Math.PI / 2;
    groundBounce.position.y = -4;
    envScene.add(groundBounce);

    const nextRT = pmrem.fromScene(envScene, 0.03);
    if (envRT) envRT.dispose();
    envRT = nextRT;
    scene.environment = envRT.texture;
    skyClone.material.dispose();
    groundBounce.geometry.dispose();
    groundBounce.material.dispose();

    // Update lights & fog
    sunLight.color.setHex(mood.sunColor);
    sunLight.intensity = mood.sunIntensity;
    hemiLight.color.setHex(mood.hemiSky);
    hemiLight.groundColor.setHex(mood.hemiGround);
    hemiLight.intensity = mood.hemiIntensity;
    scene.fog.color.setHex(mood.fogColor);
    scene.fog.density = mood.fogDensity;
    renderer.toneMappingExposure = mood.exposure;
    bloomPass.strength = mood.bloomStrength;
    bloomPass.threshold = mood.bloomThreshold;
    track.setLampIntensity(mood.lampIntensity);
    racers.forEach((r) => r.car.setHeadlightIntensity(r.isPlayer ? mood.headlightIntensity : mood.headlightIntensity * 0.1));
  }

  // Create 4 Racers (1 player + 3 competitive AI)
  const aiConfigs = [
    { name: 'V. ROSSI', paint: PAINT_PRESETS[2], skill: 0.96, lane: -3.2 },
    { name: 'K. VANCE', paint: PAINT_PRESETS[1], skill: 0.92, lane: 3.2 },
    { name: 'L. MORETTI', paint: PAINT_PRESETS[3], skill: 0.88, lane: -3.2 },
  ];

  const racers = [];
  function createRacerState(name, paint, isPlayer, skill = 1, preferredLane = 0) {
    const car = createSupercar(paint, isPlayer);
    scene.add(car.root);
    return {
      name,
      isPlayer,
      paint,
      car,
      skill,
      preferredLane,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      yaw: 0,
      pitch: 0,
      roll: 0,
      speed: 0,
      steerAngle: 0,
      throttle: 0,
      brake: 0,
      slip: 0,
      gear: 1,
      rpm: 0.15,
      nitro: 100,
      nitroActive: false,
      offroad: false,
      wrongWay: false,
      trackIdx: 0,
      prevIdx: 0,
      lap: 1,
      lapStartTime: 0,
      bestLap: Infinity,
      totalProgress: 0,
      finished: false,
      finishTime: 0,
      shiftTimer: 0,
      aiLaneTimer: 0,
      skidTimer: 0,
    };
  }

  const player = createRacerState('YOU', PAINT_PRESETS[0], true, 1, 3.2);
  racers.push(player);
  aiConfigs.forEach((cfg) => {
    racers.push(createRacerState(cfg.name, cfg.paint, false, cfg.skill, cfg.lane));
  });

  // Grid Placement (staggered 2x2 F1 start just behind gantry; player starts P4 for thrilling overtakes!)
  function placeOnGrid() {
    const N = track.samples.length;
    const slots = [
      { racer: racers[1], idx: N - 5, lat: -3.2 },  // P1
      { racer: racers[2], idx: N - 7, lat: 3.2 },   // P2
      { racer: racers[3], idx: N - 9, lat: -3.2 },  // P3
      { racer: player,    idx: N - 11, lat: 3.2 },  // P4 (Player)
    ];
    slots.forEach(({ racer, idx, lat }) => {
      const s = track.samples[idx];
      racer.pos.copy(s.pos).addScaledVector(s.right, lat);
      racer.pos.y += 0.14;
      racer.vel.set(0, 0, 0);
      racer.yaw = s.yaw;
      racer.pitch = s.pitch;
      racer.roll = 0;
      racer.speed = 0;
      racer.steerAngle = 0;
      racer.throttle = 0;
      racer.brake = 0;
      racer.slip = 0;
      racer.gear = 1;
      racer.rpm = 0.14;
      racer.nitro = 100;
      racer.nitroActive = false;
      racer.trackIdx = idx;
      racer.prevIdx = idx;
      racer.lap = 1;
      racer.lapStartTime = 0;
      racer.bestLap = Infinity;
      racer.totalProgress = (idx - N) / N; // slightly negative behind start line
      racer.finished = false;
      racer.finishTime = 0;
      racer.wrongWay = false;
      racer.car.root.position.copy(racer.pos);
      racer.car.root.rotation.set(0, racer.yaw, 0);
      racer.car.bodyTilt.rotation.set(0, 0, 0);
      racer.car.setBrakeGlow(0);
      racer.car.setNitroVisual(false, 0);
    });
    fx.clearSkids();
    track.setCountdownLights(0);
  }

  let currentMoodKey = 'golden';
  placeOnGrid();
  bakeEnvironment(MOODS[currentMoodKey]);

  // Game State Machine: 'menu' | 'countdown' | 'racing' | 'paused' | 'finished'
  let mode = 'menu';
  let countdownTimer = 0;
  let lastCountdownStage = 0;
  let raceTime = 0;
  let camMode = 0; // 0: Dynamic Chase, 1: Low GT, 2: Hood/Bonnet, 3: Orbit
  const CAM_NAMES = ['DYNAMIC CHASE', 'CLOSE GT', 'BONNET CAM', 'ORBIT CAM'];
  let showcaseAngle = 2.45;
  let elapsed = 0;
  let camPos = new THREE.Vector3(player.pos.x + 6, player.pos.y + 3, player.pos.z - 8);
  let camLook = player.pos.clone();
  let shakeAmt = 0;
  let hasCustomGLB = false;

  // Input State (keyboard + mobile touch)
  const keys = {};
  const touch = { left: false, right: false, gas: false, brake: false, drift: false, nitro: false };

  function isDown(...codes) {
    return codes.some((c) => keys[c]);
  }

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'KeyC' && mode !== 'menu') {
      camMode = (camMode + 1) % CAM_NAMES.length;
      ui.showToast(`Camera: ${CAM_NAMES[camMode]}`);
    }
    if (e.code === 'KeyM') {
      const m = !audio.muted;
      audio.setMuted(m);
      ui.updateMuteBtn(m);
    }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (mode === 'racing') {
        mode = 'paused';
        ui.setPaused(true);
      } else if (mode === 'paused') {
        mode = 'racing';
        ui.setPaused(false);
      }
    }
    if (e.code === 'KeyR' && mode === 'racing') {
      resetPlayerToTrack();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  function resetPlayerToTrack() {
    const s = track.samples[player.trackIdx];
    player.pos.copy(s.pos);
    player.pos.y += 0.14;
    player.vel.set(0, 0, 0);
    player.yaw = s.yaw;
    player.speed = 0;
    player.wrongWay = false;
    ui.showToast('Car reset to track');
  }

  function startRace() {
    audio.unlock();
    placeOnGrid();
    mode = 'countdown';
    countdownTimer = 0;
    lastCountdownStage = 0;
    raceTime = 0;
    camMode = 0;
    // Snap chase camera cleanly behind player on grid
    const fxv = Math.sin(player.yaw);
    const fzv = Math.cos(player.yaw);
    camPos.set(player.pos.x - fxv * 7.8, player.pos.y + 3.2, player.pos.z - fzv * 7.8);
    camLook.set(player.pos.x + fxv * 6, player.pos.y + 1.2, player.pos.z + fzv * 6);
    ui.onRaceStart();
  }

  // Minimap Canvas Renderer
  const mmCanvas = document.getElementById('minimap');
  const mmCtx = mmCanvas ? mmCanvas.getContext('2d') : null;
  const mmBounds = (() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    track.minimapPoints.forEach((p) => {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    });
    return { minX, maxX, minZ, maxZ };
  })();

  function drawMinimap() {
    if (!mmCtx) return;
    const w = mmCanvas.width;
    const h = mmCanvas.height;
    mmCtx.clearRect(0, 0, w, h);

    const pad = 16;
    const sx = (w - pad * 2) / (mmBounds.maxX - mmBounds.minX);
    const sz = (h - pad * 2) / (mmBounds.maxZ - mmBounds.minZ);
    const scale = Math.min(sx, sz);
    const ox = (w - (mmBounds.maxX - mmBounds.minX) * scale) / 2;
    const oz = (h - (mmBounds.maxZ - mmBounds.minZ) * scale) / 2;
    const mapX = (x) => ox + (x - mmBounds.minX) * scale;
    const mapY = (z) => h - (oz + (z - mmBounds.minZ) * scale);

    mmCtx.beginPath();
    track.minimapPoints.forEach((p, i) => {
      if (i === 0) mmCtx.moveTo(mapX(p.x), mapY(p.z));
      else mmCtx.lineTo(mapX(p.x), mapY(p.z));
    });
    mmCtx.closePath();
    mmCtx.strokeStyle = 'rgba(255,255,255,0.22)';
    mmCtx.lineWidth = 8;
    mmCtx.stroke();
    mmCtx.strokeStyle = 'rgba(255,255,255,0.82)';
    mmCtx.lineWidth = 2.5;
    mmCtx.stroke();

    // Start marker
    const s0 = track.minimapPoints[0];
    mmCtx.fillStyle = '#ff4b2b';
    mmCtx.fillRect(mapX(s0.x) - 5, mapY(s0.z) - 2, 10, 4);

    // Draw AI dots then player
    racers.forEach((r) => {
      if (r.isPlayer) return;
      mmCtx.beginPath();
      mmCtx.arc(mapX(r.pos.x), mapY(r.pos.z), 4, 0, Math.PI * 2);
      mmCtx.fillStyle = r.paint.hex;
      mmCtx.fill();
      mmCtx.strokeStyle = '#000';
      mmCtx.lineWidth = 1;
      mmCtx.stroke();
    });
    mmCtx.beginPath();
    mmCtx.arc(mapX(player.pos.x), mapY(player.pos.z), 5.5, 0, Math.PI * 2);
    mmCtx.fillStyle = '#ffffff';
    mmCtx.fill();
    mmCtx.strokeStyle = '#ff4422';
    mmCtx.lineWidth = 2;
    mmCtx.stroke();
  }

  // Update car physics (player or AI)
  function stepCar(r, dt, canDrive) {
    let throttle = 0;
    let brake = 0;
    let steerInput = 0;
    let driftHeld = false;
    let nitroHeld = false;

    const nearest = track.getNearestInfo(r.pos.x, r.pos.z, r.trackIdx);
    const N = track.samples.length;

    if (canDrive) {
      if (r.isPlayer && !r.finished) {
        throttle = isDown('KeyW', 'ArrowUp') || touch.gas ? 1 : 0;
        brake = isDown('KeyS', 'ArrowDown') || touch.brake ? 1 : 0;
        if (isDown('KeyD', 'ArrowRight') || touch.right) steerInput += 1;
        if (isDown('KeyA', 'ArrowLeft') || touch.left) steerInput -= 1;
        driftHeld = isDown('Space') || touch.drift;
        nitroHeld = (isDown('ShiftLeft', 'ShiftRight') || touch.nitro) && r.nitro > 4;
      } else {
        // AI Racer Controller with spline lookahead, curvature braking, and rubber-banding
        const lookSteps = Math.max(8, Math.min(20, Math.floor(r.speed * 0.25) + 7));
        const targetS = track.samples[(nearest.index + lookSteps) % N];
        const farS = track.samples[(nearest.index + 18) % N];

        r.aiLaneTimer -= dt;
        if (r.aiLaneTimer <= 0) {
          r.aiLaneTimer = 1.6 + Math.random() * 2.2;
          // Overtake away from nearby car ahead
          let laneOffset = Math.sin(elapsed * 0.4 + r.skill * 12) * 3.8;
          for (const other of racers) {
            if (other === r) continue;
            const d = other.pos.distanceTo(r.pos);
            if (d < 14) {
              const oInfo = track.getNearestInfo(other.pos.x, other.pos.z, other.trackIdx);
              laneOffset = oInfo.lateral > 0 ? -4.2 : 4.2;
            }
          }
          r.preferredLane = laneOffset;
        }

        const tx = targetS.pos.x + targetS.right.x * r.preferredLane;
        const tz = targetS.pos.z + targetS.right.z * r.preferredLane;
        const desiredYaw = Math.atan2(tx - r.pos.x, tz - r.pos.z);
        const yawDiff = normAngle(desiredYaw - r.yaw);
        // Remember: right turn (desiredYaw < yaw -> yawDiff < 0) needs positive steerInput
        steerInput = THREE.MathUtils.clamp(-yawDiff * 2.4, -1, 1);

        const curveAhead = Math.max(Math.abs(targetS.curvature), Math.abs(farS.curvature));
        // Subtle rubber-banding so race stays exciting
        let rubberBand = 1.0;
        if (mode === 'racing' && !player.finished) {
          const gap = r.totalProgress - player.totalProgress;
          if (gap > 0.08) rubberBand = 0.89;
          else if (gap < -0.05) rubberBand = 1.06;
        }
        const targetSpeed = (curveAhead > 0.4 ? 32 : curveAhead > 0.22 ? 48 : 78) * r.skill * rubberBand;
        if (r.speed < targetSpeed) {
          throttle = r.finished ? 0.4 : 1.0;
          brake = 0;
        } else {
          throttle = 0.12;
          brake = Math.min(0.85, (r.speed - targetSpeed) * 0.04);
        }
      }
    }

    r.throttle = throttle;
    r.brake = brake;
    r.nitroActive = nitroHeld && throttle > 0 && r.speed > 5;

    // Basis vectors (+Z forward)
    const fwdX = Math.sin(r.yaw);
    const fwdZ = Math.cos(r.yaw);
    const rightX = -Math.cos(r.yaw);
    const rightZ = Math.sin(r.yaw);

    // Decompose current world velocity into forward & lateral components
    let vFwd = r.vel.x * fwdX + r.vel.z * fwdZ;
    let vLat = r.vel.x * rightX + r.vel.z * rightZ;

    // Nitro charge / consume
    if (r.nitroActive) {
      r.nitro = Math.max(0, r.nitro - 26 * dt);
    } else {
      r.nitro = Math.min(100, r.nitro + (r.slip > 0.3 ? 11 : 4.2) * dt);
    }

    // Off-road drag
    r.offroad = Math.abs(nearest.lateral) > TRACK_HALF_WIDTH + 0.8;
    const gripFactor = r.offroad ? 0.62 : 1.0;

    // Engine & Brake Forces (m/s -> ~315 km/h top speed, ~360 km/h with Nitro!)
    const maxSpeed = r.nitroActive ? 100 : r.offroad ? 50 : 88;
    const accelPower = (r.nitroActive ? 41 : 27.5) * (r.offroad ? 0.65 : 1.0);
    if (throttle > 0) {
      const speedRatio = Math.max(0, vFwd / maxSpeed);
      vFwd += throttle * accelPower * (1 - speedRatio * 0.62) * dt;
    }
    if (brake > 0) {
      if (vFwd > 1.5) {
        vFwd -= brake * 42 * dt;
      } else {
        vFwd = Math.max(-22, vFwd - brake * 18 * dt);
      }
    }

    // Aerodynamic drag & rolling resistance
    const drag = (0.0022 * vFwd * Math.abs(vFwd) + 0.34 * vFwd) * (r.offroad ? 2.1 : 1.0);
    vFwd -= drag * dt;
    if (!throttle && !brake && Math.abs(vFwd) < 0.25) vFwd = 0;

    // Steering response tapered at high speed (feels rock-steady like Forza Horizon)
    const speedNorm = Math.min(1, Math.abs(vFwd) / 65);
    const turnRate = (driftHeld ? 2.45 : 1.92) * (1 - speedNorm * 0.38);
    const dirSign = vFwd >= -0.2 ? 1 : -1;
    const speedTurnEnable = Math.min(1, Math.abs(vFwd) / 4.2);
    r.yaw -= steerInput * turnRate * dirSign * speedTurnEnable * dt;
    r.steerAngle = THREE.MathUtils.lerp(r.steerAngle, -steerInput * (0.48 - speedNorm * 0.24), Math.min(1, dt * 11));

    // Lateral tire grip (drifting relaxes lateral damping so tail kicks out smoothly!)
    const latGrip = (driftHeld ? 2.2 : 8.8) * gripFactor;
    vLat *= Math.exp(-latGrip * dt);
    if (driftHeld && Math.abs(vFwd) > 12) {
      // Encourage clean drift kick-out
      vLat += steerInput * 5.2 * dt;
    }

    // Reconstruct world velocity
    const newFwdX = Math.sin(r.yaw);
    const newFwdZ = Math.cos(r.yaw);
    const newRightX = -Math.cos(r.yaw);
    const newRightZ = Math.sin(r.yaw);
    r.vel.x = newFwdX * vFwd + newRightX * vLat;
    r.vel.z = newFwdZ * vFwd + newRightZ * vLat;

    // Advance position & smoothly match track elevation
    r.pos.x += r.vel.x * dt;
    r.pos.z += r.vel.z * dt;

    const afterInfo = track.getNearestInfo(r.pos.x, r.pos.z, nearest.index);
    r.pos.y = THREE.MathUtils.lerp(r.pos.y, afterInfo.sample.pos.y + 0.14, Math.min(1, dt * 14));

    // Barrier collision containment (WALL_OFFSET - car half-width)
    const maxLat = WALL_OFFSET - CAR_HALF_WIDTH;
    if (Math.abs(afterInfo.lateral) > maxLat) {
      const sign = Math.sign(afterInfo.lateral);
      const corr = maxLat - Math.abs(afterInfo.lateral);
      r.pos.x += afterInfo.sample.right.x * sign * corr;
      r.pos.z += afterInfo.sample.right.z * sign * corr;

      const vn = r.vel.x * afterInfo.sample.right.x + r.vel.z * afterInfo.sample.right.z;
      if (Math.abs(vn) > 2.2) {
        r.vel.x -= afterInfo.sample.right.x * vn * 1.32;
        r.vel.z -= afterInfo.sample.right.z * vn * 1.32;
        r.vel.x *= 0.86;
        r.vel.z *= 0.86;
        fx.emitSparks(
          new THREE.Vector3(
            r.pos.x + afterInfo.sample.right.x * sign * 0.9,
            r.pos.y + 0.55,
            r.pos.z + afterInfo.sample.right.z * sign * 0.9
          ),
          r.isPlayer ? 10 : 5
        );
        if (r.isPlayer) {
          audio.playCrash(Math.min(1, Math.abs(vn) / 18));
          shakeAmt = Math.min(0.45, shakeAmt + Math.abs(vn) * 0.02);
        }
      }
    }

    r.speed = Math.hypot(r.vel.x, r.vel.z);
    r.slip = Math.min(1.5, Math.abs(vLat) / 11 + (driftHeld && r.speed > 10 ? 0.55 : 0) + (brake > 0.7 && r.speed > 26 ? 0.38 : 0));

    // Automatic 6-Speed Gearbox + RPM curve
    const kmh = Math.max(0, vFwd * 3.6);
    if (vFwd < -1) {
      r.gear = -1;
      r.rpm = Math.min(0.95, 0.22 + Math.abs(vFwd) / 26);
    } else {
      const thresholds = [0, 56, 108, 162, 218, 276, 400];
      let g = 1;
      for (let i = 1; i <= 6; i++) {
        if (kmh >= thresholds[i - 1]) g = i;
      }
      r.gear = g;
      const low = thresholds[g - 1];
      const high = thresholds[g];
      r.rpm = THREE.MathUtils.clamp(0.18 + ((kmh - low) / (high - low)) * 0.79, 0.14, 1.0);
    }

    // Lap / Progress Tracking
    r.prevIdx = r.trackIdx;
    r.trackIdx = afterInfo.index;
    const dotDir = newFwdX * afterInfo.sample.flatTan.x + newFwdZ * afterInfo.sample.flatTan.z;
    r.wrongWay = r.isPlayer && mode === 'racing' && r.speed > 4 && dotDir < -0.35;

    if (mode === 'racing') {
      // Crossed finish line forward (high index -> low index wrap)
      if (r.prevIdx > N * 0.85 && r.trackIdx < N * 0.15) {
        if (r.totalProgress > 0.45) {
          const lapDuration = raceTime - r.lapStartTime;
          if (lapDuration > 12 && lapDuration < r.bestLap) r.bestLap = lapDuration;
          r.lapStartTime = raceTime;
          r.lap++;
          if (r.isPlayer) {
            if (r.lap <= TOTAL_LAPS) {
              ui.showToast(`LAP ${r.lap}/${TOTAL_LAPS}  •  ${fmtTime(lapDuration)}`);
            }
          }
          if (r.lap > TOTAL_LAPS && !r.finished) {
            r.finished = true;
            r.finishTime = raceTime;
            if (r.isPlayer) {
              mode = 'finished';
              ui.showFinish(racers, player);
            }
          }
        }
      }
      // Compute smooth monotonic progress
      let normIdx = r.trackIdx / N;
      if (r.lap === 1 && r.totalProgress < 0 && normIdx > 0.7) {
        r.totalProgress = normIdx - 1;
      } else {
        r.totalProgress = (r.lap - 1) + normIdx;
      }
    }

    // Smoke & Persistent Skid Marks during drift or hard braking
    r.skidTimer -= dt;
    if (r.slip > 0.32 && r.speed > 8 && r.skidTimer <= 0) {
      r.skidTimer = 0.035;
      [-0.9, 0.9].forEach((side) => {
        const rearWheelPos = new THREE.Vector3(
          r.pos.x - newFwdX * 1.32 + newRightX * side,
          r.pos.y,
          r.pos.z - newFwdZ * 1.32 + newRightZ * side
        );
        fx.addSkidMark(rearWheelPos, r.yaw, 1, r.pitch);
        if (Math.random() < 0.85) {
          fx.emitSmoke(rearWheelPos, r.vel, r.slip);
        }
      });
    }

    // Visual chassis transform + suspension squat/dive/roll
    const targetPitch = afterInfo.sample.pitch;
    r.pitch = THREE.MathUtils.lerp(r.pitch, targetPitch, Math.min(1, dt * 10));
    r.car.root.position.copy(r.pos);
    r.car.root.rotation.order = 'YXZ';
    r.car.root.rotation.set(r.pitch, r.yaw, 0);

    const pitchTilt = brake * 0.048 - throttle * (r.nitroActive ? 0.042 : 0.025);
    const rollTilt = -steerInput * Math.min(1, r.speed / 30) * 0.055;
    r.car.bodyTilt.rotation.x = THREE.MathUtils.lerp(r.car.bodyTilt.rotation.x, pitchTilt, Math.min(1, dt * 10));
    r.car.bodyTilt.rotation.z = THREE.MathUtils.lerp(r.car.bodyTilt.rotation.z, rollTilt, Math.min(1, dt * 10));
    r.car.bodyTilt.position.y = Math.sin(elapsed * 18 + r.trackIdx) * (r.offroad ? 0.04 : 0.004) * Math.min(1, r.speed / 12);

    r.car.setBrakeGlow(brake);
    r.car.setNitroVisual(r.nitroActive, elapsed);
    r.car.updateWheels(r.steerAngle, vFwd * dt);
  }

  // Elastic car-to-car bump collisions
  function resolveCarCollisions() {
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const minD = 2.65;
        if (d > 0.001 && d < minD) {
          const nx = dx / d;
          const nz = dz / d;
          const overlap = (minD - d) * 0.5;
          a.pos.x -= nx * overlap;
          a.pos.z -= nz * overlap;
          b.pos.x += nx * overlap;
          b.pos.z += nz * overlap;
          const rvx = b.vel.x - a.vel.x;
          const rvz = b.vel.z - a.vel.z;
          const relN = rvx * nx + rvz * nz;
          if (relN < 0) {
            const impulse = -relN * 0.72;
            a.vel.x -= nx * impulse;
            a.vel.z -= nz * impulse;
            b.vel.x += nx * impulse;
            b.vel.z += nz * impulse;
            fx.emitSparks(new THREE.Vector3((a.pos.x + b.pos.x) * 0.5, a.pos.y + 0.6, (a.pos.z + b.pos.z) * 0.5), 6);
            if (a.isPlayer || b.isPlayer) {
              audio.playCrash(Math.min(1, Math.abs(relN) / 14));
              shakeAmt = Math.min(0.4, shakeAmt + 0.16);
            }
          }
        }
      }
    }
  }

  // Dynamic Shadow Frustum follows player for razor-sharp shadows everywhere on circuit
  function updateSunFollow() {
    sunLight.target.position.copy(player.pos);
    sunLight.position.copy(player.pos).addScaledVector(sunDir, 95);
    sunLight.target.updateMatrixWorld();
  }

  // Camera System (Showcase Orbit, Dynamic Chase, Close GT, Hood/Bonnet)
  function updateCamera(dt) {
    const fwdX = Math.sin(player.yaw);
    const fwdZ = Math.cos(player.yaw);

    if (mode === 'menu' || mode === 'finished' || camMode === 3) {
      showcaseAngle += dt * (mode === 'finished' ? 0.35 : 0.24);
      const dist = mode === 'menu' ? 7.6 : 8.4;
      const height = mode === 'menu' ? 2.45 : 2.9;
      const desired = new THREE.Vector3(
        player.pos.x + Math.sin(player.yaw + showcaseAngle) * dist,
        player.pos.y + height + Math.sin(elapsed * 0.5) * 0.22,
        player.pos.z + Math.cos(player.yaw + showcaseAngle) * dist
      );
      camPos.lerp(desired, Math.min(1, dt * 4.5));
      camLook.lerp(new THREE.Vector3(player.pos.x, player.pos.y + 0.85, player.pos.z), Math.min(1, dt * 6));
      camera.fov = THREE.MathUtils.lerp(camera.fov, 48, Math.min(1, dt * 4));
      camera.updateProjectionMatrix();
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      return;
    }

    shakeAmt = Math.max(0, shakeAmt - dt * 1.4);
    const speedRatio = Math.min(1, player.speed / 85);
    const shake = (shakeAmt + (player.nitroActive ? 0.045 : 0) + (player.offroad && player.speed > 10 ? 0.05 : 0));
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    if (camMode === 2) {
      // Hood / Bonnet speed cam
      camera.position.set(
        player.pos.x + fwdX * 0.95 + sx * 0.35,
        player.pos.y + 1.08 + sy * 0.25,
        player.pos.z + fwdZ * 0.95
      );
      camera.lookAt(player.pos.x + fwdX * 26, player.pos.y + 0.88 - player.pitch * 12, player.pos.z + fwdZ * 26);
      camera.fov = THREE.MathUtils.lerp(camera.fov, 66 + speedRatio * 18 + (player.nitroActive ? 7 : 0), Math.min(1, dt * 5));
      camera.updateProjectionMatrix();
      return;
    }

    const dist = camMode === 1 ? 5.6 : 6.9 + speedRatio * 1.35 + (player.nitroActive ? 0.85 : 0);
    const height = camMode === 1 ? 1.92 : 2.38 + speedRatio * 0.28;
    const desiredPos = new THREE.Vector3(
      player.pos.x - fwdX * dist,
      player.pos.y + height - player.pitch * 2.5,
      player.pos.z - fwdZ * dist
    );
    camPos.lerp(desiredPos, Math.min(1, dt * (camMode === 1 ? 11 : 7.5)));
    const desiredLook = new THREE.Vector3(
      player.pos.x + fwdX * 9.0,
      player.pos.y + 0.96,
      player.pos.z + fwdZ * 9.0
    );
    camLook.lerp(desiredLook, Math.min(1, dt * 11));

    const targetFov = (camMode === 1 ? 60 : 58) + speedRatio * 18 + (player.nitroActive ? 8 : 0);
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 5));
    camera.updateProjectionMatrix();
    camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
    camera.lookAt(camLook);
  }

  // Main Animation Loop
  let lastTs = performance.now();
  function animate(ts) {
    requestAnimationFrame(animate);
    const rawDt = (ts - lastTs) / 1000;
    lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    elapsed += dt;

    if (mode === 'countdown') {
      countdownTimer += dt;
      // 0..1s: 1 light, 1..2: 2, 2..3: 3, 3..3.8: 4, 3.8..4.5: 5, >=4.5: GO!
      const stage = countdownTimer < 0.7 ? 1 : countdownTimer < 1.4 ? 2 : countdownTimer < 2.1 ? 3 : countdownTimer < 2.8 ? 4 : countdownTimer < 3.4 ? 5 : 6;
      if (stage !== lastCountdownStage) {
        lastCountdownStage = stage;
        track.setCountdownLights(stage);
        audio.playCountdown(stage === 6);
        ui.setCountdown(stage === 6 ? 'GO!' : stage <= 5 ? String(6 - stage) : '');
        if (stage === 6) {
          mode = 'racing';
          setTimeout(() => ui.setCountdown(''), 850);
        }
      }
      racers.forEach((r) => stepCar(r, dt, false));
      audio.update(0.28 + Math.sin(elapsed * 12) * 0.05, 0.35, 1, 0, false, true);
    } else if (mode === 'racing' || mode === 'finished') {
      if (mode === 'racing') raceTime += dt;
      racers.forEach((r) => stepCar(r, dt, true));
      resolveCarCollisions();
      fx.update(dt);
      audio.update(player.rpm, player.throttle, player.gear, player.slip, player.nitroActive, mode === 'racing');
    } else if (mode === 'menu') {
      audio.update(0, 0, 1, 0, false, false);
    } else if (mode === 'paused') {
      audio.update(0, 0, 1, 0, false, false);
    }

    updateSunFollow();
    updateCamera(dt);
    drawMinimap();

    // Update live HUD
    const sorted = [...racers].sort((a, b) => b.totalProgress - a.totalProgress);
    const rank = sorted.indexOf(player) + 1;
    ui.updateHUD({
      kmh: Math.round(player.speed * 3.6),
      gear: player.gear === -1 ? 'R' : String(player.gear),
      rpm: player.rpm,
      nitro: player.nitro,
      nitroActive: player.nitroActive,
      lap: Math.min(TOTAL_LAPS, player.lap),
      totalLaps: TOTAL_LAPS,
      position: rank,
      totalCars: racers.length,
      raceTime: fmtTime(raceTime),
      bestLap: fmtTime(player.bestLap),
      wrongWay: player.wrongWay,
    });

    composer.render();
  }

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
  });

  // Start rendering live 3D showcase immediately!
  requestAnimationFrame(animate);

  return {
    startRace,
    restartRace: () => startRace(),
    returnToMenu: () => {
      mode = 'menu';
      placeOnGrid();
      ui.setMenuVisible(true);
    },
    setPaint: (index) => {
      const p = PAINT_PRESETS[index];
      if (!p) return;
      player.paint = p;
      player.car.setPaint(p);
    },
    setMood: (key) => {
      if (!MOODS[key]) return;
      currentMoodKey = key;
      bakeEnvironment(MOODS[key]);
    },
    cycleCamera: () => {
      camMode = (camMode + 1) % CAM_NAMES.length;
      ui.showToast(`Camera: ${CAM_NAMES[camMode]}`);
    },
    toggleMute: () => {
      audio.unlock();
      const m = !audio.muted;
      audio.setMuted(m);
      return m;
    },
    togglePause: () => {
      if (mode === 'racing') { mode = 'paused'; return true; }
      if (mode === 'paused') { mode = 'racing'; return false; }
      return false;
    },
    setTouchControl: (key, val) => {
      if (key in touch) touch[key] = val;
    },
    loadMeshyGLB: async (file) => {
      const info = await player.car.loadCustomGLB(file);
      hasCustomGLB = true;
      return info;
    },
    rotateCustomModel: () => player.car.rotateCustomModel(),
    clearCustomModel: () => {
      player.car.clearCustomModel();
      hasCustomGLB = false;
    },
    hasCustomGLB: () => hasCustomGLB,
    getMoods: () => Object.entries(MOODS).map(([k, v]) => ({ key: k, label: v.label })),
    getPaints: () => PAINT_PRESETS,
    // Read-only state helper for smooth QA checks
    getDebugState: () => ({
      mode,
      kmh: Math.round(player.speed * 3.6),
      lap: player.lap,
      camMode: CAM_NAMES[camMode],
      mood: currentMoodKey,
      pos: { x: +player.pos.x.toFixed(1), y: +player.pos.y.toFixed(1), z: +player.pos.z.toFixed(1) },
    }),
  };
}
