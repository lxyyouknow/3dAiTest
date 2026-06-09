import * as THREE from "three";
import type { ModelAnimationConfig, PlayerLevelConfig } from "../config/gameConfig";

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
  private readonly externalVisualRoot = new THREE.Group();
  private readonly proceduralVisuals: THREE.Object3D[] = [];
  private readonly head = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly formStages: THREE.Object3D[] = [];
  private readonly formAccentMaterials: THREE.MeshStandardMaterial[] = [];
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
  private externalMixer?: THREE.AnimationMixer;
  private externalAnimConfig?: ModelAnimationConfig;
  private readonly externalActions = new Map<string, THREE.AnimationAction>();
  private currentExternalLoop?: string;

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
      this.sockets.rightHand.position.set(0.32, 1.2, 0.72);
      this.sockets.weaponHold.position.set(0, 1.2, 0.9);
    } else {
      this.sockets.rightHand.position.set(0.56, 1.2, 0.32);
      this.sockets.weaponHold.position.set(0.56, 1.2, 0.32);
    }
    if (this.leftGrip) {
      this.leftGrip.visible = equipped;
    }
    if (this.rightGrip) {
      this.rightGrip.visible = equipped;
    }
  }

  setEvolutionTier(tier: number) {
    const clampedTier = Math.max(0, Math.min(3, tier));
    this.formStages.forEach((stage, index) => {
      stage.visible = index < clampedTier;
    });
    const size = [1, 1.16, 1.34, 1.52][clampedTier];
    this.modelRoot.scale.setScalar(size);
    this.sockets.back.position.set(0, 1.38 + clampedTier * 0.16, -0.58 - clampedTier * 0.04);
    this.sockets.body.position.set(0, 1.22 + clampedTier * 0.12, 0);
    this.sockets.rightHand.position.set(0.56 + clampedTier * 0.04, 1.2 + clampedTier * 0.08, 0.32);
    this.sockets.weaponHold.position.set(0.56 + clampedTier * 0.04, 1.2 + clampedTier * 0.08, 0.32);

    const palette = [
      { color: 0x35d3c7, emissive: 0x064e3b },
      { color: 0x60a5fa, emissive: 0x1d4ed8 },
      { color: 0xa78bfa, emissive: 0x6d28d9 },
      { color: 0xfacc15, emissive: 0xb45309 }
    ][clampedTier];

    for (const material of this.formAccentMaterials) {
      material.color.setHex(palette.color);
      material.emissive.setHex(palette.emissive);
      material.emissiveIntensity = 0.18 + clampedTier * 0.12;
      this.baseColors.set(material, new THREE.Color(palette.color));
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
    this.updateExternalAnimations(delta, isMoving);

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
    this.playExternalOneShot(this.externalAnimConfig?.hit);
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
    this.modelRoot.add(this.externalVisualRoot);

    const core = this.material(0x35d3c7, 0.38);
    core.metalness = 0.08;
    core.emissive.setHex(0x064e3b);
    core.emissiveIntensity = 0.18;
    this.formAccentMaterials.push(core);
    const shell = this.material(0xf8fafc, 0.42);
    const dark = this.material(0x102a43, 0.5);
    const gold = this.material(0xfacc15, 0.3);
    const blueGlow = this.material(0x38bdf8, 0.2);
    blueGlow.emissive.setHex(0x075985);
    blueGlow.emissiveIntensity = 0.45;
    this.formAccentMaterials.push(blueGlow);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.66, 18, 12), core);
    body.position.y = 1.18;
    body.scale.set(1.02, 1.16, 0.96);
    body.castShadow = true;
    this.bodyRoot.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), shell);
    belly.position.set(0, 1.08, 0.42);
    belly.scale.set(1.05, 0.78, 0.32);
    belly.castShadow = true;
    this.bodyRoot.add(belly);

    const eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0x172554,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      roughness: 0.28
    });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMaterial);
    leftEye.position.set(-0.22, 1.32, 0.62);
    leftEye.scale.set(1, 1.25, 0.45);
    const rightEye = leftEye.clone();
    rightEye.position.x = 0.22;
    this.bodyRoot.add(leftEye, rightEye);

    const antenna = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gold);
    antenna.position.set(0, 1.98, 0.02);
    antenna.castShadow = true;
    this.bodyRoot.add(antenna);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.035, 8, 36), gold);
    ring.position.set(0, 0.78, 0.02);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = true;
    this.bodyRoot.add(ring);

    this.createFin(this.leftArm, -1, core, blueGlow);
    this.createFin(this.rightArm, 1, core, blueGlow);
    this.createPod(this.leftLeg, -0.32, dark, gold);
    this.createPod(this.rightLeg, 0.32, dark, gold);
    this.createEvolutionStages(gold, blueGlow, shell);

    this.sockets.rightHand.position.set(0.56, 1.2, 0.32);
    this.sockets.weaponHold.position.set(0.56, 1.2, 0.32);
    this.sockets.feet.position.set(0, 0.42, 0.04);
    this.sockets.body.position.set(0, 1.22, 0);
    this.sockets.back.position.set(0, 1.38, -0.58);
    this.modelRoot.add(
      this.sockets.rightHand,
      this.sockets.feet,
      this.sockets.body,
      this.sockets.back,
      this.sockets.weaponHold
    );

    this.leftGrip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), gold);
    this.leftGrip.position.set(-0.18, 1.22, 0.82);
    this.leftGrip.visible = false;
    this.leftGrip.castShadow = true;
    this.rightGrip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), gold);
    this.rightGrip.position.set(0.18, 1.22, 0.82);
    this.rightGrip.visible = false;
    this.rightGrip.castShadow = true;
    this.modelRoot.add(this.leftGrip, this.rightGrip);
    this.proceduralVisuals.push(
      this.bodyRoot,
      this.leftArm,
      this.rightArm,
      this.leftLeg,
      this.rightLeg,
      this.leftGrip,
      this.rightGrip
    );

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

  setExternalModel(model: THREE.Object3D, scaleMultiplier = 1, yawDegrees = 0, animConfig?: ModelAnimationConfig) {
    this.externalVisualRoot.clear();
    this.externalActions.clear();
    const instance = model.clone(true);
    const targetHeight = 2.45 * scaleMultiplier;
    const yaw = THREE.MathUtils.degToRad(yawDegrees);
    const box = new THREE.Box3().setFromObject(instance);
    const size = new THREE.Vector3();
    box.getSize(size);
    const currentHeight = Math.max(size.y, 0.001);
    const scale = targetHeight / currentHeight;
    instance.scale.setScalar(scale);
    instance.rotation.y = yaw;

    const alignedBox = new THREE.Box3().setFromObject(instance);
    instance.position.y -= alignedBox.min.y;
    this.externalVisualRoot.add(instance);
    this.setProceduralVisualsVisible(false);
    this.setupExternalAnimations(instance, animConfig);
  }

  clearExternalModel() {
    this.externalVisualRoot.clear();
    this.externalMixer = undefined;
    this.externalAnimConfig = undefined;
    this.externalActions.clear();
    this.currentExternalLoop = undefined;
    this.setProceduralVisualsVisible(true);
  }

  playAttackAnimation() {
    this.playExternalOneShot(this.externalAnimConfig?.attack);
  }

  private setProceduralVisualsVisible(visible: boolean) {
    for (const node of this.proceduralVisuals) {
      node.visible = visible;
    }
  }

  private setupExternalAnimations(instance: THREE.Object3D, animConfig?: ModelAnimationConfig) {
    this.externalMixer = undefined;
    this.externalAnimConfig = animConfig;
    this.currentExternalLoop = undefined;
    const animations = (instance.userData.animations as THREE.AnimationClip[] | undefined) ?? [];
    if (!animations.length || !animConfig) {
      return;
    }
    this.externalMixer = new THREE.AnimationMixer(instance);
    for (const clipName of Object.values(animConfig)) {
      if (!clipName) {
        continue;
      }
      const clip = THREE.AnimationClip.findByName(animations, clipName);
      if (!clip) {
        continue;
      }
      this.externalActions.set(clipName, this.externalMixer.clipAction(clip));
    }
    this.playExternalLoop(animConfig.idle);
  }

  private updateExternalAnimations(delta: number, isMoving: boolean) {
    this.externalMixer?.update(delta);
    if (!this.externalAnimConfig) {
      return;
    }
    this.playExternalLoop(isMoving ? this.externalAnimConfig.run : this.externalAnimConfig.idle);
  }

  private playExternalLoop(clipName?: string) {
    if (!clipName || this.currentExternalLoop === clipName) {
      return;
    }
    const action = this.externalActions.get(clipName);
    if (!action) {
      return;
    }
    for (const other of this.externalActions.values()) {
      if (other !== action) {
        other.fadeOut(0.15);
      }
    }
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.fadeIn(0.15).play();
    this.currentExternalLoop = clipName;
  }

  private playExternalOneShot(clipName?: string) {
    if (!clipName) {
      return;
    }
    const action = this.externalActions.get(clipName);
    if (!action) {
      return;
    }
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.08).play();
  }

  private createFin(
    root: THREE.Group,
    side: -1 | 1,
    core: THREE.MeshStandardMaterial,
    glow: THREE.MeshStandardMaterial
  ) {
    root.position.set(side * 0.62, 1.18, 0.02);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.54, 4), core);
    fin.rotation.z = side * -0.65;
    fin.rotation.x = Math.PI / 2;
    fin.castShadow = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glow);
    gem.position.set(side * 0.13, 0.06, 0.14);
    gem.castShadow = true;
    root.add(fin, gem);
    this.modelRoot.add(root);
  }

  private createPod(root: THREE.Group, x: number, dark: THREE.MeshStandardMaterial, gold: THREE.MeshStandardMaterial) {
    root.position.set(x, 0.58, 0.04);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), dark);
    pod.scale.set(1.25, 0.58, 1.45);
    pod.castShadow = true;
    const spark = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), gold);
    spark.position.set(0, -0.08, -0.18);
    spark.rotation.x = -Math.PI / 2;
    spark.castShadow = true;
    root.add(pod, spark);
    this.modelRoot.add(root);
  }

  private createEvolutionStages(
    gold: THREE.MeshStandardMaterial,
    glow: THREE.MeshStandardMaterial,
    shell: THREE.MeshStandardMaterial
  ) {
    const stageOne = new THREE.Group();
    for (const side of [-1, 1] as const) {
      const cheek = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glow);
      cheek.position.set(side * 0.56, 1.24, 0.5);
      cheek.castShadow = true;
      stageOne.add(cheek);

      const sideFin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 4), glow);
      sideFin.position.set(side * 0.82, 1.16, -0.02);
      sideFin.rotation.z = side * -0.95;
      sideFin.rotation.x = Math.PI / 2;
      sideFin.castShadow = true;
      stageOne.add(sideFin);
    }

    const stageTwo = new THREE.Group();
    const armorRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.04, 8, 36), gold);
    armorRing.position.set(0, 1.18, 0.02);
    armorRing.rotation.x = Math.PI / 2;
    armorRing.castShadow = true;
    stageTwo.add(armorRing);
    for (let i = 0; i < 6; i += 1) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.52), shell);
      const angle = (i / 6) * Math.PI * 2;
      plate.position.set(Math.sin(angle) * 0.72, 1.28 + (i % 2) * 0.14, Math.cos(angle) * 0.54);
      plate.rotation.y = angle;
      plate.castShadow = true;
      stageTwo.add(plate);
    }

    const stageThree = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.045, 8, 40), glow);
    halo.position.set(0, 1.88, -0.16);
    halo.rotation.x = Math.PI / 2;
    halo.castShadow = true;
    stageThree.add(halo);
    for (let i = 0; i < 8; i += 1) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.09, i % 2 === 0 ? 0.54 : 0.42, 5), gold);
      const angle = (i / 8) * Math.PI * 2;
      crown.position.set(Math.sin(angle) * 0.48, 1.9, Math.cos(angle) * 0.38);
      crown.rotation.z = -Math.sin(angle) * 0.35;
      crown.rotation.x = Math.cos(angle) * 0.28;
      crown.castShadow = true;
      stageThree.add(crown);
    }
    for (const side of [-1, 1] as const) {
      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.08), glow);
      winglet.position.set(side * 0.88, 1.08, -0.36);
      winglet.rotation.z = side * 0.72;
      winglet.rotation.y = side * 0.18;
      winglet.castShadow = true;
      stageThree.add(winglet);
    }

    this.formStages.push(stageOne, stageTwo, stageThree);
    this.formStages.forEach((stage) => {
      stage.visible = false;
      this.bodyRoot.add(stage);
    });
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
