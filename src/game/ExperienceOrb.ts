import * as THREE from "three";

const glowTexture = createGlowTexture();

export class ExperienceOrb {
  readonly mesh = new THREE.Group();
  readonly value: number;
  private collectDelay = 0.18;
  private readonly core: THREE.Sprite;
  private readonly motes: THREE.Sprite[] = [];
  private readonly trail: THREE.Sprite[] = [];

  constructor(position: THREE.Vector3, value: number) {
    this.value = value;
    this.core = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0x9eff7a,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.core.scale.set(0.68, 0.68, 1);
    this.mesh.add(this.core);

    for (let i = 0; i < 3; i += 1) {
      const mote = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: i === 0 ? 0xfef08a : 0x86efac,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      mote.scale.setScalar(0.22 - i * 0.035);
      this.motes.push(mote);
      this.mesh.add(mote);
    }

    for (let i = 0; i < 5; i += 1) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture,
          color: 0xb7ff6a,
          transparent: true,
          opacity: 0.35 - i * 0.045,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      sprite.scale.setScalar(0.34 - i * 0.04);
      this.trail.push(sprite);
      this.mesh.add(sprite);
    }

    this.mesh.position.copy(position);
    this.mesh.position.y = 0.78;
  }

  update(delta: number, target: THREE.Vector3, speed: number) {
    this.collectDelay = Math.max(0, this.collectDelay - delta);
    const time = performance.now() * 0.004;
    this.core.scale.setScalar(0.62 + Math.sin(time * 3.2) * 0.08);
    this.updateMotes(time);

    if (this.collectDelay > 0) {
      this.mesh.position.y += Math.sin(time * 2) * delta * 0.18;
      return false;
    }

    const destination = target.clone();
    destination.y = 1.55;
    const direction = destination.sub(this.mesh.position);
    const distance = direction.length();
    if (distance < 0.35) {
      return true;
    }

    direction.normalize();
    this.mesh.position.addScaledVector(direction, speed * delta);
    this.updateTrail(direction);
    return false;
  }

  private updateMotes(time: number) {
    this.motes.forEach((mote, index) => {
      const angle = time * (1.6 + index * 0.4) + index * 2.1;
      mote.position.set(Math.sin(angle) * 0.22, Math.cos(angle * 1.2) * 0.18, Math.cos(angle) * 0.12);
    });
  }

  private updateTrail(direction: THREE.Vector3) {
    const back = direction.clone().multiplyScalar(-1);
    this.trail.forEach((sprite, index) => {
      const offset = 0.18 + index * 0.14;
      sprite.position.copy(back).multiplyScalar(offset);
      sprite.position.y -= index * 0.025;
    });
  }
}

function createGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  const gradient = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.28, "rgba(220,255,150,0.95)");
  gradient.addColorStop(0.62, "rgba(80,255,130,0.34)");
  gradient.addColorStop(1, "rgba(80,255,130,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 96, 96);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
