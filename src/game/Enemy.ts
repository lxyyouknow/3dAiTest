import * as THREE from "three";
import type { EnemyConfig } from "../config/gameConfig";
import { createTextSprite } from "./labels";

export class Enemy {
  readonly group = new THREE.Group();
  readonly config: EnemyConfig;
  hp: number;
  readonly maxHp: number;
  readonly label: ReturnType<typeof createTextSprite>;
  contactCooldown = 0;
  isBoss: boolean;

  private readonly modelRoot = new THREE.Group();
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  private readonly baseColor: THREE.Color;
  private hitFlash = 0;
  private walkTime = Math.random() * Math.PI * 2;

  constructor(config: EnemyConfig, position: THREE.Vector3) {
    this.config = config;
    this.hp = config.hp;
    this.maxHp = config.hp;
    this.isBoss = config.kind === "boss";
    this.group.position.copy(position);

    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: this.getBaseColor(),
      roughness: 0.54,
      metalness: 0.02
    });
    this.baseColor = this.bodyMaterial.color.clone();

    this.buildMesh();
    this.label = createTextSprite(String(this.hp), {
      fontSize: this.isBoss ? 42 : 46,
      color: this.isBoss ? "#fef2f2" : "#ffffff",
      background: this.isBoss ? "rgba(127, 29, 29, 0.82)" : "rgba(15, 23, 42, 0.78)"
    });
    this.label.sprite.position.y = this.config.kind === "boss" ? 5.85 : 1.55 + this.config.radius * 2.15;
    this.group.add(this.label.sprite);
  }

  update(delta: number, target: THREE.Vector3) {
    this.contactCooldown = Math.max(0, this.contactCooldown - delta);
    this.hitFlash = Math.max(0, this.hitFlash - delta * 5);
    this.bodyMaterial.color.copy(this.baseColor).lerp(new THREE.Color(0xffffff), this.hitFlash);

    const direction = target.clone().sub(this.group.position);
    direction.y = 0;
    if (direction.lengthSq() > 0.01) {
      direction.normalize();
      this.group.position.addScaledVector(direction, this.config.speed * delta);
      this.group.rotation.y = Math.atan2(direction.x, direction.z);
      this.walkTime += delta * (this.config.kind === "boss" ? 3.2 : 6.2);
      this.modelRoot.position.y = Math.abs(Math.sin(this.walkTime)) * (this.isBoss ? 0.08 : 0.12);
      this.modelRoot.rotation.z = Math.sin(this.walkTime) * (this.isBoss ? 0.025 : 0.055);
    }
  }

  takeHit(damage: number) {
    this.hp = Math.max(0, this.hp - damage);
    this.label.setText(String(this.hp));
    this.hitFlash = 1;
    const pulse = this.group.scale.x + 0.07;
    this.group.scale.setScalar(Math.min(pulse, this.isBoss ? 1.16 : 1.12));
  }

  afterFrameScale(delta: number) {
    this.group.scale.lerp(new THREE.Vector3(1, 1, 1), delta * 6);
  }

  dispose() {
    this.label.dispose();
  }

  private buildMesh() {
    this.group.add(this.modelRoot);
    if (this.config.kind === "boss") {
      this.buildBoss();
    } else if (this.config.kind === "fast") {
      this.buildMonster(0.78, false);
    } else if (this.config.kind === "strong") {
      this.buildMonster(1.25, true);
    } else if (this.config.kind === "tank") {
      this.buildMonster(1.48, true);
    } else if (this.config.kind === "elite") {
      this.buildMonster(1.62, true);
    } else {
      this.buildMonster(0.92, false);
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(this.config.radius * 1.2, 32),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: this.isBoss ? 0.28 : 0.2,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    this.group.add(shadow);
  }

  private buildMonster(scale: number, strong: boolean) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 9, 7), this.bodyMaterial);
    body.position.y = 1.05 * scale;
    body.scale.set(1.05 * scale, 0.92 * scale, 1.02 * scale);
    body.castShadow = true;
    this.modelRoot.add(body);

    const hornMaterial = new THREE.MeshStandardMaterial({
      color: strong ? 0xfde6b3 : 0xe5e7eb,
      roughness: 0.42
    });
    this.addHorn(-0.58 * scale, 1.9 * scale, 0.1 * scale, 0.32 * scale, hornMaterial);
    this.addHorn(0.58 * scale, 1.9 * scale, 0.1 * scale, -0.32 * scale, hornMaterial);

    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: strong ? 0x22c55e : 0xfacc15,
      emissive: strong ? 0x0b3b1c : 0x3f2f00,
      emissiveIntensity: 0.55,
      roughness: 0.3
    });
    this.addEye(-0.28 * scale, 1.18 * scale, 0.83 * scale, eyeMaterial);
    this.addEye(0.28 * scale, 1.18 * scale, 0.83 * scale, eyeMaterial);

    const footMaterial = new THREE.MeshStandardMaterial({ color: strong ? 0xa33a09 : 0x0e7490, roughness: 0.55 });
    this.addFoot(-0.45 * scale, 0.18 * scale, 0.34 * scale, footMaterial);
    this.addFoot(0.45 * scale, 0.18 * scale, 0.34 * scale, footMaterial);

    if (strong) {
      const spikeMaterial = new THREE.MeshStandardMaterial({ color: 0xfeedd0, roughness: 0.42 });
      for (let i = -1; i <= 1; i += 1) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16 * scale, 0.42 * scale, 5), spikeMaterial);
        spike.position.set(i * 0.38 * scale, 1.65 * scale, -0.72 * scale);
        spike.rotation.x = -0.72;
        spike.castShadow = true;
        this.modelRoot.add(spike);
      }
    }
  }

  private buildBoss() {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.65, 10, 8), this.bodyMaterial);
    body.position.y = 2.05;
    body.scale.set(1.05, 0.98, 1.05);
    body.castShadow = true;
    this.modelRoot.add(body);

    const hornMaterial = new THREE.MeshStandardMaterial({ color: 0xffedd5, roughness: 0.4 });
    this.addHorn(-1.08, 3.45, 0.08, 0.54, hornMaterial, 1.55);
    this.addHorn(1.08, 3.45, 0.08, -0.54, hornMaterial, 1.55);

    const crownMaterial = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.35,
      roughness: 0.28
    });
    for (let i = -1; i <= 1; i += 1) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.22, i === 0 ? 0.72 : 0.54, 5), crownMaterial);
      crown.position.set(i * 0.38, 3.72 + (i === 0 ? 0.1 : 0), 0.18);
      crown.castShadow = true;
      this.modelRoot.add(crown);
    }

    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.8,
      roughness: 0.24
    });
    this.addEye(-0.48, 2.3, 1.45, eyeMaterial, 0.18);
    this.addEye(0.48, 2.3, 1.45, eyeMaterial, 0.18);

    const toothMaterial = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.38 });
    for (let i = -1; i <= 1; i += 2) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 4), toothMaterial);
      tooth.position.set(i * 0.34, 1.66, 1.55);
      tooth.rotation.x = Math.PI;
      tooth.castShadow = true;
      this.modelRoot.add(tooth);
    }

    const footMaterial = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55 });
    this.addFoot(-0.78, 0.3, 0.58, footMaterial, 1.35);
    this.addFoot(0.78, 0.3, 0.58, footMaterial, 1.35);
  }

  private addHorn(
    x: number,
    y: number,
    z: number,
    tilt: number,
    material: THREE.MeshStandardMaterial,
    scale = 1
  ) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22 * scale, 0.82 * scale, 6), material);
    horn.position.set(x, y, z);
    horn.rotation.z = tilt;
    horn.rotation.x = -0.12;
    horn.castShadow = true;
    this.modelRoot.add(horn);
  }

  private addEye(x: number, y: number, z: number, material: THREE.MeshStandardMaterial, scale = 0.13) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(scale, 8, 6), material);
    eye.position.set(x, y, z);
    eye.scale.y = 0.68;
    this.modelRoot.add(eye);
  }

  private addFoot(x: number, y: number, z: number, material: THREE.MeshStandardMaterial, scale = 1) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.22 * scale, 8, 6), material);
    foot.position.set(x, y, z);
    foot.scale.set(1.15, 0.55, 1.25);
    foot.castShadow = true;
    this.modelRoot.add(foot);
  }

  private getBaseColor() {
    if (this.config.kind === "small") {
      return 0x12c7ce;
    }
    if (this.config.kind === "fast") {
      return 0x84cc16;
    }
    if (this.config.kind === "strong") {
      return 0xf97316;
    }
    if (this.config.kind === "tank") {
      return 0x7c3aed;
    }
    if (this.config.kind === "elite") {
      return 0xef4444;
    }
    return 0xdc2626;
  }
}
