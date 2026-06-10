export type AppearanceSlot = "weapon" | "shoes" | "clothes" | "wings" | "form";
export type BulletStyle = "basic" | "weapon";
export type ModelAnimationConfig = {
  idle?: string;
  run?: string;
  attack?: string;
  hit?: string;
  death?: string;
};

export type PlayerLevelConfig = {
  level: number;
  maxHp: number;
  bulletDamage: number;
  bulletsPerShot: number;
  fireInterval: number;
  bulletSpeed: number;
  moveSpeed: number;
  expToNext: number;
  soundAttack?: string;
  soundHit?: string;
  soundDeath?: string;
};

export type AppearanceUnlockConfig = {
  unlockIndex: number;
  displayLevel: number;
  slot: AppearanceSlot;
  socket: "rightHand" | "feet" | "body" | "back";
  label: string;
  assetUrl?: string;
  variantTier?: number;
  statBonus?: {
    maxHp?: number;
    attack?: number;
    defense?: number;
    attackSpeed?: number;
    moveSpeed?: number;
    attackRange?: number;
    bulletStyle?: BulletStyle;
  };
};

export type EnemyKind =
  | "small"
  | "fast"
  | "strong"
  | "tank"
  | "elite"
  | "charger"
  | "crusher"
  | "phantom"
  | "boss";

export type EnemyConfig = {
  kind: EnemyKind;
  hp: number;
  exp: number;
  speed: number;
  radius: number;
  color: number;
  spawnWeight: number;
  attack: number;
  skillId: number;
  soundAttack?: string;
  soundHit?: string;
  soundDeath?: string;
};

export type BossAttackType = "fan" | "circle" | "aimed" | "spiral" | "rain";

export type BossAttackConfig = {
  id: number;
  name: string;
  type: BossAttackType;
  fireInterval: number;
  fireballCount: number;
  spreadAngle: number;
  fireballSpeed: number;
  fireballDamage: number;
  fireballRadius: number;
  fireballLife: number;
  muzzleHeight: number;
  waveCount: number;
  waveDelay: number;
  targetRadius: number;
  weight: number;
};

export const PLAYER_LEVELS: PlayerLevelConfig[] = [
  {
    level: 1,
    maxHp: 10,
    bulletDamage: 1,
    bulletsPerShot: 1,
    fireInterval: 0.62,
    bulletSpeed: 17,
    moveSpeed: 7.2,
    expToNext: 12
  },
  {
    level: 2,
    maxHp: 10,
    bulletDamage: 1,
    bulletsPerShot: 2,
    fireInterval: 0.48,
    bulletSpeed: 18,
    moveSpeed: 7.6,
    expToNext: 22
  },
  {
    level: 3,
    maxHp: 10,
    bulletDamage: 1,
    bulletsPerShot: 3,
    fireInterval: 0.36,
    bulletSpeed: 20,
    moveSpeed: 8,
    expToNext: 30
  },
  {
    level: 4,
    maxHp: 10,
    bulletDamage: 1,
    bulletsPerShot: 3,
    fireInterval: 0.32,
    bulletSpeed: 21,
    moveSpeed: 8.2,
    expToNext: 36
  },
  {
    level: 5,
    maxHp: 10,
    bulletDamage: 1,
    bulletsPerShot: 4,
    fireInterval: 0.28,
    bulletSpeed: 22,
    moveSpeed: 8.4,
    expToNext: 999
  }
];

export const APPEARANCE_UNLOCKS: AppearanceUnlockConfig[] = [
  {
    unlockIndex: 1,
    displayLevel: 2,
    slot: "weapon",
    socket: "rightHand",
    label: "天降新枪",
    statBonus: {
      attackRange: 10,
      bulletStyle: "weapon"
    }
  },
  {
    unlockIndex: 2,
    displayLevel: 3,
    slot: "clothes",
    socket: "body",
    label: "战衣上身",
    statBonus: {
      maxHp: 5
    }
  },
  {
    unlockIndex: 3,
    displayLevel: 4,
    slot: "wings",
    socket: "back",
    label: "翅膀展开",
    statBonus: {
      moveSpeed: 1.8
    }
  }
];

export const ENEMY_CONFIGS: Partial<Record<EnemyKind, EnemyConfig>> = {
  small: {
    kind: "small",
    hp: 10,
    exp: 8,
    speed: 1.85,
    radius: 0.58,
    color: 0x5eead4,
    spawnWeight: 0.72,
    attack: 1,
    skillId: 0
  },
  strong: {
    kind: "strong",
    hp: 20,
    exp: 14,
    speed: 1.48,
    radius: 0.82,
    color: 0xfb923c,
    spawnWeight: 0.28,
    attack: 1,
    skillId: 4002
  },
  boss: {
    kind: "boss",
    hp: 120,
    exp: 0,
    speed: 0.92,
    radius: 1.65,
    color: 0xdc2626,
    spawnWeight: 0,
    attack: 3,
    skillId: 4001
  }
};

export const GAMEPLAY_CONFIG = {
  arenaRadius: 62,
  spawnRadius: 56,
  initialEnemyCount: 8,
  maxEnemies: 18,
  levelEnemyIncrease: 7,
  spawnInterval: 0.55,
  spawnBatchSize: 2,
  levelSpawnBatchIncreaseEvery: 2,
  attackRange: 18,
  contactDamageCooldown: 1,
  expOrbSpeed: 14,
  bossUnlocksRequired: 9,
  bossSurvivalSeconds: 120,
  survivalMaxEnemies: 145,
  survivalSpawnInterval: 0.14,
  survivalSpawnBatchSize: 16
};

export const ENVIRONMENT_CONFIG = {
  ground: {
    mobileTileWidth: 13.5,
    desktopTileWidth: 15.5,
    spacingXRatio: 0.88,
    spacingZRatio: 0.8,
    edgePaddingRatio: 0.9,
    verticalScaleMultiplier: 0.015
  },
  props: {
    tree: {
      mobileCount: 8,
      desktopCount: 12,
      minWidth: 7.9,
      randomWidth: 2.6,
      radiusRatio: 0.32,
      minSpawnRadius: 18,
      placementAttempts: 40
    },
    lamp: {
      mobileCount: 4,
      desktopCount: 6,
      minWidth: 4.4,
      randomWidth: 1.4,
      radiusRatio: 0.24,
      minSpawnRadius: 16,
      placementAttempts: 40
    },
    rock: {
      mobileCount: 12,
      desktopCount: 18,
      minWidth: 1.8,
      randomWidth: 4.8,
      radiusRatio: 0.32,
      minSpawnRadius: 10,
      placementAttempts: 30
    },
    bush: {
      mobileCount: 18,
      desktopCount: 28,
      minWidth: 1.5,
      randomWidth: 1.7,
      radiusRatio: 0.18,
      minSpawnRadius: 8,
      placementAttempts: 20
    }
  }
};

export const CAMERA_CONFIG = {
  portraitOffset: { x: 0, y: 17.8, z: 21.2 },
  landscapeOffset: { x: 0, y: 15.5, z: 22.2 },
  portraitLookAtY: 0.95,
  landscapeLookAtY: 0.9,
  followLerp: 3.8
};

export const BOSS_ATTACK_CONFIG = {
  fireInterval: 1.45,
  fireballCount: 5,
  spreadAngle: 0.62,
  fireballSpeed: 9.2,
  fireballDamage: 2,
  fireballRadius: 0.48,
  fireballLife: 4.4,
  muzzleHeight: 2.35
};

export const BOSS_DEATH_EFFECT_CONFIG = {
  duration: 1.45,
  particleCount: 26,
  ringCount: 3
};
