import * as THREE from "three";
import type { AppearanceUnlockConfig } from "../config/gameConfig";
import { requestRandomAppearance } from "../services/appearanceService";
import type { Player } from "./Player";

type ActiveAnimation = {
  slot: string;
  mesh: THREE.Object3D;
  elapsed: number;
  duration: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  attach: () => void;
};

export class AppearanceSystem {
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly scene: THREE.Scene;
  private readonly player: Player;
  private readonly animations: ActiveAnimation[] = [];
  private readonly equipped = new Map<string, THREE.Object3D>();

  constructor(scene: THREE.Scene, player: Player) {
    this.scene = scene;
    this.player = player;
  }

  async unlock(config: AppearanceUnlockConfig, unlockIndex: number) {
    const asset = config.assetUrl
      ? { assetUrl: config.assetUrl }
      : await requestRandomAppearance(config.slot, {
          playerId: "demo-player",
          level: config.displayLevel,
          unlockIndex
        });

    const mesh = await this.createMesh(config.slot, asset.assetUrl, config.variantTier ?? 1);
    const targetSocket =
      config.slot === "weapon" ? this.player.sockets.weaponHold : this.player.sockets[config.socket];
    const target = new THREE.Vector3();
    targetSocket.getWorldPosition(target);

    const from = target.clone();
    if (config.slot === "form") {
      from.y += 5.6;
      from.z += 0.6;
    } else if (config.slot === "weapon") {
      from.y += 7.5;
      from.x += 1.2;
    } else if (config.slot === "shoes") {
      from.y += 3.2;
      from.x -= 1.4;
    } else if (config.slot === "clothes") {
      from.y += 0.1;
      from.z += 0.1;
      mesh.scale.setScalar(1.35);
      mesh.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          const material = node.material;
          if (material instanceof THREE.MeshStandardMaterial) {
            material.transparent = true;
            material.opacity = 0.15;
          }
        }
      });
    } else {
      from.y += 4.5;
      from.z -= 8;
    }

    mesh.position.copy(from);
    this.scene.add(mesh);

    this.animations.push({
      slot: config.slot,
      mesh,
      elapsed: 0,
      duration: config.slot === "clothes" || config.slot === "form" ? 0.9 : 1.2,
      from,
      to: target,
      attach: () => this.attach(config, mesh)
    });
  }

  update(delta: number) {
    for (let i = this.animations.length - 1; i >= 0; i -= 1) {
      const animation = this.animations[i];
      animation.elapsed += delta;
      const t = Math.min(animation.elapsed / animation.duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      animation.mesh.position.lerpVectors(animation.from, animation.to, eased);
      animation.mesh.rotation.y += delta * (animation.slot === "wings" ? 3.4 : 2.2);

      if (animation.slot === "clothes") {
        animation.mesh.scale.setScalar(THREE.MathUtils.lerp(1.35, 1, eased));
        animation.mesh.traverse((node) => {
          if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial) {
            node.material.opacity = THREE.MathUtils.lerp(0.15, 0.98, eased);
          }
        });
      }

      if (t >= 1) {
        animation.attach();
        this.animations.splice(i, 1);
      }
    }
  }

  reset() {
    for (const mesh of this.equipped.values()) {
      mesh.parent?.remove(mesh);
    }
    this.equipped.clear();
    for (const animation of this.animations) {
      this.scene.remove(animation.mesh);
    }
    this.animations.length = 0;
  }

  private attach(config: AppearanceUnlockConfig, mesh: THREE.Object3D) {
    if (config.slot === "form") {
      this.scene.remove(mesh);
      this.player.setEvolutionTier(config.variantTier ?? 1);
      return;
    }

    if (this.equipped.has(config.slot)) {
      const old = this.equipped.get(config.slot);
      old?.parent?.remove(old);
    }

    this.scene.remove(mesh);
    const socket =
      config.slot === "weapon" ? this.player.sockets.weaponHold : this.player.sockets[config.socket];
    socket.add(mesh);
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);

    if (config.slot === "weapon") {
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(-0.05, 0, 0);
      this.player.setWeaponEquipped(true);
    } else if (config.slot === "shoes") {
      mesh.position.set(0, -0.02, 0.02);
    } else if (config.slot === "clothes") {
      mesh.position.set(0, 0, 0.03);
    } else if (config.slot === "wings") {
      mesh.position.set(0, 0.2, -0.12);
    }

    this.equipped.set(config.slot, mesh);
  }

  private async createMesh(slot: AppearanceUnlockConfig["slot"], assetUrl: string, tier: number) {
    if (slot === "form") {
      return this.createEvolutionToken(tier);
    }

    const texture = await this.textureLoader.loadAsync(assetUrl);
    texture.colorSpace = THREE.SRGBColorSpace;

    if (slot === "weapon") {
      const group = new THREE.Group();
      const gold = new THREE.MeshStandardMaterial({
        color: tier >= 3 ? 0xf59e0b : tier >= 2 ? 0xfacc15 : 0xeab308,
        metalness: 0.45,
        roughness: 0.28
      });
      const dark = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.42 });
      const glow = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x075985,
        emissiveIntensity: 0.55,
        roughness: 0.25
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5 + tier * 0.06, 0.24, 0.74 + tier * 0.08), gold);
      body.position.set(0.02, 0, 0.16);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.66 + tier * 0.13, 8), gold);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.z = 0.78 + tier * 0.08;
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.14, 8), dark);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.z = 1.16 + tier * 0.16;
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.34), dark);
      stock.position.set(0, -0.02, -0.42);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.18), dark);
      handle.position.set(0.02, -0.28, -0.02);
      handle.rotation.x = -0.2;
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.3), glow);
      core.position.set(0.02, 0.03, 0.24);
      group.add(body, barrel, muzzle, stock, handle, core);
      if (tier >= 2) {
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.52), glow);
        topRail.position.set(0.02, 0.18, 0.26);
        group.add(topRail);
      }
      if (tier >= 3) {
        const sideBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.9), gold);
        sideBlade.position.set(0.34, 0.02, 0.42);
        const sideBlade2 = sideBlade.clone();
        sideBlade2.position.x = -0.34;
        group.add(sideBlade, sideBlade2);
      }
      group.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
        }
      });
      group.scale.setScalar(0.72);
      return group;
    }

    if (slot === "shoes") {
      const group = new THREE.Group();
      const shoeMaterial = new THREE.MeshStandardMaterial({
        color: tier >= 3 ? 0x22d3ee : tier >= 2 ? 0x38bdf8 : 0x2563eb,
        roughness: 0.34,
        metalness: 0.18,
        map: texture
      });
      const glow = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.55,
        roughness: 0.2
      });
      for (const side of [-1, 1] as const) {
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.5 + tier * 0.05), shoeMaterial);
        shoe.position.set(side * 0.26, 0, 0.08);
        shoe.castShadow = true;
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.08 + tier * 0.01, 0.22 + tier * 0.05, 8), glow);
        jet.position.set(side * 0.26, -0.03, -0.28);
        jet.rotation.x = -Math.PI / 2;
        jet.castShadow = true;
        group.add(shoe, jet);
      }
      return group;
    }

    if (slot === "clothes") {
      const armor = new THREE.MeshStandardMaterial({
        color: tier >= 3 ? 0x4f46e5 : tier >= 2 ? 0x0ea5e9 : 0x2563eb,
        roughness: 0.34,
        metalness: 0.08
      });
      const trim = new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        roughness: 0.25,
        metalness: 0.12,
        map: texture
      });
      const group = new THREE.Group();
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.72, 0.22), armor);
      chest.position.set(0, 0.04, 0.3);
      chest.scale.x = 0.92;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.62, 0.16), armor);
      back.position.set(0, 0.06, -0.36);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 6, 18), trim);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.42, 0.08);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13 + tier * 0.025, 0),
        new THREE.MeshStandardMaterial({
          color: 0x67e8f9,
          emissive: 0x0e7490,
          emissiveIntensity: 0.5,
          roughness: 0.18
        })
      );
      gem.position.set(0, 0.08, 0.43);
      group.add(chest, back, collar, gem);
      group.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
        }
      });
      return group;
    }

    const group = new THREE.Group();
    const wingMaterial = new THREE.MeshStandardMaterial({
      color: tier >= 2 ? 0xfacc15 : 0xfde047,
      side: THREE.DoubleSide,
      roughness: 0.35,
      metalness: 0.08
    });
    const highlight = new THREE.MeshStandardMaterial({
      color: tier >= 2 ? 0x67e8f9 : 0xfff7ad,
      side: THREE.DoubleSide,
      roughness: 0.28,
      emissive: tier >= 2 ? 0x0e7490 : 0x0,
      emissiveIntensity: tier >= 2 ? 0.42 : 0,
      map: texture
    });
    group.add(this.createWingSide(-1, wingMaterial, highlight, tier));
    group.add(this.createWingSide(1, wingMaterial, highlight, tier));
    if (tier >= 2) {
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0369a1,
          emissiveIntensity: 0.85,
          roughness: 0.16
        })
      );
      core.position.set(0, 0.02, 0.02);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.58, 0.035, 8, 32),
        new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xfacc15,
          emissiveIntensity: 0.45,
          roughness: 0.22
        })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.z = -0.08;
      group.add(core, halo);
    }
    group.scale.setScalar(1 + (tier - 1) * 0.12);
    return group;
  }

  private createEvolutionToken(tier: number) {
    const group = new THREE.Group();
    const color = tier >= 3 ? 0xfacc15 : tier >= 2 ? 0xa78bfa : 0x38bdf8;
    const emissive = tier >= 3 ? 0xb45309 : tier >= 2 ? 0x6d28d9 : 0x075985;
    const core = new THREE.MeshStandardMaterial({
      color,
      emissive,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.18
    });
    const trim = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: color,
      emissiveIntensity: 0.28,
      roughness: 0.24
    });

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.5 + tier * 0.06, 1), core);
    crystal.castShadow = true;
    group.add(crystal);

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.68 + tier * 0.08, 0.035, 8, 36), trim);
    ringA.rotation.x = Math.PI / 2;
    const ringB = ringA.clone();
    ringB.rotation.y = Math.PI / 2;
    group.add(ringA, ringB);

    for (let i = 0; i < 4 + tier; i += 1) {
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), trim);
      const angle = (i / (4 + tier)) * Math.PI * 2;
      spark.position.set(Math.sin(angle) * 0.78, Math.cos(angle * 1.7) * 0.18, Math.cos(angle) * 0.78);
      group.add(spark);
    }

    return group;
  }

  private createWingSide(
    side: -1 | 1,
    wingMaterial: THREE.MeshStandardMaterial,
    highlight: THREE.MeshStandardMaterial,
    tier: number
  ) {
    const sideGroup = new THREE.Group();
    sideGroup.position.x = side * 0.22;
    sideGroup.rotation.y = side * 0.46;
    sideGroup.rotation.z = side * 0.18;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.18), wingMaterial);
    base.position.x = side * 0.08;
    base.castShadow = true;
    sideGroup.add(base);

    const featherCount = 4 + tier * 2;
    for (let i = 0; i < featherCount; i += 1) {
      const length = 0.64 + i * 0.14 + tier * 0.08;
      const feather = new THREE.Mesh(
        new THREE.BoxGeometry(tier >= 2 && i > 3 ? 0.24 : 0.2, length, 0.08),
        i % 2 === 0 ? wingMaterial : highlight
      );
      feather.position.set(side * (0.32 + i * 0.22), -0.08 - i * 0.11, -0.05);
      feather.rotation.z = side * (0.45 + i * 0.09);
      feather.rotation.y = side * 0.18;
      feather.castShadow = true;
      sideGroup.add(feather);
    }

    if (tier >= 2) {
      for (let i = 0; i < 3; i += 1) {
        const booster = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.32 + i * 0.06, 8), highlight);
        booster.position.set(side * (0.44 + i * 0.34), -0.34 - i * 0.18, -0.22);
        booster.rotation.x = Math.PI;
        booster.rotation.z = side * (0.38 + i * 0.12);
        booster.castShadow = true;
        sideGroup.add(booster);
      }
    }

    return sideGroup;
  }
}
