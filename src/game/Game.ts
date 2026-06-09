import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  BOSS_DEATH_EFFECT_CONFIG,
  CAMERA_CONFIG,
  ENVIRONMENT_CONFIG,
  GAMEPLAY_CONFIG,
  type AppearanceUnlockConfig,
  type BossAttackConfig,
  type BulletStyle,
  type EnemyKind
} from "../config/gameConfig";
import { GameDataManager, type s_equip_item, type s_skill_item } from "../game_data/GameDataManager";
import type { s_boss_item } from "../game_data/s_boss";
import type { s_role_lev_item } from "../game_data/s_role_lev";
import { AppearanceSystem } from "./AppearanceSystem";
import { BossDeathEffect } from "./BossDeathEffect";
import { BossFireball } from "./BossFireball";
import { Bullet } from "./Bullet";
import { Enemy } from "./Enemy";
import { ExperienceOrb } from "./ExperienceOrb";
import { Player } from "./Player";

type GameState = "playing" | "ending" | "won" | "lost";
type MapObstacle = {
  position: THREE.Vector3;
  radius: number;
};

type GroundBounds = {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

type PreloadedModels = {
  tree?: THREE.Object3D;
  ground?: THREE.Object3D;
  rock?: THREE.Object3D;
  bush?: THREE.Object3D;
  lamp?: THREE.Object3D;
};

const ENVIRONMENT_MODEL_URLS = {
  tree: "/game-assets/models/environment/props/tree.glb",
  ground: "/game-assets/models/environment/props/ground.glb",
  rock: "/game-assets/models/environment/props/rock.glb",
  bush: "/game-assets/models/environment/props/bush.glb",
  lamp: "/game-assets/models/environment/props/lamp.glb"
} as const;

export class Game {
  private readonly root: HTMLDivElement;
  private readonly scene = new THREE.Scene();
  private readonly clock = new THREE.Clock();
  private readonly renderer = new THREE.WebGLRenderer({ antialias: true });
  private readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 140);
  private readonly gltfLoader = new GLTFLoader();
  private readonly input = {
    keys: new Set<string>(),
    pointerActive: false,
    pointerStart: new THREE.Vector2(),
    pointerCurrent: new THREE.Vector2()
  };

  private player!: Player;
  private appearanceSystem!: AppearanceSystem;
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private bossFireballs: BossFireball[] = [];
  private bossDeathEffects: BossDeathEffect[] = [];
  private orbs: ExperienceOrb[] = [];
  private mapObstacles: MapObstacle[] = [];
  private groundBounds?: GroundBounds;
  private groundVisual?: THREE.Object3D;
  private grassDetailGroup?: THREE.Group;
  private environmentModels: PreloadedModels = {};
  private environmentGroup?: THREE.Group;
  private readonly modelCache = new Map<string, THREE.Object3D>();
  private readonly pendingModelLoads = new Map<string, Promise<THREE.Object3D>>();
  private playerModelRequestId = 0;
  private state: GameState = "playing";
  private paused = false;
  private unlockOverlayOpen = false;
  private exp = 0;
  private unlockIndex = 0;
  private spawnTimer = 0;
  private fireTimer = 0;
  private bossSurvivalActive = false;
  private bossSurvivalTimer = 0;
  private bossSpawned = false;
  private damageToastCooldown = 0;
  private playerHitCooldown = 0;
  private screenDamageFlash = 0;
  private bulletStyle: BulletStyle = "basic";
  private bossAttackTimer = 0;
  private bossAttackWave = 0;
  private pauseButton?: HTMLButtonElement;
  private restartButton?: HTMLButtonElement;
  private bossAttackPool: BossAttackConfig[] = [];
  private playerFallActive = false;
  private playerFallTimer = 0;

  private hud = {
    hp: document.createElement("strong"),
    hpBar: document.createElement("div"),
    level: document.createElement("strong"),
    bullets: document.createElement("strong"),
    expLabel: document.createElement("span"),
    expBar: document.createElement("div"),
    bossPanel: document.createElement("div"),
    bossHpText: document.createElement("strong"),
    bossHpBar: document.createElement("div"),
    feed: document.createElement("div"),
    damageFlash: document.createElement("div"),
    skillButton: document.createElement("button"),
    skillIcon: document.createElement("img"),
    skillLevel: document.createElement("span"),
    skillCooldown: document.createElement("div"),
    skillCooldownText: document.createElement("strong")
  };

  constructor(
    root: HTMLDivElement,
    private readonly gameData: GameDataManager,
    preloadedModels: PreloadedModels = {}
  ) {
    this.root = root;
    this.player = new Player(this.getLevelConfig(1));
    this.appearanceSystem = new AppearanceSystem(this.scene, this.player);
    this.bossAttackPool = this.createBossAttackPool();
    this.environmentModels = { ...preloadedModels };
    for (const [key, url] of Object.entries(ENVIRONMENT_MODEL_URLS)) {
      const model = this.environmentModels[key as keyof PreloadedModels];
      if (model) {
        this.modelCache.set(url, model);
      }
    }
  }

  start() {
    this.setupDom();
    this.setupScene();
    this.setupInput();
    this.resetGame();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private setupDom() {
    this.root.innerHTML = "";
    const container = document.createElement("div");
    container.className = "game-root";
    this.renderer.domElement.className = "game-canvas";
    container.append(this.renderer.domElement);

    const hudShell = document.createElement("div");
    hudShell.className = "hud-shell";
    const hud = document.createElement("div");
    hud.className = "hud";

    const hudPanel = document.createElement("div");
    hudPanel.className = "hud-panel";
    this.hud.level.className = "level-text";

    const hpWrap = document.createElement("div");
    hpWrap.className = "hp-wrap";
    const hpTop = document.createElement("div");
    hpTop.className = "bar-top";
    const hpTitle = document.createElement("span");
    hpTitle.textContent = "生命";
    hpTop.append(hpTitle, this.hud.hp);
    const hpBar = document.createElement("div");
    hpBar.className = "hp-bar";
    hpBar.append(this.hud.hpBar);
    hpWrap.append(hpTop, hpBar);

    const progressWrap = document.createElement("div");
    progressWrap.className = "progress-wrap";
    const progressTop = document.createElement("div");
    progressTop.className = "progress-top";
    const expTitle = document.createElement("span");
    expTitle.textContent = "经验";
    this.hud.expLabel.textContent = "0 / 0";
    progressTop.append(expTitle, this.hud.expLabel);
    const progress = document.createElement("div");
    progress.className = "progress";
    progress.append(this.hud.expBar);
    progressWrap.append(progressTop, progress);
    hudPanel.append(this.hud.level, hpWrap, progressWrap);
    hud.append(hudPanel);

    this.hud.bossPanel.className = "boss-panel";
    this.hud.bossPanel.hidden = true;
    const bossTop = document.createElement("div");
    bossTop.className = "boss-top";
    const bossName = document.createElement("span");
    bossName.textContent = "BOSS";
    this.hud.bossHpText.textContent = "0 / 0";
    bossTop.append(bossName, this.hud.bossHpText);
    const bossHealth = document.createElement("div");
    bossHealth.className = "boss-health";
    bossHealth.append(this.hud.bossHpBar);
    this.hud.bossPanel.append(bossTop, bossHealth);

    this.hud.feed.className = "feed";
    const skillDock = document.createElement("div");
    skillDock.className = "skill-dock";
    this.hud.skillButton.className = "skill-button";
    this.hud.skillButton.type = "button";
    this.hud.skillButton.hidden = false;
    this.hud.skillButton.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.tryUseJumpSkill(true);
    });
    this.hud.skillIcon.alt = "跳跃";
    this.hud.skillIcon.src = "/game-assets/optimized/ui/skill-wing-jump-256.png";
    this.hud.skillLevel.className = "skill-level";
    this.hud.skillLevel.textContent = "未解锁";
    this.hud.skillCooldown.className = "skill-cooldown";
    this.hud.skillCooldownText.textContent = "";
    this.hud.skillButton.append(
      this.hud.skillIcon,
      this.hud.skillLevel,
      this.hud.skillCooldown,
      this.hud.skillCooldownText
    );
    skillDock.append(this.hud.skillButton);
    const mobileHint = document.createElement("div");
    mobileHint.className = "mobile-hint";
    const actions = document.createElement("div");
    actions.className = "game-actions";
    this.pauseButton = document.createElement("button");
    this.pauseButton.type = "button";
    this.pauseButton.setAttribute("aria-label", "暂停");
    this.pauseButton.textContent = "暂停";
    this.pauseButton.addEventListener("click", () => this.togglePause());
    this.restartButton = document.createElement("button");
    this.restartButton.type = "button";
    this.restartButton.setAttribute("aria-label", "重开");
    this.restartButton.textContent = "重开";
    this.restartButton.addEventListener("click", () => this.resetGame());
    actions.append(this.pauseButton, this.restartButton);
    hudShell.append(actions, hud, skillDock);
    container.append(hudShell, this.hud.bossPanel, this.hud.feed, mobileHint);
    this.hud.damageFlash.className = "damage-flash";
    container.append(this.hud.damageFlash);
    this.root.append(container);
  }

  private setupScene() {
    const mobilePerformanceMode = this.isMobilePerformanceMode();
    this.scene.background = new THREE.Color(0x87b6ef);
    this.scene.fog = new THREE.Fog(0x87b6ef, 42, 98);
    this.renderer.shadowMap.enabled = !mobilePerformanceMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobilePerformanceMode ? 1.35 : 2));

    const hemi = new THREE.HemisphereLight(0xeaf7ff, 0x4f8f45, 1.8);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(12, 18, 10);
    sun.castShadow = !mobilePerformanceMode;
    sun.shadow.mapSize.set(mobilePerformanceMode ? 1024 : 2048, mobilePerformanceMode ? 1024 : 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 50;
    this.scene.add(sun);

    this.addGround();

    if (this.hasEnvironmentModels()) {
      this.configureEnvironmentModels();
      this.addMapProps();
    } else {
      this.addGrassDetails();
      this.addMapProps();
      void this.loadEnvironmentModels();
    }

    this.camera.position.set(0, CAMERA_CONFIG.portraitOffset.y, CAMERA_CONFIG.portraitOffset.z);
    this.camera.lookAt(0, 0, 0);
    window.addEventListener("resize", () => this.resize());
    window.visualViewport?.addEventListener("resize", () => this.resize());
    window.visualViewport?.addEventListener("scroll", () => this.resize());
    this.resize();
  }

  private setupInput() {
    window.addEventListener("keydown", (event) => {
      this.input.keys.add(event.key.toLowerCase());
      if (event.code === "Space") {
        event.preventDefault();
        this.tryUseJumpSkill(false);
      }
      if (event.key.toLowerCase() === "r" && this.state !== "playing") {
        this.resetGame();
      }
    });
    window.addEventListener("keyup", (event) => this.input.keys.delete(event.key.toLowerCase()));

    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (event) => {
      this.input.pointerActive = true;
      this.input.pointerStart.set(event.clientX, event.clientY);
      this.input.pointerCurrent.copy(this.input.pointerStart);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!this.input.pointerActive) {
        return;
      }
      this.input.pointerCurrent.set(event.clientX, event.clientY);
    });
    canvas.addEventListener("pointerup", () => {
      this.input.pointerActive = false;
    });
    canvas.addEventListener("pointercancel", () => {
      this.input.pointerActive = false;
    });
  }

  private resetGame() {
    this.clearSceneEntities();
    this.state = "playing";
    this.paused = false;
    this.unlockOverlayOpen = false;
    this.exp = 0;
    this.unlockIndex = 0;
    this.spawnTimer = 0;
    this.fireTimer = 0;
    this.bossSurvivalActive = false;
    this.bossSurvivalTimer = 0;
    this.bossSpawned = false;
    this.damageToastCooldown = 0;
    this.playerHitCooldown = 0;
    this.bulletStyle = "basic";
    this.bossAttackPool = this.createBossAttackPool();
    this.bossAttackTimer = this.getShortestBossAttackInterval() * 0.7;
    this.bossAttackWave = 0;
    this.playerFallActive = false;
    this.playerFallTimer = 0;
    this.hud.bossPanel.hidden = true;
    this.hud.bossHpBar.style.width = "0%";
    this.hud.skillButton.hidden = false;
    this.hud.skillButton.classList.add("is-locked");
    this.hud.skillButton.classList.remove("is-ready", "is-active");
    this.hud.skillIcon.src = "/game-assets/optimized/ui/skill-wing-jump-256.png";
    this.hud.skillLevel.textContent = "未解锁";
    this.hud.skillCooldown.style.height = "0%";
    this.hud.skillCooldownText.textContent = "";
    const roleLevel = this.gameData.getRoleLevel(1);
    this.player = new Player(this.getLevelConfig(1));
    this.appearanceSystem = new AppearanceSystem(this.scene, this.player);
    this.scene.add(this.player.group);
    void this.applyPlayerModelForLevel(roleLevel);
    for (let i = 0; i < GAMEPLAY_CONFIG.initialEnemyCount; i += 1) {
      this.spawnEnemy(this.pickEnemyKind());
    }
    this.hideOverlay();
    this.hideUnlockOverlay();
    this.updatePauseButton();
    this.toast("WASD 或拖拽移动，自动射击最近怪物");
    this.updateHud();
  }

  private clearSceneEntities() {
    this.scene.remove(this.player.group);
    this.appearanceSystem.reset();
    for (const enemy of this.enemies) {
      enemy.dispose();
      this.scene.remove(enemy.group);
    }
    for (const bullet of this.bullets) {
      this.scene.remove(bullet.mesh);
    }
    for (const fireball of this.bossFireballs) {
      this.scene.remove(fireball.mesh);
    }
    for (const effect of this.bossDeathEffects) {
      this.scene.remove(effect.group);
    }
    for (const orb of this.orbs) {
      this.scene.remove(orb.mesh);
    }
    this.enemies = [];
    this.bullets = [];
    this.bossFireballs = [];
    this.bossDeathEffects = [];
    this.orbs = [];
  }

  private tick() {
    const delta = Math.min(this.clock.getDelta(), 0.033);
    if (this.state === "playing" && !this.paused) {
      this.update(delta);
    } else if (this.state === "ending") {
      this.updateBossDeathEffects(delta);
    }
    this.render();
  }

  private update(delta: number) {
    const move = this.getMoveVector();
    this.damageToastCooldown = Math.max(0, this.damageToastCooldown - delta);
    this.playerHitCooldown = Math.max(0, this.playerHitCooldown - delta);
    this.screenDamageFlash = Math.max(0, this.screenDamageFlash - delta * 3.6);
    if (!this.playerFallActive) {
      const attackTarget = this.findNearestEnemyInAttackRange();
      this.player.update(delta, move, GAMEPLAY_CONFIG.arenaRadius, !attackTarget);
      if (!this.player.isJumpInvincible()) {
        this.resolveObstacleCollision(this.player.group.position, 0.72);
      }
      if (attackTarget) {
        this.player.faceTarget(attackTarget.group.position);
      }
      if (this.isPlayerOutsideGroundBounds()) {
        this.startPlayerFallDeath();
      }
      this.updatePlayerFallDeath(delta);
      this.appearanceSystem.update(delta);
      this.updateCamera(delta);

      if (this.playerFallActive) {
        this.updateHud();
        this.updateDamageFlash();
        return;
      }

      this.updateSpawning(delta);

      this.updateEnemies(delta);
      this.updateFiring(delta, attackTarget);
      this.updateBullets(delta);
      this.updateBossAttacks(delta);
      this.updateBossFireballs(delta);
      this.updateOrbs(delta);
      this.updateHud();
      this.updateDamageFlash();
      return;
    }

    this.updatePlayerFallDeath(delta);
    this.appearanceSystem.update(delta);
    this.updateCamera(delta);
    this.updateHud();
    this.updateDamageFlash();
  }

  private startPlayerFallDeath() {
    if (this.playerFallActive || this.state !== "playing") {
      return;
    }
    this.playerFallActive = true;
    this.playerFallTimer = 0.78;
    this.toast("掉出地图，正在坠落");
  }

  private updatePlayerFallDeath(delta: number) {
    if (!this.playerFallActive) {
      return;
    }
    this.playerFallTimer = Math.max(0, this.playerFallTimer - delta);
    this.player.group.position.y -= delta * 11.5;
    this.player.group.rotation.z += delta * 4.4;
    this.player.group.rotation.x = THREE.MathUtils.lerp(this.player.group.rotation.x, -0.45, delta * 5);
    if (this.playerFallTimer <= 0) {
      this.player.hp = 0;
      this.finish("lost");
    }
  }

  private updateSpawning(delta: number) {
    if (this.bossSpawned) {
      return;
    }

    if (this.bossSurvivalActive) {
      this.bossSurvivalTimer = Math.max(0, this.bossSurvivalTimer - delta);
      this.spawnTimer -= delta;
      if (this.spawnTimer <= 0 && this.enemies.length < GAMEPLAY_CONFIG.survivalMaxEnemies) {
        const available = GAMEPLAY_CONFIG.survivalMaxEnemies - this.enemies.length;
        const count = Math.min(GAMEPLAY_CONFIG.survivalSpawnBatchSize, available);
        for (let i = 0; i < count; i += 1) {
          this.spawnEnemy(this.pickEnemyKind());
        }
        this.spawnTimer = GAMEPLAY_CONFIG.survivalSpawnInterval;
      }
      if (this.bossSurvivalTimer <= 0) {
        this.bossSurvivalActive = false;
        this.clearNonBossEnemies();
        this.spawnBoss();
      }
      return;
    }

    this.spawnTimer -= delta;
    const maxEnemies = this.getLevelEnemyCap();
    if (this.spawnTimer <= 0 && this.enemies.length < maxEnemies) {
      const available = maxEnemies - this.enemies.length;
      const count = Math.min(this.getLevelSpawnBatchSize(), available);
      for (let i = 0; i < count; i += 1) {
        this.spawnEnemy(this.pickEnemyKind());
      }
      this.spawnTimer = GAMEPLAY_CONFIG.spawnInterval;
    }
  }

  private updateEnemies(delta: number) {
    for (const enemy of this.enemies) {
      enemy.update(delta, this.player.group.position);
      this.resolveObstacleCollision(enemy.group.position, enemy.config.radius);
      enemy.afterFrameScale(delta);
    }

    this.separateEnemies();
    for (const enemy of this.enemies) {
      this.resolveObstacleCollision(enemy.group.position, enemy.config.radius);
    }

    for (const enemy of this.enemies) {
      const distance = enemy.group.position.distanceTo(this.player.group.position);
      if (
        distance < enemy.config.radius + 0.72 &&
        enemy.contactCooldown <= 0 &&
        this.playerHitCooldown <= 0 &&
        !this.player.isJumpInvincible()
      ) {
        this.player.takeDamage(enemy.config.attack);
        this.triggerDamageFlash();
        this.playerHitCooldown = GAMEPLAY_CONFIG.contactDamageCooldown;
        enemy.contactCooldown = GAMEPLAY_CONFIG.contactDamageCooldown;
        if (this.damageToastCooldown <= 0) {
          this.toast(`受到碰撞伤害 -${enemy.config.attack}`);
          this.damageToastCooldown = 0.7;
        }
        if (this.player.hp <= 0) {
          this.finish("lost");
        }
      }
    }
  }

  private separateEnemies() {
    for (let i = 0; i < this.enemies.length; i += 1) {
      const a = this.enemies[i];
      for (let j = i + 1; j < this.enemies.length; j += 1) {
        const b = this.enemies[j];
        const offset = a.group.position.clone().sub(b.group.position);
        offset.y = 0;
        let distance = offset.length();
        if (distance < 0.001) {
          const angle = Math.random() * Math.PI * 2;
          offset.set(Math.sin(angle), 0, Math.cos(angle));
          distance = 0.001;
        }
        const minDistance = (a.config.radius + b.config.radius) * 0.92;
        if (distance >= minDistance) {
          continue;
        }
        const push = (minDistance - distance) * 0.5;
        offset.normalize();
        a.group.position.addScaledVector(offset, push);
        b.group.position.addScaledVector(offset, -push);
        this.clampEnemyToArena(a);
        this.clampEnemyToArena(b);
      }
    }
  }

  private clampEnemyToArena(enemy: Enemy) {
    const flat = new THREE.Vector2(enemy.group.position.x, enemy.group.position.z);
    const maxRadius = GAMEPLAY_CONFIG.arenaRadius - enemy.config.radius - 0.8;
    if (flat.length() > maxRadius) {
      flat.setLength(maxRadius);
      enemy.group.position.x = flat.x;
      enemy.group.position.z = flat.y;
    }
  }

  private resolveObstacleCollision(position: THREE.Vector3, radius: number) {
    for (const obstacle of this.mapObstacles) {
      const offset = position.clone().sub(obstacle.position);
      offset.y = 0;
      let distance = offset.length();
      const minDistance = radius + obstacle.radius;
      if (distance >= minDistance) {
        continue;
      }
      if (distance < 0.001) {
        const angle = Math.random() * Math.PI * 2;
        offset.set(Math.sin(angle), 0, Math.cos(angle));
        distance = 0.001;
      }
      position.addScaledVector(offset.normalize(), minDistance - distance);
    }
  }

  private getCurrentLevel() {
    return Math.min(this.unlockIndex + 1, this.gameData.getMaxRoleLevel());
  }

  private getLevelEnemyCap() {
    return GAMEPLAY_CONFIG.maxEnemies + (this.getCurrentLevel() - 1) * GAMEPLAY_CONFIG.levelEnemyIncrease;
  }

  private getLevelSpawnBatchSize() {
    return (
      GAMEPLAY_CONFIG.spawnBatchSize +
      Math.floor((this.getCurrentLevel() - 1) / GAMEPLAY_CONFIG.levelSpawnBatchIncreaseEvery)
    );
  }

  private updateFiring(delta: number, target: Enemy | undefined) {
    this.fireTimer -= delta;
    if (this.fireTimer > 0 || !target) {
      return;
    }

    this.player.faceTarget(target.group.position);
    this.player.playAttackAnimation();
    const config = this.player.levelConfig;
    const origin = this.player.getFireOrigin();
    const targetCenter = target.group.position.clone();
    targetCenter.y = target.config.radius * 1.1;
    const baseDirection = targetCenter.sub(origin);
    baseDirection.normalize();

    const spreadStep = config.bulletsPerShot === 1 ? 0 : 0.14;
    const centerOffset = (config.bulletsPerShot - 1) * spreadStep * 0.5;
    for (let i = 0; i < config.bulletsPerShot; i += 1) {
      const angle = i * spreadStep - centerOffset;
      const direction = baseDirection.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      const bullet = new Bullet(
        origin,
        direction,
        config.bulletSpeed,
        config.bulletDamage,
        this.bulletStyle
      );
      this.bullets.push(bullet);
      this.scene.add(bullet.mesh);
    }

    this.fireTimer = config.fireInterval;
  }

  private updateBullets(delta: number) {
    for (let i = this.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = this.bullets[i];
      bullet.update(delta);
      let consumed = bullet.life <= 0;

      if (!consumed) {
        for (let j = this.enemies.length - 1; j >= 0; j -= 1) {
          const enemy = this.enemies[j];
          const distance = horizontalDistance(bullet.mesh.position, enemy.group.position);
          if (distance < enemy.config.radius + 0.42) {
            enemy.takeHit(bullet.damage);
            consumed = true;
            if (enemy.hp <= 0) {
              this.killEnemy(enemy, j);
            }
            break;
          }
        }
      }

      if (consumed) {
        this.scene.remove(bullet.mesh);
        this.bullets.splice(i, 1);
      }
    }
  }

  private updateBossAttacks(delta: number) {
    if (!this.bossSpawned) {
      return;
    }

    const boss = this.enemies.find((enemy) => enemy.isBoss);
    if (!boss) {
      return;
    }

    this.bossAttackTimer -= delta;
    if (this.bossAttackTimer > 0) {
      return;
    }

    const attack = this.pickBossAttack();
    this.fireBossAttack(boss, attack);
    this.bossAttackWave += 1;
    this.bossAttackTimer = attack.fireInterval;
  }

  private fireBossAttack(boss: Enemy, attack: BossAttackConfig) {
    boss.playAttackAnimation();
    const faceDirection = this.player.group.position.clone().sub(boss.group.position);
    faceDirection.y = 0;
    if (faceDirection.lengthSq() > 0.001) {
      boss.group.rotation.y = Math.atan2(faceDirection.x, faceDirection.z);
    }

    if (attack.type === "circle") {
      this.fireCircleAttack(boss, attack);
    } else if (attack.type === "aimed") {
      this.fireAimedAttack(boss, attack);
    } else if (attack.type === "spiral") {
      this.fireSpiralAttack(boss, attack);
    } else if (attack.type === "rain") {
      this.fireRainAttack(attack);
    } else {
      this.fireFanAttack(boss, attack);
    }
  }

  private fireFanAttack(boss: Enemy, attack: BossAttackConfig) {
    const origin = boss.group.position.clone();
    origin.y = attack.muzzleHeight;

    const playerTarget = this.player.group.position.clone();
    playerTarget.y = 1.1;
    const baseDirection = playerTarget.sub(origin);
    baseDirection.y *= 0.35;
    baseDirection.normalize();

    const count = attack.fireballCount;
    const spreadStep = count <= 1 ? 0 : attack.spreadAngle / (count - 1);
    const startAngle = -attack.spreadAngle * 0.5;
    const waveOffset = (this.bossAttackWave % 2 === 0 ? -0.08 : 0.08);

    for (let i = 0; i < count; i += 1) {
      const angle = startAngle + i * spreadStep + waveOffset;
      const direction = baseDirection
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      this.spawnBossFireball(origin, direction, attack);
    }
  }

  private fireCircleAttack(boss: Enemy, attack: BossAttackConfig) {
    const origin = boss.group.position.clone();
    origin.y = attack.muzzleHeight;
    const count = Math.max(1, attack.fireballCount);
    const offset = (this.bossAttackWave % 2) * (Math.PI / count);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + offset;
      const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      this.spawnBossFireball(origin, direction, attack);
    }
  }

  private fireAimedAttack(boss: Enemy, attack: BossAttackConfig) {
    const waves = Math.max(1, attack.waveCount);
    for (let wave = 0; wave < waves; wave += 1) {
      window.setTimeout(() => {
        if (this.state !== "playing" || this.paused || !this.bossSpawned) {
          return;
        }
        const origin = boss.group.position.clone();
        origin.y = attack.muzzleHeight;
        const target = this.player.group.position.clone();
        target.y = 1.05;
        const baseDirection = target.sub(origin);
        baseDirection.y *= 0.3;
        baseDirection.normalize();
        const count = Math.max(1, attack.fireballCount);
        const spreadStep = count <= 1 ? 0 : attack.spreadAngle / (count - 1);
        const startAngle = -attack.spreadAngle * 0.5;
        for (let i = 0; i < count; i += 1) {
          const direction = baseDirection
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), startAngle + i * spreadStep);
          this.spawnBossFireball(origin, direction, attack);
        }
      }, wave * attack.waveDelay * 1000);
    }
  }

  private fireSpiralAttack(boss: Enemy, attack: BossAttackConfig) {
    const waves = Math.max(1, attack.waveCount);
    for (let wave = 0; wave < waves; wave += 1) {
      window.setTimeout(() => {
        if (this.state !== "playing" || this.paused || !this.bossSpawned) {
          return;
        }
        const origin = boss.group.position.clone();
        origin.y = attack.muzzleHeight;
        const count = Math.max(1, attack.fireballCount);
        const baseAngle = this.bossAttackWave * 0.75 + wave * 0.42;
        for (let i = 0; i < count; i += 1) {
          const angle = baseAngle + (i / count) * attack.spreadAngle;
          const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
          this.spawnBossFireball(origin, direction, attack);
        }
      }, wave * attack.waveDelay * 1000);
    }
  }

  private fireRainAttack(attack: BossAttackConfig) {
    const waves = Math.max(1, attack.waveCount);
    for (let wave = 0; wave < waves; wave += 1) {
      window.setTimeout(() => {
        if (this.state !== "playing" || this.paused || !this.bossSpawned) {
          return;
        }
        const count = Math.max(1, attack.fireballCount);
        for (let i = 0; i < count; i += 1) {
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.random() * attack.targetRadius;
          const origin = this.player.group.position.clone();
          origin.x += Math.sin(angle) * radius;
          origin.z += Math.cos(angle) * radius;
          origin.y = attack.muzzleHeight;
          const direction = new THREE.Vector3(0, -1, 0.02).normalize();
          this.spawnBossFireball(origin, direction, attack);
        }
      }, wave * attack.waveDelay * 1000);
    }
  }

  private spawnBossFireball(origin: THREE.Vector3, direction: THREE.Vector3, attack: BossAttackConfig) {
    const fireball = new BossFireball(
      origin,
      direction,
      attack.fireballSpeed,
      attack.fireballDamage,
      attack.fireballRadius,
      attack.fireballLife
    );
    this.bossFireballs.push(fireball);
    this.scene.add(fireball.mesh);
  }

  private updateBossFireballs(delta: number) {
    for (let i = this.bossFireballs.length - 1; i >= 0; i -= 1) {
      const fireball = this.bossFireballs[i];
      fireball.update(delta);
      const expired = fireball.life <= 0;
      const hitPlayer =
        this.playerHitCooldown <= 0 &&
        !this.player.isJumpInvincible() &&
        fireball.mesh.position.y <= 2.6 &&
        horizontalDistance(fireball.mesh.position, this.player.group.position) <
          fireball.radius + 0.42;

      if (hitPlayer) {
        this.player.takeDamage(fireball.damage);
        this.triggerDamageFlash();
        this.playerHitCooldown = GAMEPLAY_CONFIG.contactDamageCooldown * 0.75;
        if (this.damageToastCooldown <= 0) {
          this.toast(`被火球击中 -${fireball.damage}`);
          this.damageToastCooldown = 0.7;
        }
      }

      if (expired || hitPlayer) {
        this.scene.remove(fireball.mesh);
        this.bossFireballs.splice(i, 1);
      }

      if (this.player.hp <= 0) {
        this.finish("lost");
      }
    }
  }

  private startBossDeathSequence(position: THREE.Vector3) {
    this.state = "ending";
    this.hud.bossPanel.hidden = true;
    this.hud.bossHpBar.style.width = "0%";

    for (const fireball of this.bossFireballs) {
      this.scene.remove(fireball.mesh);
    }
    this.bossFireballs = [];

    const effect = new BossDeathEffect(position, BOSS_DEATH_EFFECT_CONFIG);
    this.bossDeathEffects.push(effect);
    this.scene.add(effect.group);
  }

  private updateBossDeathEffects(delta: number) {
    for (let i = this.bossDeathEffects.length - 1; i >= 0; i -= 1) {
      const done = this.bossDeathEffects[i].update(delta);
      if (done) {
        this.scene.remove(this.bossDeathEffects[i].group);
        this.bossDeathEffects.splice(i, 1);
      }
    }

    if (this.bossDeathEffects.length === 0) {
      this.finish("won");
    }
  }

  private updateOrbs(delta: number) {
    for (let i = this.orbs.length - 1; i >= 0; i -= 1) {
      const orb = this.orbs[i];
      const collected = orb.update(
        delta,
        this.player.group.position,
        GAMEPLAY_CONFIG.expOrbSpeed
      );
      if (collected) {
        this.exp += orb.value;
        this.scene.remove(orb.mesh);
        this.orbs.splice(i, 1);
        this.tryLevelUp();
      }
    }
  }

  private killEnemy(enemy: Enemy, index: number) {
    const deathPosition = enemy.group.position.clone();
    enemy.dispose();
    this.scene.remove(enemy.group);
    this.enemies.splice(index, 1);

    if (enemy.isBoss) {
      this.startBossDeathSequence(deathPosition);
      return;
    }

    const orb = new ExperienceOrb(deathPosition, enemy.config.exp);
    this.orbs.push(orb);
    this.scene.add(orb.mesh);
  }

  private async tryLevelUp() {
    const threshold = this.getExpThreshold();
    const currentLevel = this.unlockIndex + 1;
    const maxLevel = this.gameData.getMaxRoleLevel();
    if (currentLevel >= maxLevel || this.exp < threshold) {
      return;
    }

    this.exp -= threshold;
    this.unlockIndex += 1;
    const nextLevel = this.unlockIndex + 1;
    const roleLevel = this.gameData.getRoleLevel(nextLevel);
    this.player.setLevelConfig(this.gameData.toPlayerLevelConfig(roleLevel));
    void this.applyPlayerModelForLevel(roleLevel);

    const equip = this.gameData.getEquip(roleLevel.unlock_equip_id);
    if (equip) {
      const skill = this.gameData.getSkill(equip.skill_id);
      this.applyEquip(equip, skill);
      const unlock = this.createAppearanceUnlock(equip, roleLevel);
      this.toast(`升级！${equip.name}`);
      if (unlock) {
        await this.appearanceSystem.unlock(unlock, this.unlockIndex);
      }
      this.showUnlockOverlay(equip, skill);
    } else {
      this.toast(`升级到 Lv.${nextLevel}`);
    }

    if (nextLevel >= maxLevel && !this.bossSurvivalActive && !this.bossSpawned) {
      this.startBossSurvival();
    }
  }

  private applyEquip(equip: s_equip_item, skill?: s_skill_item) {
    this.player.applyStatBonus({
      maxHp: equip.hp,
      attack: equip.atk,
      defense: equip.defense,
      attackSpeed: equip.atk_speed,
      moveSpeed: equip.move_speed,
      attackRange: equip.attack_range
    });
    if (equip.bullet_style === "weapon") {
      this.bulletStyle = "weapon";
    }
    if (skill?.skill_type === 10) {
      this.player.unlockJump(skill.param1, skill.param2, skill.param3, skill.param4);
      this.hud.skillIcon.src = this.getIconAssetUrl(skill.icon);
      this.hud.skillButton.hidden = false;
      this.hud.skillButton.classList.remove("is-locked");
      this.hud.skillLevel.textContent = `Lv.${this.getSkillLevel(skill.id)}`;
    }
  }

  private createAppearanceUnlock(equip: s_equip_item, roleLevel: s_role_lev_item): AppearanceUnlockConfig | undefined {
    if (roleLevel.model_url) {
      return undefined;
    }
    const visualByPosId: Partial<Record<number, Pick<AppearanceUnlockConfig, "slot" | "socket">>> = {
      1: { slot: "weapon", socket: "rightHand" },
      2: { slot: "shoes", socket: "feet" },
      3: { slot: "clothes", socket: "body" },
      4: { slot: "wings", socket: "back" },
      5: { slot: "form", socket: "body" }
    };
    const visual = visualByPosId[equip.posid];
    if (!visual) {
      return undefined;
    }

    return {
      unlockIndex: this.unlockIndex,
      displayLevel: roleLevel.lev,
      slot: visual.slot,
      socket: visual.socket,
      label: equip.name,
      assetUrl: this.getIconAssetUrl(equip.icon),
      variantTier: this.getEquipVariantTier(equip.id),
      statBonus: {
        maxHp: equip.hp,
        attack: equip.atk,
        defense: equip.defense,
        attackSpeed: equip.atk_speed,
        moveSpeed: equip.move_speed,
        attackRange: equip.attack_range,
        bulletStyle: equip.bullet_style === "weapon" ? "weapon" : undefined
      }
    };
  }

  private startBossSurvival() {
    this.bossSurvivalActive = true;
    this.bossSurvivalTimer = GAMEPLAY_CONFIG.bossSurvivalSeconds;
    this.spawnTimer = 0;
    this.toast("满级挑战开启，坚持 2 分钟后 Boss 出现");
  }

  private clearNonBossEnemies() {
    for (const enemy of this.enemies) {
      if (!enemy.isBoss) {
        enemy.dispose();
        this.scene.remove(enemy.group);
      }
    }
    this.enemies = this.enemies.filter((enemy) => enemy.isBoss);
  }

  private spawnBoss() {
    if (this.bossSpawned) {
      return;
    }
    this.bossSpawned = true;
    this.spawnEnemy("boss");
    this.hud.bossPanel.hidden = false;
    this.toast("Boss 出现，会喷射火球，注意躲避");
  }

  private createBossAttackPool() {
    const boss = this.gameData.getBoss();
    return this.gameData
      .getBossAttackPool(boss)
      .map((attack) => this.gameData.toBossAttackConfig(attack));
  }

  private getShortestBossAttackInterval() {
    return Math.min(...this.bossAttackPool.map((attack) => attack.fireInterval), 1.2);
  }

  private pickBossAttack() {
    const pool = this.bossAttackPool.length ? this.bossAttackPool : this.createBossAttackPool();
    const totalWeight = pool.reduce((sum, attack) => sum + attack.weight, 0);
    let roll = Math.random() * totalWeight;
    for (const attack of pool) {
      roll -= attack.weight;
      if (roll <= 0) {
        return attack;
      }
    }
    return pool[0];
  }

  private spawnEnemy(kind: EnemyKind) {
    const bossRow = kind === "boss" ? this.gameData.getBoss() : undefined;
    const radius = kind === "boss" ? 18 : GAMEPLAY_CONFIG.spawnRadius;
    const config =
      kind === "boss"
        ? this.gameData.toBossEnemyConfig(bossRow!)
        : this.gameData.toEnemyConfig(this.gameData.getMonsterByKind(kind));
    const position = this.getSpawnPosition(radius, config.radius);
    const enemy = new Enemy(config, position);
    if (bossRow) {
      void this.applyBossModel(enemy, bossRow);
    }
    this.enemies.push(enemy);
    this.scene.add(enemy.group);
  }

  private getSpawnPosition(radius: number, bodyRadius: number) {
    for (let i = 0; i < 8; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const position = new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      if (!this.isInsideObstacle(position, bodyRadius)) {
        return position;
      }
    }
    const angle = Math.random() * Math.PI * 2;
    return new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
  }

  private async applyPlayerModelForLevel(roleLevel: s_role_lev_item) {
    const requestId = ++this.playerModelRequestId;
    if (!roleLevel.model_url) {
      this.player.clearExternalModel();
      return;
    }
    const model = await this.loadModel(roleLevel.model_url);
    if (!model || requestId !== this.playerModelRequestId) {
      return;
    }
    this.player.setExternalModel(model, roleLevel.model_scale, roleLevel.model_yaw, {
      idle: roleLevel.anim_idle,
      run: roleLevel.anim_run,
      attack: roleLevel.anim_attack,
      hit: roleLevel.anim_hit,
      death: roleLevel.anim_death
    });
  }

  private async applyBossModel(enemy: Enemy, bossRow: s_boss_item) {
    if (!bossRow.model_url) {
      return;
    }
    const model = await this.loadModel(bossRow.model_url);
    if (!model || !this.enemies.includes(enemy)) {
      return;
    }
    enemy.setExternalModel(model, bossRow.model_scale, bossRow.model_yaw, {
      idle: bossRow.anim_idle,
      run: bossRow.anim_run,
      attack: bossRow.anim_attack,
      hit: bossRow.anim_hit,
      death: bossRow.anim_death
    });
  }

  private async loadModel(url: string) {
    const cached = this.modelCache.get(url);
    if (cached) {
      return cached;
    }
    const pending = this.pendingModelLoads.get(url);
    if (pending) {
      return pending;
    }

    const promise = this.gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        this.configureModel(gltf.scene);
        gltf.scene.userData.animations = gltf.animations;
        this.modelCache.set(url, gltf.scene);
        return gltf.scene;
      })
      .finally(() => {
        this.pendingModelLoads.delete(url);
      });

    this.pendingModelLoads.set(url, promise);
    return promise;
  }

  private isInsideObstacle(position: THREE.Vector3, radius: number) {
    return this.mapObstacles.some(
      (obstacle) => horizontalDistance(position, obstacle.position) < obstacle.radius + radius
    );
  }

  private pickEnemyKind(): EnemyKind {
    const currentLevel = this.bossSurvivalActive ? this.gameData.getMaxRoleLevel() : this.getCurrentLevel();
    const rows = this.gameData.monster.items.filter((row) => row.min_level <= currentLevel);
    const totalWeight = rows.reduce((sum, row) => sum + row.spawn_weight, 0);
    let roll = Math.random() * totalWeight;
    for (const row of rows) {
      roll -= row.spawn_weight;
      if (roll <= 0) {
        return row.kind;
      }
    }
    return rows[0]?.kind ?? "small";
  }

  private findNearestEnemyInAttackRange() {
    let nearest: Enemy | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (const enemy of this.enemies) {
      const distance = horizontalDistance(enemy.group.position, this.player.group.position);
      if (
        distance <= GAMEPLAY_CONFIG.attackRange + this.player.attackRangeBonus + enemy.config.radius &&
        distance < nearestDistance
      ) {
        nearest = enemy;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  private getMoveVector() {
    const move = new THREE.Vector2();
    if (this.input.keys.has("w") || this.input.keys.has("arrowup")) move.y -= 1;
    if (this.input.keys.has("s") || this.input.keys.has("arrowdown")) move.y += 1;
    if (this.input.keys.has("a") || this.input.keys.has("arrowleft")) move.x -= 1;
    if (this.input.keys.has("d") || this.input.keys.has("arrowright")) move.x += 1;

    if (this.input.pointerActive) {
      const drag = this.input.pointerCurrent.clone().sub(this.input.pointerStart);
      if (drag.length() > 12) {
        drag.clampLength(0, 86).divideScalar(86);
        move.x += drag.x;
        move.y += drag.y;
      }
    }

    if (move.lengthSq() > 1) {
      move.normalize();
    }
    return move;
  }

  private getExpThreshold() {
    const currentLevel = this.unlockIndex + 1;
    if (currentLevel >= this.gameData.getMaxRoleLevel()) {
      return Number.POSITIVE_INFINITY;
    }
    return this.gameData.getRoleLevel(currentLevel).exp_to_next;
  }

  private getLevelConfig(level: number) {
    return this.gameData.toPlayerLevelConfig(this.gameData.getRoleLevel(level));
  }

  private togglePause() {
    if (this.state !== "playing" || this.unlockOverlayOpen) {
      return;
    }
    this.paused = !this.paused;
    this.updatePauseButton();
  }

  private updatePauseButton() {
    if (this.pauseButton) {
      this.pauseButton.textContent = this.paused ? "继续" : "暂停";
    }
  }

  private updateHud() {
    const level = Math.min(this.unlockIndex + 1, this.gameData.getMaxRoleLevel());
    const threshold = this.getExpThreshold();
    const boss = this.enemies.find((enemy) => enemy.isBoss);
    this.hud.hp.textContent = `${this.player.hp}/${this.player.maxHp}`;
    this.hud.hpBar.style.width = `${Math.max(0, (this.player.hp / this.player.maxHp) * 100)}%`;
    this.hud.level.textContent = `Lv.${level}`;

    if (this.bossSurvivalActive) {
      const remaining = Math.ceil(this.bossSurvivalTimer);
      const elapsed = GAMEPLAY_CONFIG.bossSurvivalSeconds - this.bossSurvivalTimer;
      this.hud.expLabel.textContent = `坚持 ${remaining}s`;
      this.hud.expBar.style.width = `${Math.min(100, (elapsed / GAMEPLAY_CONFIG.bossSurvivalSeconds) * 100)}%`;
    } else if (Number.isFinite(threshold)) {
      this.hud.expLabel.textContent = `${this.exp} / ${threshold}`;
      this.hud.expBar.style.width = `${Math.min(100, (this.exp / threshold) * 100)}%`;
    } else {
      this.hud.expLabel.textContent = "Boss";
      this.hud.expBar.style.width = "100%";
    }

    if (boss) {
      this.hud.bossPanel.hidden = false;
      this.hud.bossHpText.textContent = `${boss.hp} / ${boss.maxHp}`;
      this.hud.bossHpBar.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else if (!this.bossSpawned) {
      this.hud.bossPanel.hidden = true;
      this.hud.bossHpBar.style.width = "0%";
    }

    this.updateSkillHud();
  }

  private triggerDamageFlash() {
    this.screenDamageFlash = 1;
  }

  private updateDamageFlash() {
    this.hud.damageFlash.style.opacity = String(this.screenDamageFlash);
  }

  private updateSkillHud() {
    const jump = this.player.getJumpCooldownState();
    this.hud.skillButton.hidden = false;
    this.hud.skillButton.classList.toggle("is-locked", !jump.unlocked);
    if (!jump.unlocked) {
      this.hud.skillCooldown.style.height = "0%";
      this.hud.skillCooldownText.textContent = "";
      return;
    }
    const cooldownPercent = jump.duration > 0 ? (jump.remaining / jump.duration) * 100 : 0;
    this.hud.skillCooldown.style.height = `${Math.max(0, Math.min(100, cooldownPercent))}%`;
    this.hud.skillCooldownText.textContent = jump.remaining > 0 ? `${Math.ceil(jump.remaining)}` : "";
    this.hud.skillButton.classList.toggle("is-ready", jump.remaining <= 0);
    this.hud.skillButton.classList.toggle("is-active", jump.active);
  }

  private tryUseJumpSkill(showLockedTip: boolean) {
    if (this.state !== "playing" || this.paused) {
      return;
    }
    const jump = this.player.getJumpCooldownState();
    if (!jump.unlocked) {
      if (showLockedTip) {
        this.toast("解锁翅膀后可使用跳跃");
      }
      return;
    }
    if (jump.remaining > 0) {
      if (showLockedTip) {
        this.toast(`技能冷却中 ${Math.ceil(jump.remaining)}s`);
      }
      return;
    }
    if (this.player.tryJump()) {
      this.toast("跳跃闪避");
    }
  }

  private updateCamera(delta: number) {
    const { width, height } = this.getViewportSize();
    const isPortrait = height >= width;
    const cameraOffset = isPortrait
      ? new THREE.Vector3(
          CAMERA_CONFIG.portraitOffset.x,
          CAMERA_CONFIG.portraitOffset.y,
          CAMERA_CONFIG.portraitOffset.z
        )
      : new THREE.Vector3(
          CAMERA_CONFIG.landscapeOffset.x,
          CAMERA_CONFIG.landscapeOffset.y,
          CAMERA_CONFIG.landscapeOffset.z
        );
    const target = this.player.group.position.clone().add(cameraOffset);
    this.camera.position.lerp(target, delta * CAMERA_CONFIG.followLerp);
    this.camera.lookAt(
      this.player.group.position.x,
      isPortrait ? CAMERA_CONFIG.portraitLookAtY : CAMERA_CONFIG.landscapeLookAtY,
      this.player.group.position.z
    );
  }

  private finish(state: GameState) {
    if (this.state === "won" || this.state === "lost") {
      return;
    }
    this.paused = false;
    this.hideUnlockOverlay();
    this.updatePauseButton();
    this.state = state;
    this.showOverlay(state);
  }

  private showOverlay(state: GameState) {
    this.hideOverlay();
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.dataset.result = "true";
    const panel = document.createElement("div");
    panel.className = "result-panel";
    const title = document.createElement("h1");
    title.textContent = state === "won" ? "通关成功" : "挑战失败";
    const copy = document.createElement("p");
    copy.textContent =
      state === "won"
        ? "Boss 已击杀，爆炸死亡效果和通关流程已跑通。"
        : "主角生命耗尽，可以立即重玩验证升级节奏。";
    const button = document.createElement("button");
    button.textContent = "重玩";
    button.addEventListener("click", () => this.resetGame());
    panel.append(title, copy, button);
    overlay.append(panel);
    this.root.append(overlay);
  }

  private hideOverlay() {
    this.root.querySelector("[data-result='true']")?.remove();
  }

  private showUnlockOverlay(equip: s_equip_item, skill?: s_skill_item) {
    this.hideUnlockOverlay();
    this.paused = true;
    this.unlockOverlayOpen = true;
    this.updatePauseButton();

    const overlay = document.createElement("div");
    overlay.className = "unlock-overlay";
    overlay.dataset.unlock = "true";
    const statLines = this.getEquipStatLines(equip);
    overlay.innerHTML = `
      <section class="unlock-panel">
        <p class="unlock-kicker">Lv.${this.unlockIndex + 1} ${equip.posid === 5 ? "形态进化" : "新能力"}</p>
        <h2>${equip.name}</h2>
        <p class="unlock-desc">${equip.desc}</p>
        <div class="unlock-stats">
          ${statLines.map((line) => `<span>${line}</span>`).join("")}
        </div>
        ${
          skill
            ? `<div class="unlock-skill"><strong>${skill.name}</strong><span>${skill.desc}</span></div>`
            : ""
        }
        <button type="button">点击任意位置继续</button>
      </section>
    `;
    overlay.addEventListener(
      "click",
      () => {
        this.hideUnlockOverlay();
        this.paused = false;
        this.updatePauseButton();
      },
      { once: true }
    );
    this.root.append(overlay);
  }

  private hideUnlockOverlay() {
    this.root.querySelector("[data-unlock='true']")?.remove();
    this.unlockOverlayOpen = false;
  }

  private getEquipStatLines(equip: s_equip_item) {
    const lines: string[] = [];
    if (equip.atk) lines.push(`攻击 +${equip.atk}`);
    if (equip.hp) lines.push(`生命 +${equip.hp}`);
    if (equip.defense) lines.push(`防御 +${equip.defense}`);
    if (equip.atk_speed) lines.push(`攻速 +${Math.round(equip.atk_speed * 100)}`);
    if (equip.move_speed) lines.push(`移速 +${equip.move_speed.toFixed(1)}`);
    if (equip.attack_range) lines.push(`射程 +${equip.attack_range}`);
    return lines.length ? lines : ["外观解锁"];
  }

  private getIconAssetUrl(icon: string) {
    if (!icon) {
      return "/game-assets/placeholders/upgrade-wings.svg";
    }
    if (icon.startsWith("/")) {
      return icon;
    }
    return `/game-assets/ai-generated/equipment/${icon}`;
  }

  private getEquipVariantTier(equipId: number) {
    const tier = equipId % 10;
    return Math.max(1, Math.min(3, tier || 1));
  }

  private getSkillLevel(skillId: number) {
    if (skillId >= 5001 && skillId <= 5003) {
      return skillId - 5000;
    }
    return 1;
  }

  private toast(message: string) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    this.hud.feed.append(toast);
    while (this.hud.feed.children.length > 3) {
      this.hud.feed.firstElementChild?.remove();
    }
    window.setTimeout(() => toast.remove(), 1700);
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  private createGrassTexture() {
    const texture = new THREE.TextureLoader().load(
      "/game-assets/ai-generated/environment/grass-lowpoly-tile.png"
    );
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 2;
    return texture;
  }

  private addGrassDetails() {
    if (this.grassDetailGroup) {
      this.scene.remove(this.grassDetailGroup);
    }
    const bladeMaterial = new THREE.MeshStandardMaterial({
      color: 0x76a942,
      roughness: 0.9
    });
    const flowerMaterial = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.8
    });
    const grassGroup = new THREE.Group();
    const grassCount = this.isMobilePerformanceMode() ? 48 : 90;
    for (let i = 0; i < grassCount; i += 1) {
      const radius = Math.sqrt(Math.random()) * (GAMEPLAY_CONFIG.arenaRadius - 2);
      const angle = Math.random() * Math.PI * 2;
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.08 + Math.random() * 0.04, 0.35 + Math.random() * 0.18, 5),
        Math.random() > 0.9 ? flowerMaterial : bladeMaterial
      );
      blade.position.set(Math.sin(angle) * radius, 0.16, Math.cos(angle) * radius);
      blade.rotation.z = (Math.random() - 0.5) * 0.35;
      blade.rotation.y = Math.random() * Math.PI;
      blade.castShadow = false;
      grassGroup.add(blade);
    }
    this.grassDetailGroup = grassGroup;
    this.scene.add(grassGroup);
  }

  private addGround() {
    if (this.groundVisual) {
      this.scene.remove(this.groundVisual);
    }
    const groundModel = this.environmentModels.ground;
    if (!groundModel) {
      const texture = this.createGrassTexture();
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(5, 5);

      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(GAMEPLAY_CONFIG.arenaRadius, 96),
        new THREE.MeshStandardMaterial({ map: texture, color: 0x86bd55, roughness: 0.94 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = !this.isMobilePerformanceMode();
      this.groundVisual = ground;
      this.scene.add(ground);
      this.refreshGroundBounds(ground);
      return;
    }

    this.configureModel(groundModel);
    const ground = this.createGroundTileGroup(groundModel);
    this.groundVisual = ground;
    this.scene.add(ground);
    this.refreshGroundBounds(ground);
  }

  private refreshGroundBounds(ground: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(ground);
    this.groundBounds = {
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z
    };
  }

  private isPlayerOutsideGroundBounds() {
    const bounds = this.groundBounds;
    if (!bounds) {
      const radius = Math.hypot(this.player.group.position.x, this.player.group.position.z);
      return radius > GAMEPLAY_CONFIG.arenaRadius;
    }
    const margin = 0.36;
    const { x, z } = this.player.group.position;
    return x < bounds.minX - margin || x > bounds.maxX + margin || z < bounds.minZ - margin || z > bounds.maxZ + margin;
  }

  private createGroundTileGroup(source: THREE.Object3D) {
    const group = new THREE.Group();
    group.name = "Ground tiles";

    const groundConfig = ENVIRONMENT_CONFIG.ground;
    const tileWidth = this.isMobilePerformanceMode()
      ? groundConfig.mobileTileWidth
      : groundConfig.desktopTileWidth;
    const spacingX = tileWidth * groundConfig.spacingXRatio;
    const spacingZ = tileWidth * groundConfig.spacingZRatio;
    const tileRadius = tileWidth * 0.5;
    const rows = Math.ceil((GAMEPLAY_CONFIG.arenaRadius * 2) / spacingZ) + 2;
    const cols = Math.ceil((GAMEPLAY_CONFIG.arenaRadius * 2) / spacingX) + 2;

    for (let row = -rows; row <= rows; row += 1) {
      for (let col = -cols; col <= cols; col += 1) {
        const offsetX = row % 2 === 0 ? 0 : spacingX * 0.5;
        const x = col * spacingX + offsetX;
        const z = row * spacingZ;
        const distance = Math.sqrt(x * x + z * z);
        if (distance > GAMEPLAY_CONFIG.arenaRadius + tileRadius * groundConfig.edgePaddingRatio) {
          continue;
        }
        const tile = this.createModelInstance(source, {
          position: new THREE.Vector3(x, -0.05, z),
          targetWidth: tileWidth,
          rotationY: (Math.PI / 2) * ((row + col + 4) % 4),
          verticalScaleMultiplier: groundConfig.verticalScaleMultiplier,
          alignY: "top"
        });
        group.add(tile);
      }
    }

    return group;
  }

  private addMapProps() {
    this.mapObstacles = [];
    if (this.environmentGroup) {
      this.scene.remove(this.environmentGroup);
    }

    if (this.hasEnvironmentModels()) {
      this.addEnvironmentProps();
      return;
    }

    const props = new THREE.Group();
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x7c3f1d, roughness: 0.72 });
    const leafMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 }),
      new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.82 })
    ];
    const rockMaterials = [
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 })
    ];

    const propCount = this.isMobilePerformanceMode() ? 24 : 38;
    for (let i = 0; i < propCount; i += 1) {
      const position = this.randomMapPropPosition(i < 12 ? 14 : 7);
      if (i % 3 === 0) {
        const tree = this.createTree(trunkMaterial, leafMaterials[i % leafMaterials.length]);
        tree.position.copy(position);
        tree.rotation.y = Math.random() * Math.PI * 2;
        const scale = 1.55 + Math.random() * 0.75;
        tree.scale.setScalar(scale);
        this.mapObstacles.push({ position: tree.position, radius: 1.35 * scale });
        props.add(tree);
      } else {
        const rock = this.createRock(rockMaterials[i % rockMaterials.length]);
        rock.position.copy(position);
        rock.rotation.y = Math.random() * Math.PI * 2;
        const scale = 1.35 + Math.random() * 0.9;
        rock.scale.setScalar(scale);
        this.mapObstacles.push({ position: rock.position, radius: 1.05 * scale });
        props.add(rock);
      }
    }

    this.environmentGroup = props;
    this.scene.add(props);
  }

  private hasEnvironmentModels() {
    return Boolean(
      this.environmentModels.tree &&
        this.environmentModels.ground &&
        this.environmentModels.rock &&
        this.environmentModels.bush &&
        this.environmentModels.lamp
    );
  }

  private async loadEnvironmentModels() {
    try {
      const entries = await Promise.all(
        Object.entries(ENVIRONMENT_MODEL_URLS).map(async ([key, url]) => {
          const gltf = await this.gltfLoader.loadAsync(url);
          return [key, gltf.scene] as const;
        })
      );
      for (const [key, model] of entries) {
        this.environmentModels[key as keyof PreloadedModels] = model;
      }
      this.configureEnvironmentModels();
      this.addGround();
      this.addMapProps();
    } catch (error) {
      console.warn("Environment GLB failed to load, procedural props remain active.", error);
    }
  }

  private configureEnvironmentModels() {
    for (const model of Object.values(this.environmentModels)) {
      if (model) {
        this.configureModel(model);
      }
    }
  }

  private configureModel(model: THREE.Object3D) {
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = !this.isMobilePerformanceMode();
        child.receiveShadow = !this.isMobilePerformanceMode();
        child.frustumCulled = true;
      }
    });
  }

  private addEnvironmentProps() {
    const group = new THREE.Group();
    group.name = "Environment GLB props";
    const isMobile = this.isMobilePerformanceMode();
    const treeConfig = ENVIRONMENT_CONFIG.props.tree;
    const lampConfig = ENVIRONMENT_CONFIG.props.lamp;
    const rockConfig = ENVIRONMENT_CONFIG.props.rock;
    const bushConfig = ENVIRONMENT_CONFIG.props.bush;
    const treeCount = isMobile ? treeConfig.mobileCount : treeConfig.desktopCount;
    const lampCount = isMobile ? lampConfig.mobileCount : lampConfig.desktopCount;
    const rockCount = isMobile ? rockConfig.mobileCount : rockConfig.desktopCount;
    const bushCount = isMobile ? bushConfig.mobileCount : bushConfig.desktopCount;

    for (let i = 0; i < treeCount; i += 1) {
      const width = treeConfig.minWidth + Math.random() * treeConfig.randomWidth;
      const radius = width * treeConfig.radiusRatio;
      const position = this.findFreePropPosition(treeConfig.minSpawnRadius, radius, treeConfig.placementAttempts);
      const tree = this.createModelInstance(this.environmentModels.tree!, {
        position,
        rotationY: Math.random() * Math.PI * 2,
        targetWidth: width
      });
      group.add(tree);
      this.mapObstacles.push({ position: tree.position, radius });
    }

    for (let i = 0; i < lampCount; i += 1) {
      const width = lampConfig.minWidth + Math.random() * lampConfig.randomWidth;
      const radius = width * lampConfig.radiusRatio;
      const position = this.findFreePropPosition(lampConfig.minSpawnRadius, radius, lampConfig.placementAttempts);
      const lamp = this.createModelInstance(this.environmentModels.lamp!, {
        position,
        rotationY: Math.random() * Math.PI * 2,
        targetWidth: width
      });
      group.add(lamp);
      this.mapObstacles.push({ position: lamp.position, radius });
    }

    for (let i = 0; i < rockCount; i += 1) {
      const width = rockConfig.minWidth + Math.random() * rockConfig.randomWidth;
      const radius = width * rockConfig.radiusRatio;
      const position = this.findFreePropPosition(rockConfig.minSpawnRadius, radius, rockConfig.placementAttempts);
      const rock = this.createModelInstance(this.environmentModels.rock!, {
        position,
        rotationY: Math.random() * Math.PI * 2,
        targetWidth: width
      });
      group.add(rock);
      this.mapObstacles.push({ position: rock.position, radius });
    }

    for (let i = 0; i < bushCount; i += 1) {
      const width = bushConfig.minWidth + Math.random() * bushConfig.randomWidth;
      const position = this.findFreePropPosition(
        bushConfig.minSpawnRadius,
        width * bushConfig.radiusRatio,
        bushConfig.placementAttempts
      );
      const bush = this.createModelInstance(this.environmentModels.bush!, {
        position,
        rotationY: Math.random() * Math.PI * 2,
        targetWidth: width
      });
      group.add(bush);
    }

    this.environmentGroup = group;
    this.scene.add(group);
  }

  private createModelInstance(
    source: THREE.Object3D,
    options: {
      position: THREE.Vector3;
      targetWidth: number;
      rotationY?: number;
      verticalScaleMultiplier?: number;
      alignY?: "bottom" | "top";
    }
  ) {
    const instance = source.clone(true);
    instance.position.copy(options.position);
    instance.rotation.y = options.rotationY ?? 0;

    const box = new THREE.Box3().setFromObject(instance);
    const size = new THREE.Vector3();
    box.getSize(size);
    const horizontalSize = Math.max(size.x, size.z, 0.001);
    const baseScale = options.targetWidth / horizontalSize;
    instance.scale.set(
      baseScale,
      baseScale * (options.verticalScaleMultiplier ?? 1),
      baseScale
    );

    const alignedBox = new THREE.Box3().setFromObject(instance);
    if (options.alignY === "top") {
      instance.position.y -= alignedBox.max.y;
    } else {
      instance.position.y -= alignedBox.min.y;
    }
    return instance;
  }

  private findFreePropPosition(minRadius: number, obstacleRadius: number, attempts: number) {
    for (let i = 0; i < attempts; i += 1) {
      const position = this.randomMapPropPosition(minRadius);
      const blocked = this.mapObstacles.some(
        (obstacle) => horizontalDistance(position, obstacle.position) < obstacle.radius + obstacleRadius + 1.1
      );
      if (!blocked) {
        return position;
      }
    }
    return this.randomMapPropPosition(minRadius);
  }

  private randomMapPropPosition(minRadius: number) {
    const radius = minRadius + Math.random() * (GAMEPLAY_CONFIG.arenaRadius - minRadius - 4);
    const angle = Math.random() * Math.PI * 2;
    return new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
  }

  private createTree(trunkMaterial: THREE.MeshStandardMaterial, leafMaterial: THREE.MeshStandardMaterial) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 1.75, 6), trunkMaterial);
    trunk.position.y = 0.88;
    trunk.castShadow = true;
    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.75, 7), leafMaterial);
    crown1.position.y = 2.0;
    crown1.castShadow = true;
    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.35, 7), leafMaterial);
    crown2.position.y = 2.85;
    crown2.castShadow = true;
    tree.add(trunk, crown1, crown2);
    return tree;
  }

  private createRock(material: THREE.MeshStandardMaterial) {
    const rock = new THREE.Group();
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), material);
    base.position.y = 0.52;
    base.scale.set(1.3, 0.72, 1.02);
    base.castShadow = true;
    const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52, 0), material);
    chip.position.set(0.72, 0.34, 0.28);
    chip.scale.set(1, 0.62, 0.82);
    chip.castShadow = true;
    rock.add(base, chip);
    return rock;
  }

  private resize() {
    const { width, height } = this.getViewportSize();
    document.documentElement.style.setProperty("--app-height", `${height}px`);
    this.camera.aspect = width / height;
    this.camera.fov = height >= width ? 62 : 54;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private isMobilePerformanceMode() {
    const { width, height } = this.getViewportSize();
    return window.matchMedia("(pointer: coarse)").matches || Math.min(width, height) < 700;
  }

  private getViewportSize() {
    const viewport = window.visualViewport;
    return {
      width: Math.max(1, Math.round(viewport?.width ?? window.innerWidth)),
      height: Math.max(1, Math.round(viewport?.height ?? window.innerHeight))
    };
  }
}

function horizontalDistance(a: THREE.Vector3, b: THREE.Vector3) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}
