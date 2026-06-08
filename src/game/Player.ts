import * as THREE from "three";
import type { PlayerLevelConfig } from "../config/gameConfig";

export class Player {
  readonly group = new THREE.Group();
  readonly sockets = {
    rightHand: new THREE.Group(),
    feet: new THREE.Group(),
    body: new THREE.Group(),
    back: new THREE.Group(),
    weaponHold: new THREE.Group()
  };

  hp: number;
  maxHp: number;
  levelConfig: PlayerLevelConfig;
  attackRangeBonus = 0;

  private baseLevelConfig: PlayerLevelConfig;
  private bonusMaxHp = 0;
  private bonusAttack = 0;
  private bonusDefense = 0;
  private bonusAttackSpeed = 0;
  private bonusMoveSpeed = 0;
  private readonly modelRoot = new THREE.Group();
  private readonly bodyRoot = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private leftGrip?: THREE.Mesh;
  private rightGrip?: THREE.Mesh;
  private readonly tintableMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly baseColors = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private velocity = new THREE.Vector3();
  private damageFlash = 0;
  private runTime = 0;
  private weaponEquipped = false;
  private jumpUnlocked = false;
  private jumpHeight = 0;
  private jumpDuration = 0;
  private jumpCooldownDuration = 0;
  private jumpDistance = 0;
  private jumpTime = 0;
  private jumpCooldown = 0;
  private jumpOffset = 0;
  private jumpDirection = new THREE.Vector3();

  constructor(levelConfig: PlayerLevelConfig) {
    this.baseLevelConfig = levelConfig;
    this.levelConfig = { ...levelConfig };
    this.maxHp = this.levelConfig.maxHp;
    this.hp = this.levelConfig.maxHp;

    this.buildMesh();
  }

  setLevelConfig(config: PlayerLevelConfig) {
    this.baseLevelConfig = config;
    this.refreshEffectiveStats();
  }

  applyStatBonus(bonus: {
    maxHp?: number;
    attack?: number;
    defense?: number;
    attackSpeed?: number;
    moveSpeed?: number;
    attackRange?: number;
  }) {
    const oldMaxHp = this.maxHp;
    this.bonusMaxHp += bonus.maxHp ?? 0;
    this.bonusAttack += bonus.attack ?? 0;
    this.bonusDefense += bonus.defense ?? 0;
    this.bonusAttackSpeed += bonus.attackSpeed ?? 0;
    this.bonusMoveSpeed += bonus.moveSpeed ?? 0;
    this.attackRangeBonus += bonus.attackRange ?? 0;
    this.refreshEffectiveStats();
    const hpGain = Math.max(0, this.maxHp - oldMaxHp);
    if (hpGain > 0) {
      this.hp = Math.min(this.maxHp, this.hp + hpGain);
    }
  }

  unlockJump(height: number, duration: number, cooldown: number, distance: number) {
    this.jumpUnlocked = true;
    this.jumpHeight = height;
    this.jumpDuration = duration;
    this.jumpCooldownDuration = cooldown;
    this.jumpDistance = distance;
  }

  tryJump() {
    if (!this.jumpUnlocked || this.jumpCooldown > 0 || this.jumpTime > 0) {
      return false;
    }
    this.jumpTime = this.jumpDuration;
    this.jumpCooldown = this.jumpCooldownDuration;
    this.jumpDirection.set(0, 0, 1).applyQuaternion(this.group.quaternion).normalize();
    return true;
  }

  isJumpInvincible() {
    return this.jumpTime > 0;
  }

  getJumpCooldownState() {
    return {
      unlocked: this.jumpUnlocked,
      remaining: this.jumpCooldown,
      duration: this.jumpCooldownDuration,
      active: this.jumpTime > 0
    };
  }

  setWeaponEquipped(equipped: boolean) {
    this.weaponEquipped = equipped;
    if (equipped) {
      this.sockets.rightHand.position.set(0.28, 1.26, 0.78);
      this.sockets.weaponHold.position.set(0.02, 1.38, 0.78);
    } else {
      this.sockets.rightHand.position.set(0.82, 1.22, 0.32);
      this.sockets.weaponHold.position.set(0.82, 1.22, 0.32);
    }
    if (this.leftGrip) {
      this.leftGrip.visible = equipped;
    }
    if (this.rightGrip) {
      this.rightGrip.visible = equipped;
    }
  }

  update(delta: number, move: THREE.Vector2, arenaRadius: number, faceMoveDirection = true) {
    this.damageFlash = Math.max(0, this.damageFlash - delta * 5);
    this.jumpCooldown = Math.max(0, this.jumpCooldown - delta);
    this.updateJump(delta, arenaRadius);
    this.updateDamageTint();

    const isMoving = move.lengthSq() > 0.001;
    this.velocity.set(move.x, 0, move.y);
    if (isMoving) {
      this.velocity.normalize().multiplyScalar(this.levelConfig.moveSpeed * delta);
      this.group.position.add(this.velocity);
      if (faceMoveDirection) {
        this.group.rotation.y = Math.atan2(this.velocity.x, this.velocity.z);
      }
    }

    this.animateBody(delta, isMoving);

    const flat = new THREE.Vector2(this.group.position.x, this.group.position.z);
    if (flat.length() > arenaRadius - 2) {
      flat.setLength(arenaRadius - 2);
      this.group.position.x = flat.x;
      this.group.position.z = flat.y;
    }
  }

  faceTarget(target: THREE.Vector3) {
    const direction = target.clone().sub(this.group.position);
    direction.y = 0;
    if (direction.lengthSq() > 0.001) {
      this.group.rotation.y = Math.atan2(direction.x, direction.z);
    }
  }

  takeDamage(amount: number) {
    const finalDamage = Math.max(1, amount - this.bonusDefense);
    this.hp = Math.max(0, this.hp - finalDamage);
    this.damageFlash = 1;
  }

  getFireOrigin() {
    const origin = new THREE.Vector3();
    const socket = this.weaponEquipped ? this.sockets.weaponHold : this.sockets.rightHand;
    socket.getWorldPosition(origin);
    origin.y += 0.04;
    if (this.weaponEquipped) {
      const forward = new THREE.Vector3(0, 0, 0.86).applyQuaternion(this.group.quaternion);
      origin.add(forward);
    }
    return origin;
  }

  private animateBody(delta: number, isMoving: boolean) {
    const targetSpeed = isMoving ? 9.2 : 3.2;
    this.runTime += delta * targetSpeed;

    const swing = isMoving ? Math.sin(this.runTime) : Math.sin(this.runTime) * 0.08;
    const bounce = isMoving ? Math.abs(Math.sin(this.runTime)) * 0.085 : Math.sin(this.runTime) * 0.018;
    this.modelRoot.position.y = bounce + this.jumpOffset;

    if (this.weaponEquipped) {
      const aimBob = Math.sin(this.runTime * 0.7) * (isMoving ? 0.045 : 0.025);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -1.23 + aimBob, delta * 12);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -1.18 - aimBob, delta * 12);
      this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, -0.42, delta * 12);
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0.36, delta * 12);
      this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, -0.18, delta * 12);
      this.rightArm.rotation.y = THREE.MathUtils.lerp(this.rightArm.rotation.y, 0.16, delta * 12);
    } else {
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, swing * 0.62, delta * 12);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -swing * 0.62, delta * 12);
      this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, 0, delta * 12);
      this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, 0, delta * 12);
      this.leftArm.rotation.y = THREE.MathUtils.lerp(this.leftArm.rotation.y, 0, delta * 12);
      this.rightArm.rotation.y = THREE.MathUtils.lerp(this.rightArm.rotation.y, 0, delta * 12);
    }

    this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, -swing * 0.72, delta * 12);
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, swing * 0.72, delta * 12);
    this.head.rotation.z = Math.sin(this.runTime * 0.5) * (isMoving ? 0.045 : 0.02);
    this.bodyRoot.rotation.z = Math.sin(this.runTime) * (isMoving ? 0.035 : 0.01);
  }

  private updateDamageTint() {
    for (const material of this.tintableMaterials) {
      const base = this.baseColors.get(material);
      if (!base) {
        continue;
      }
      material.color.copy(base).lerp(new THREE.Color(0xff8a8a), this.damageFlash);
    }
  }

  private updateJump(delta: number, arenaRadius: number) {
    if (this.jumpTime <= 0 || this.jumpDuration <= 0) {
      this.jumpOffset = THREE.MathUtils.lerp(this.jumpOffset, 0, delta * 12);
      return;
    }

    this.jumpTime = Math.max(0, this.jumpTime - delta);
    const progress = 1 - this.jumpTime / this.jumpDuration;
    this.jumpOffset = Math.sin(progress * Math.PI) * this.jumpHeight;
    const dashSpeed = this.jumpDistance / this.jumpDuration;
    this.group.position.addScaledVector(this.jumpDirection, dashSpeed * delta);

    const flat = new THREE.Vector2(this.group.position.x, this.group.position.z);
    if (flat.length() > arenaRadius - 2) {
      flat.setLength(arenaRadius - 2);
      this.group.position.x = flat.x;
      this.group.position.z = flat.y;
    }
  }

  private buildMesh() {
    this.group.add(this.modelRoot);
    this.modelRoot.add(this.bodyRoot);

    const skin = this.material(0xffc99d, 0.55);
    const shirt = this.material(0xf8fafc, 0.5);
    const pants = this.material(0xdbeafe, 0.48);
    const hair = this.material(0x8b451d, 0.62);
    const boot = this.material(0x7c3f1d, 0.54);
    const eye = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.9, 5, 10), shirt);
    body.position.y = 1.25;
    body.scale.set(0.95, 1, 1.06);
    body.castShadow = true;
    this.bodyRoot.add(body);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.68), boot);
    belt.position.y = 0.95;
    belt.castShadow = true;
    this.bodyRoot.add(belt);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.12, 4, 8), skin);
    neck.position.y = 1.85;
    this.bodyRoot.add(neck);

    this.head.position.y = 2.22;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), skin);
    headMesh.scale.set(1.04, 0.96, 1);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.53, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    hairCap.position.set(0, 0.17, -0.04);
    hairCap.rotation.x = -0.22;
    hairCap.scale.set(1.08, 0.84, 1.05);
    hairCap.castShadow = true;
    this.head.add(hairCap);

    for (let i = -2; i <= 2; i += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 5), hair);
      spike.position.set(i * 0.16, 0.45 - Math.abs(i) * 0.035, 0.1);
      spike.rotation.x = 1.25;
      spike.rotation.z = -i * 0.18;
      spike.castShadow = true;
      this.head.add(spike);
    }

    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eye);
    leftEye.position.set(-0.17, 0.02, 0.47);
    const rightEye = leftEye.clone();
    rightEye.position.x = 0.17;
    this.head.add(leftEye, rightEye);
    this.modelRoot.add(this.head);

    this.createArm(this.leftArm, -0.58, skin, shirt);
    this.createArm(this.rightArm, 0.58, skin, shirt);
    this.createLeg(this.leftLeg, -0.24, pants, boot);
    this.createLeg(this.rightLeg, 0.24, pants, boot);

    this.sockets.rightHand.position.set(0.82, 1.22, 0.32);
    this.sockets.weaponHold.position.set(0.82, 1.22, 0.32);
    this.sockets.feet.position.set(0, 0.32, 0.04);
    this.sockets.body.position.set(0, 1.35, 0);
    this.sockets.back.position.set(0, 1.55, -0.48);
    this.modelRoot.add(
      this.sockets.rightHand,
      this.sockets.feet,
      this.sockets.body,
      this.sockets.back,
      this.sockets.weaponHold
    );

    this.leftGrip = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), skin);
    this.leftGrip.position.set(-0.24, 1.34, 0.88);
    this.leftGrip.visible = false;
    this.leftGrip.castShadow = true;
    this.rightGrip = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), skin);
    this.rightGrip.position.set(0.24, 1.28, 0.82);
    this.rightGrip.visible = false;
    this.rightGrip.castShadow = true;
    this.modelRoot.add(this.leftGrip, this.rightGrip);

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.82, 28),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.18,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    this.group.add(shadow);
  }

  private createArm(
    root: THREE.Group,
    side: number,
    skin: THREE.MeshStandardMaterial,
    sleeve: THREE.MeshStandardMaterial
  ) {
    root.position.set(side, 1.52, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.44, 4, 8), sleeve);
    upper.position.y = -0.2;
    upper.rotation.z = side * 0.12;
    upper.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.48, 4, 8), skin);
    forearm.position.y = -0.62;
    forearm.rotation.z = side * 0.06;
    forearm.castShadow = true;
    root.add(upper, forearm);
    this.modelRoot.add(root);
  }

  private createLeg(
    root: THREE.Group,
    side: number,
    pants: THREE.MeshStandardMaterial,
    boot: THREE.MeshStandardMaterial
  ) {
    root.position.set(side, 0.75, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.58, 4, 8), pants);
    leg.position.y = -0.28;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.42), boot);
    shoe.position.set(0, -0.66, 0.07);
    shoe.castShadow = true;
    root.add(leg, shoe);
    this.modelRoot.add(root);
  }

  private material(color: number, roughness: number) {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02 });
    this.tintableMaterials.push(material);
    this.baseColors.set(material, new THREE.Color(color));
    return material;
  }

  private refreshEffectiveStats() {
    this.levelConfig = {
      ...this.baseLevelConfig,
      maxHp: this.baseLevelConfig.maxHp + this.bonusMaxHp,
      bulletDamage: this.baseLevelConfig.bulletDamage + this.bonusAttack,
      fireInterval: Math.max(0.12, this.baseLevelConfig.fireInterval - this.bonusAttackSpeed),
      moveSpeed: this.baseLevelConfig.moveSpeed + this.bonusMoveSpeed
    };
    this.maxHp = this.levelConfig.maxHp;
    this.hp = Math.min(this.hp, this.maxHp);
  }
}
