import * as THREE from "three";
import type { BulletStyle } from "../config/gameConfig";

export class Bullet {
  readonly mesh: THREE.Object3D;
  readonly velocity: THREE.Vector3;
  readonly damage: number;
  life = 1.8;

  constructor(
    position: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    damage: number,
    style: BulletStyle = "basic"
  ) {
    this.damage = damage;
    this.velocity = direction.clone().normalize().multiplyScalar(speed);
    this.mesh = style === "weapon" ? this.createWeaponBullet(direction) : this.createBasicBullet();
    this.mesh.position.copy(position);
  }

  update(delta: number) {
    this.mesh.position.addScaledVector(this.velocity, delta);
    this.life -= delta;
  }

  private createBasicBullet() {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xaa6a00,
        roughness: 0.36
      })
    );
    mesh.castShadow = true;
    return mesh;
  }

  private createWeaponBullet(direction: THREE.Vector3) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 8),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 1.15,
        roughness: 0.18
      })
    );
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.13, 0.62, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        transparent: true,
        opacity: 0.92
      })
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.z = -0.26;

    const trail = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.7, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      })
    );
    trail.rotation.x = -Math.PI / 2;
    trail.position.z = -0.58;

    group.add(trail, beam, core);
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
    return group;
  }
}
