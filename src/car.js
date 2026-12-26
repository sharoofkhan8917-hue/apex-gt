import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const PAINT_PRESETS = [
  { name: 'Rosso Corsa', hex: '#c80f18', metal: 0.72, rough: 0.14, clear: 1.0, clearRough: 0.03 },
  { name: 'Giallo Modena', hex: '#e8a200', metal: 0.65, rough: 0.16, clear: 1.0, clearRough: 0.03 },
  { name: 'Azzurro GT', hex: '#006ec7', metal: 0.80, rough: 0.13, clear: 1.0, clearRough: 0.025 },
  { name: 'Bianco Avus', hex: '#e6eaf0', metal: 0.35, rough: 0.15, clear: 1.0, clearRough: 0.03 },
  { name: 'Verde Racing', hex: '#0b4a30', metal: 0.78, rough: 0.14, clear: 1.0, clearRough: 0.03 },
  { name: 'Nero Daytona', hex: '#14171c', metal: 0.82, rough: 0.22, clear: 0.9, clearRough: 0.04 },
];

let cachedFerrariGLTF = null;
let cachedAOTex = null;

/**
 * Preloads the real sculpted Ferrari 458 Italia PBR model (Draco-compressed GLB)
 * plus its baked ground ambient occlusion shadow map.
 * Model credit: "Ferrari 458 Italia" by vicent091036 (CC BY 4.0) via Three.js examples.
 */
export async function preloadCarAssets(onProgress) {
  if (cachedFerrariGLTF && cachedAOTex) return;

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('./assets/draco/');

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const texLoader = new THREE.TextureLoader();

  const [gltf, aoTex] = await Promise.all([
    new Promise((resolve, reject) => {
      gltfLoader.load(
        './assets/ferrari.glb',
        (g) => resolve(g),
        (evt) => {
          if (onProgress && evt.total) {
            onProgress(0.1 + (evt.loaded / evt.total) * 0.45, 'Loading Ferrari 458 Italia PBR...');
          }
        },
        reject
      );
    }),
    new Promise((resolve) => {
      texLoader.load(
        './assets/ferrari_ao_alpha.png',
        (t) => resolve(t),
        undefined,
        () => resolve(null)
      );
    }),
  ]);

  cachedFerrariGLTF = gltf;
  cachedAOTex = aoTex;
  dracoLoader.dispose();
}

/**
 * Builds a photorealistic Ferrari 458 Italia racer instance with:
 * - Multi-coat physical metallic clearcoat paint (unique per car!)
 * - Real refractive tinted glass canopy revealing leather/carbon cockpit
 * - Separate spinning wheels + steering front wheel pivots + rotating steering wheel
 * - Glowing round Ferrari LED tail lights & brake heat modulation
 * - Real SpotLight projector beams for Dusk / evening mood
 * - Baked AO contact shadow directly beneath chassis & tires
 * - Built-in Meshy .glb / .gltf hot-swap slot on the exact same physics rig!
 */
export function createSupercar(paintPreset = PAINT_PRESETS[0], isPlayer = false) {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const defaultGroup = new THREE.Group();
  bodyTilt.add(defaultGroup);

  const customGroup = new THREE.Group();
  customGroup.visible = false;
  bodyTilt.add(customGroup);

  // Per-car physical automotive clearcoat materials (deep liquid metallic paint — no velvet sheen washout!)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintPreset.hex),
    metalness: paintPreset.metal,
    roughness: paintPreset.rough,
    clearcoat: paintPreset.clear,
    clearcoatRoughness: paintPreset.clearRough,
    envMapIntensity: 1.28,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a1018,
    metalness: 0.18,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    ior: 1.5,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.48,
    envMapIntensity: 1.75,
  });

  const detailsMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    metalness: 0.65,
    roughness: 0.36,
    envMapIntensity: 1.0,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xaa0404,
    emissive: 0xff1200,
    emissiveIntensity: 3.1,
    roughness: 0.18,
    metalness: 0.1,
    envMapIntensity: 0.25,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeef6ff,
    emissiveIntensity: 2.8,
    roughness: 0.08,
  });

  const wheelsSpin = [];
  const frontPivots = [];
  let steeringWheel = null;
  let aoShadowMesh = null;

  if (cachedFerrariGLTF) {
    // RotatePI so Ferrari nose (-Z inside glb) aligns with game forward (+Z)
    const modelHolder = new THREE.Group();
    modelHolder.rotation.y = Math.PI;
    defaultGroup.add(modelHolder);

    const ferrari = skeletonClone(cachedFerrariGLTF.scene);
    modelHolder.add(ferrari);

    // Normalize chassis Y so lowest tire point rests flush at y = 0
    ferrari.updateMatrixWorld(true);
    const bbox = new THREE.Box3().setFromObject(ferrari);
    ferrari.position.y -= bbox.min.y;

    // Assign realistic PBR materials & collect animated nodes
    const wheelNodes = {};
    const exteriorShadowNames = new Set([
      'body', 'trim', 'carbon_fibre_trim', 'carbon fibre', 'tire',
      'rim_fl', 'rim_fr', 'rim_rl', 'rim_rr', 'wheel',
    ]);
    ferrari.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = exteriorShadowNames.has(obj.name);
        obj.receiveShadow = obj.name === 'body' || obj.name === 'trim' || obj.name === 'tire';
      }

      if (obj.name === 'body') {
        obj.material = bodyMat;
      } else if (
        obj.name === 'rim_fl' || obj.name === 'rim_fr' ||
        obj.name === 'rim_rl' || obj.name === 'rim_rr'
      ) {
        obj.material = new THREE.MeshStandardMaterial({
          color: 0xbec4ce,
          metalness: 0.96,
          roughness: 0.18,
          envMapIntensity: 1.65,
        });
      } else if (obj.name === 'trim' || obj.name === 'carbon_fibre_trim' || obj.name === 'carbon fibre') {
        obj.material = detailsMat;
      } else if (obj.name === 'glass') {
        obj.material = glassMat;
        obj.castShadow = false;
      } else if (obj.name === 'lights_red' || obj.material?.name === 'Taillight_Glass') {
        obj.material = tailLightMat;
      } else if (obj.name === 'lights' || obj.name === 'leds') {
        obj.material = headLightMat;
      } else if (obj.name === 'brakes') {
        obj.material = new THREE.MeshStandardMaterial({
          color: 0x5c616a,
          metalness: 0.88,
          roughness: 0.28,
        });
      } else if (obj.name === 'chrome' || obj.name === 'nuts') {
        obj.material = new THREE.MeshStandardMaterial({
          color: 0xd8dce4,
          metalness: 0.98,
          roughness: 0.12,
          envMapIntensity: 1.75,
        });
      } else if (obj.name === 'wheel_fl' || obj.name === 'wheel_fr' || obj.name === 'wheel_rl' || obj.name === 'wheel_rr') {
        wheelNodes[obj.name] = obj;
      } else if (obj.name === 'steering_wheel') {
        steeringWheel = obj;
      }

      // Boost HDRI reflection intensity across all sub-materials (tire rubber stays matte!)
      if (obj.isMesh && obj.material && !Array.isArray(obj.material)) {
        if (obj.material.name === 'Tires' || obj.name === 'tire') {
          obj.material = new THREE.MeshStandardMaterial({
            color: 0x151619,
            roughness: 0.86,
            metalness: 0.04,
          });
        } else if ('envMapIntensity' in obj.material && obj.material !== bodyMat && obj.material !== glassMat) {
          obj.material.envMapIntensity = Math.max(obj.material.envMapIntensity || 1, 1.15);
        }
      }
    });

    // Reparent front wheels inside clean Y-axis pivot groups so steering never gimbal-locks spin!
    ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].forEach((wName) => {
      const w = wheelNodes[wName];
      if (!w || !w.parent) return;
      if (wName === 'wheel_fl' || wName === 'wheel_fr') {
        const pivot = new THREE.Group();
        pivot.position.copy(w.position);
        w.parent.add(pivot);
        w.position.set(0, 0, 0);
        pivot.add(w);
        frontPivots.push(pivot);
      }
      wheelsSpin.push(w);
    });

    // Baked contact ambient occlusion shadow directly beneath tires & floorpan
    if (cachedAOTex) {
      aoShadowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.655 * 4.15, 1.3 * 4.05),
        new THREE.MeshBasicMaterial({
          map: cachedAOTex,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      aoShadowMesh.rotation.x = -Math.PI / 2;
      aoShadowMesh.position.y = 0.025;
      modelHolder.add(aoShadowMesh);
    }
  } else {
    // Simple fallback box only if GLB failed to load offline
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 4.4), bodyMat);
    box.position.y = 0.65;
    defaultGroup.add(box);
  }

  // Dual center-triple nitro exhaust flames (aligned to Ferrari 458 rear diffuser!)
  const exhaustFlames = [];
  const flameGeo = new THREE.ConeGeometry(0.085, 0.78, 12);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.39);
  [-0.1, 0, 0.1].forEach((xPos) => {
    const fMat = new THREE.MeshBasicMaterial({
      color: 0x3ec6ff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(flameGeo, fMat);
    flame.position.set(xPos, 0.34, -2.28);
    flame.visible = false;
    bodyTilt.add(flame);
    exhaustFlames.push(flame);
  });

  // Real projector headlight beams (active strongly in Cyber Dusk!)
  let headlightBeam = null;
  if (isPlayer) {
    headlightBeam = new THREE.SpotLight(0xf2f7ff, 0, 72, Math.PI / 5.0, 0.6, 1.2);
    headlightBeam.position.set(0, 0.62, 2.05);
    headlightBeam.target.position.set(0, 0.0, 22);
    bodyTilt.add(headlightBeam);
    bodyTilt.add(headlightBeam.target);
  }

  // Custom Meshy GLB hot-swap slot
  let customModelNode = null;
  let customYawOffset = 0;

  return {
    root,
    bodyTilt,
    paintMat: bodyMat,
    taillightMat: tailLightMat,
    headlightMat: headLightMat,
    headlightBeam,
    exhaustFlames,
    setPaint(preset) {
      bodyMat.color.set(preset.hex);
      bodyMat.metalness = preset.metal;
      bodyMat.roughness = preset.rough;
      bodyMat.clearcoat = preset.clear;
      bodyMat.clearcoatRoughness = preset.clearRough;
    },
    setBrakeGlow(amount) {
      tailLightMat.emissiveIntensity = 1.6 + amount * 6.5;
    },
    setHeadlightIntensity(intensity) {
      headLightMat.emissiveIntensity = 2.0 + intensity * 0.06;
      if (headlightBeam) headlightBeam.intensity = intensity;
    },
    setNitroVisual(active, time) {
      exhaustFlames.forEach((f, idx) => {
        f.visible = active;
        if (active) {
          const flick = 0.78 + Math.sin(time * 65 + idx * 1.9) * 0.3 + Math.random() * 0.25;
          f.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, flick * 1.5);
          f.material.color.setHex(Math.random() > 0.3 ? 0x2ec8ff : 0xffaa33);
        }
      });
    },
    updateWheels(steerAngle, spinDelta) {
      // Ferrari modelHolder is rotated 180deg around Y: negate spin so wheels roll forward cleanly
      for (let i = 0; i < wheelsSpin.length; i++) {
        wheelsSpin[i].rotation.x -= spinDelta / 0.35;
      }
      for (let i = 0; i < frontPivots.length; i++) {
        frontPivots[i].rotation.y = steerAngle;
      }
      if (steeringWheel) {
        steeringWheel.rotation.z = -steerAngle * 2.1;
      }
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
      defaultGroup.visible = true;
    },
    loadCustomGLB(fileOrUrl) {
      return new Promise((resolve, reject) => {
        const draco = new DRACOLoader();
        draco.setDecoderPath('./assets/draco/');
        const loader = new GLTFLoader();
        loader.setDRACOLoader(draco);
        const isFile = fileOrUrl instanceof File;
        const url = isFile ? URL.createObjectURL(fileOrUrl) : fileOrUrl;

        loader.load(
          url,
          (gltf) => {
            if (isFile) URL.revokeObjectURL(url);
            draco.dispose();
            const model = gltf.scene;
            model.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            const scale = 4.55 / Math.max(size.x, size.z, 0.001);
            model.scale.setScalar(scale);

            customYawOffset = size.x > size.z ? Math.PI / 2 : 0;
            model.rotation.y = customYawOffset;
            model.updateMatrixWorld(true);
            const b2 = new THREE.Box3().setFromObject(model);
            const c2 = new THREE.Vector3();
            b2.getCenter(c2);
            model.position.x -= c2.x;
            model.position.z -= c2.z;
            model.position.y -= b2.min.y;

            model.traverse((obj) => {
              if (obj.isMesh) {
                obj.castShadow = true;
                obj.receiveShadow = true;
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach((m) => {
                  if (m && 'envMapIntensity' in m) m.envMapIntensity = 1.5;
                });
              }
            });

            while (customGroup.children.length > 0) {
              customGroup.remove(customGroup.children[0]);
            }
            customGroup.add(model);
            customModelNode = model;
            customGroup.visible = true;
            defaultGroup.visible = false;
            resolve({ name: isFile ? fileOrUrl.name : 'Custom GLB' });
          },
          undefined,
          (err) => {
            if (isFile) URL.revokeObjectURL(url);
            draco.dispose();
            reject(err);
          }
        );
      });
    },
  };
}
