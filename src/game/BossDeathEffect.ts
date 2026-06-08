import * as THREE from "three";

export type BossDeathEffectConfig = {
  duration: number;
  particleCount: number;
  ringCount: number;
};

export class BossDeathEffect {
  readonly group = new THREE.Group();
  private readonly duration: number;
  private readonly particles: Array<{
    mesh: THREE.Mesh;
    velocity: THREE.Vector3;
    startScale: number;
  }> = [];
  private readonly rings: THREE.Mesh[] = [];
  private elapsed = 0;

  constructor(position: THREE.Vector3, config: BossDeathEffectConfig) {
    this.duration = config.duration;
    this.group.position.copy(position);
    this.group.position.y = 1.8;

    const particleMaterial = new THREE.MeshBasicMaterial({
      color: 0xffb020,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0xfff1a8,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });

    const core = new THREE.Mesh(new THREE.SphereGeometry(1.2, 16, 10), coreMaterial);
    this.group.add(core);
    this.particles.push({
      mesh: core,
      velocity: new THREE.Vector3(0, 0.9, 0),
      startScale: 1
    });

    for (let i = 0; i < config.particleCount; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.12 + Math.random() * 0.18, 8, 6),
        particleMaterial.clone()
      );
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 4.2;
      const velocity = new THREE.Vector3(
        Math.sin(angle) * speed,
        0.7 + Math.random() * 3.4,
        Math.cos(angle) * speed
      );
      mesh.position.set(0, 0, 0);
      this.group.add(mesh);
      this.particles.push({ mesh, velocity, startScale: mesh.scale.x });
    }

    for (let i = 0; i < config.ringCount; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.6 + i * 0.22, 0.055, 8, 48),
        new THREE.MeshBasicMaterial({
          color: i === 0 ? 0xfff1a8 : 0xff5a1f,
          transparent: true,
          opacity: 0.72 - i * 0.12,
          depthWrite: false
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -1.25 + i * 0.16;
      this.group.add(ring);
      this.rings.push(ring);
    }
  }

  update(delta: number) {
    this.elapsed += delta;
    const t = Math.min(this.elapsed / this.duration, 1);
    const fade = 1 - t;

    for (const particle of this.particles) {
      particle.mesh.position.addScaledVector(particle.velocity, delta);
      particle.velocity.y -= delta * 3.6;
      particle.mesh.scale.setScalar(particle.startScale * (0.7 + fade * 0.9));
      const material = particle.mesh.material;
      if (material instanceof THREE.MeshBasicMaterial) {
        material.opacity = Math.max(0, fade);
      }
    }

    this.rings.forEach((ring, index) => {
      const scale = 1 + t * (5.5 + index * 1.2);
      ring.scale.setScalar(scale);
      const material = ring.material;
      if (material instanceof THREE.MeshBasicMaterial) {
        material.opacity = Math.max(0, fade * (0.85 - index * 0.12));
      }
    });

    return t >= 1;
  }
}
