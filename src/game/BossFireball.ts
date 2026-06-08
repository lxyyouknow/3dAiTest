import * as THREE from "three";

export class BossFireball {
  readonly mesh = new THREE.Group();
  readonly velocity: THREE.Vector3;
  readonly damage: number;
  readonly radius: number;
  life: number;

  private readonly core: THREE.Mesh;
  private readonly trail: THREE.Mesh[] = [];

  constructor(
    position: THREE.Vector3,
    direction: THREE.Vector3,
    speed: number,
    damage: number,
    radius: number,
    life: number
  ) {
    this.velocity = direction.clone().normalize().multiplyScalar(speed);
    this.damage = damage;
    this.radius = radius;
    this.life = life;

    this.core = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 10),
      new THREE.MeshStandardMaterial({
        color: 0xff7a18,
        emissive: 0xd9480f,
        emissiveIntensity: 1.25,
        roughness: 0.28
      })
    );
    this.core.castShadow = true;
    this.mesh.add(this.core);

    for (let i = 0; i < 4; i += 1) {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(radius * (0.92 - i * 0.11), radius * (1.25 - i * 0.12), 12),
        new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xffb020 : 0xff4d00,
          transparent: true,
          opacity: 0.34 - i * 0.055,
          depthWrite: false
        })
      );
      flame.rotation.x = -Math.PI / 2;
      flame.position.z = -radius * (0.78 + i * 0.42);
      this.trail.push(flame);
      this.mesh.add(flame);
    }

    this.mesh.position.copy(position);
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
  }

  update(delta: number) {
    this.mesh.position.addScaledVector(this.velocity, delta);
    this.core.rotation.y += delta * 8;
    this.core.rotation.x += delta * 5;
    this.trail.forEach((flame, index) => {
      const pulse = 1 + Math.sin(performance.now() * 0.009 + index) * 0.08;
      flame.scale.setScalar(pulse);
    });
    this.life -= delta;
  }
}
