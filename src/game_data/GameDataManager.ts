import type {
  BossAttackConfig,
  EnemyConfig,
  PlayerLevelConfig
} from "../config/gameConfig";
import { s_boss, type s_boss_item } from "./s_boss";
import { s_boss_attack, type s_boss_attack_item } from "./s_boss_attack";
import { s_equip, type s_equip_item } from "./s_equip";
import { s_monster, type s_monster_item } from "./s_monster";
import { s_role_lev, type s_role_lev_item } from "./s_role_lev";
import { s_skill, type s_skill_item } from "./s_skill";
import { s_audio, type s_audio_item } from "./s_audio";

type TablePayload = Record<string, unknown[][]>;

export const CFG_TABLE_URLS = [
  "/gamedata/s_role_lev.json",
  "/gamedata/s_equip.json",
  "/gamedata/s_skill.json",
  "/gamedata/s_monster.json",
  "/gamedata/s_boss.json",
  "/gamedata/s_boss_attack.json",
  "/gamedata/s_audio.json"
];

export class GameDataManager {
  roleLev!: s_role_lev;
  equip!: s_equip;
  skill!: s_skill;
  monster!: s_monster;
  boss!: s_boss;
  bossAttack!: s_boss_attack;
  audio!: s_audio;

  async load(onProgress: (progress: number) => void) {
    let loaded = 0;
    const loadJson = async (url: string) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Unable to load config ${url}`);
      }
      const json = await response.json() as TablePayload;
      loaded += 1;
      onProgress(loaded / CFG_TABLE_URLS.length);
      return json;
    };

    const [roleLev, equip, skill, monster, boss, bossAttack, audio] = await Promise.all(CFG_TABLE_URLS.map(loadJson));
    this.roleLev = new s_role_lev(roleLev.s_role_lev);
    this.equip = new s_equip(equip.s_equip);
    this.skill = new s_skill(skill.s_skill);
    this.monster = new s_monster(monster.s_monster);
    this.boss = new s_boss(boss.s_boss);
    this.bossAttack = new s_boss_attack(bossAttack.s_boss_attack);
    this.audio = new s_audio(audio.s_audio);
    onProgress(1);
  }

  getRoleLevel(level: number) {
    return this.roleLev.require(level, "s_role_lev");
  }

  getMaxRoleLevel() {
    return Math.max(...this.roleLev.items.map((item) => item.lev));
  }

  getEquip(id: number) {
    return id > 0 ? this.equip.get(id) : undefined;
  }

  getSkill(id: number) {
    return id > 0 ? this.skill.get(id) : undefined;
  }

  getAudio(key: string) {
    return key ? this.audio.getByKey(key) : undefined;
  }

  getBoss(id = 9001) {
    return this.boss.require(id, "s_boss");
  }

  getMonsterByKind(kind: EnemyConfig["kind"]) {
    const item = this.monster.getByKind(kind);
    if (!item) {
      throw new Error(`s_monster missing kind ${kind}`);
    }
    return item;
  }

  toPlayerLevelConfig(row: s_role_lev_item): PlayerLevelConfig {
    return {
      level: row.lev,
      maxHp: row.hp,
      bulletDamage: row.atk,
      bulletsPerShot: row.bullets_per_shot,
      fireInterval: row.fire_interval,
      bulletSpeed: row.bullet_speed,
      moveSpeed: row.move_speed,
      expToNext: row.exp_to_next,
      soundAttack: row.sound_attack,
      soundHit: row.sound_hit,
      soundDeath: row.sound_death
    };
  }

  toEnemyConfig(row: s_monster_item): EnemyConfig {
    const colorByKind: Partial<Record<EnemyConfig["kind"], number>> = {
      small: 0x5eead4,
      fast: 0xa3e635,
      strong: 0xfb923c,
      tank: 0x8b5cf6,
      elite: 0xef4444,
      charger: 0xfacc15,
      crusher: 0x334155,
      phantom: 0x38bdf8
    };
    return {
      kind: row.kind,
      hp: row.hp,
      exp: row.exp,
      speed: row.speed,
      radius: row.radius,
      color: colorByKind[row.kind] ?? 0x5eead4,
      spawnWeight: row.spawn_weight,
      attack: row.atk,
      skillId: row.skill_id,
      soundAttack: row.sound_attack,
      soundHit: row.sound_hit,
      soundDeath: row.sound_death
    };
  }

  toBossEnemyConfig(row: s_boss_item): EnemyConfig {
    return {
      kind: "boss",
      hp: row.hp,
      exp: 0,
      speed: row.speed,
      radius: row.radius,
      color: 0xdc2626,
      spawnWeight: 0,
      attack: row.atk,
      skillId: row.skill_id,
      soundAttack: row.sound_attack,
      soundHit: row.sound_hit,
      soundDeath: row.sound_death
    };
  }

  getBossAttackPool(row: s_boss_item) {
    return row.attack_ids.map((id) => this.bossAttack.require(id, "s_boss_attack"));
  }

  toBossAttackConfig(row: s_boss_attack_item): BossAttackConfig {
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      fireInterval: row.fire_interval,
      fireballCount: row.fireball_count,
      spreadAngle: row.spread_angle,
      fireballSpeed: row.fireball_speed,
      fireballDamage: row.fireball_damage,
      fireballRadius: row.fireball_radius,
      fireballLife: row.fireball_life,
      muzzleHeight: row.muzzle_height,
      waveCount: row.wave_count,
      waveDelay: row.wave_delay,
      targetRadius: row.target_radius,
      weight: row.weight
    };
  }
}

export type { s_equip_item, s_skill_item, s_audio_item };
