import * as THREE from 'three';
import { createRadialGlowTexture } from './textures.js';

/**
 * High-performance pooled visual FX:
 * - Billboarding tire smoke puffs
 * - Metallic spark bursts on barrier/car collisions
 * - Persistent dark rubber skid marks stamped onto asphalt
 */
export class EffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.smokeTex = createRadialGlowTexture('rgba(225,228,235,0.68)', 'rgba(225,228,235,0)');

    // Smoke pool
    this.smokePool = [];
    this.smokeIdx = 0;
    const smokeMatBase = new THREE.SpriteMaterial({
      map: this.smokeTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    for (let i = 0; i < 90; i++) {
      const sp = new THREE.Sprite(smokeMatBase.clone());
      sp.visible = false;
      scene.add(sp);
      this.smokePool.push({
        sprite: sp,
        vel: new THREE.Vector3(),
        age: 0,
        life: 1,
        baseSize: 0.7,
      });
    }

    // Sparks pool
    this.sparkPool = [];
    this.sparkIdx = 0;
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.34);
    const sparkMatBase = new THREE.MeshBasicMaterial({
      color: 0xffc64b,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 65; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMatBase.clone());
      mesh.visible = false;
      scene.add(mesh);
      this.sparkPool.push({
        mesh,
        vel: new THREE.Vector3(),
        age: 0,
        life: 0.35,
      });
    }

    // Persistent skid mark quads ring buffer
    this.maxSkids = 360;
    this.skidIdx = 0;
    const skidGeo = new THREE.PlaneGeometry(0.32, 0.85);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c0e,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.skids = new THREE.InstancedMesh(skidGeo, skidMat, this.maxSkids);
    this.skids.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxSkids; i++) {
      this.skids.setMatrixAt(i, zero);
    }
    this.skids.instanceMatrix.needsUpdate = true;
    scene.add(this.skids);
    this._dummy = new THREE.Object3D();
  }

  emitSmoke(pos, carVel, intensity = 1) {
    const p = this.smokePool[this.smokeIdx];
    this.smokeIdx = (this.smokeIdx + 1) % this.smokePool.length;
    p.sprite.visible = true;
    p.sprite.position.copy(pos);
    p.sprite.position.y += 0.16;
    p.vel.set(
      (Math.random() - 0.5) * 1.4 - carVel.x * 0.08,
      1.1 + Math.random() * 0.9,
      (Math.random() - 0.5) * 1.4 - carVel.z * 0.08
    );
    p.age = 0;
    p.life = 0.65 + Math.random() * 0.45;
    p.baseSize = 0.55 + Math.random() * 0.35 + intensity * 0.3;
    p.sprite.material.opacity = 0.46 * Math.min(1, intensity);
    p.sprite.scale.setScalar(p.baseSize);
  }

  emitSparks(pos, count = 8) {
    for (let i = 0; i < count; i++) {
      const p = this.sparkPool[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % this.sparkPool.length;
      p.mesh.visible = true;
      p.mesh.position.copy(pos);
      p.vel.set(
        (Math.random() - 0.5) * 11,
        2.5 + Math.random() * 5.5,
        (Math.random() - 0.5) * 11
      );
      p.age = 0;
      p.life = 0.24 + Math.random() * 0.25;
      p.mesh.material.color.setHex(Math.random() > 0.35 ? 0xffbb44 : 0xfff0aa);
      p.mesh.material.opacity = 1;
    }
  }

  addSkidMark(pos, yaw, normalY = 1, slopePitch = 0) {
    this._dummy.position.set(pos.x, pos.y + 0.045, pos.z);
    this._dummy.rotation.set(slopePitch, yaw, 0, 'YXZ');
    this._dummy.scale.set(1, 1, 1);
    this._dummy.updateMatrix();
    this.skids.setMatrixAt(this.skidIdx, this._dummy.matrix);
    this.skidIdx = (this.skidIdx + 1) % this.maxSkids;
    this.skids.instanceMatrix.needsUpdate = true;
  }

  clearSkids() {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxSkids; i++) {
      this.skids.setMatrixAt(i, zero);
    }
    this.skids.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.sprite.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.sprite.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.95);
      p.sprite.scale.setScalar(p.baseSize + t * 2.15);
      p.sprite.material.opacity = (1 - t) * 0.38;
    }

    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.mesh.visible) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 18 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      p.mesh.material.opacity = 1 - p.age / p.life;
    }
  }
}
