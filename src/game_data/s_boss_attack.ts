import { HGDataBase, HGTable } from "./HGDataBase";
import type { BossAttackType } from "../config/gameConfig";

export class s_boss_attack_item extends HGDataBase {
  public get id(): number { return this.num(0); }
  public get name(): string { return this.str(1); }
  public get type(): BossAttackType { return this.str(2) as BossAttackType; }
  public get fire_interval(): number { return this.num(3); }
  public get fireball_count(): number { return this.num(4); }
  public get spread_angle(): number { return this.num(5); }
  public get fireball_speed(): number { return this.num(6); }
  public get fireball_damage(): number { return this.num(7); }
  public get fireball_radius(): number { return this.num(8); }
  public get fireball_life(): number { return this.num(9); }
  public get muzzle_height(): number { return this.num(10); }
  public get wave_count(): number { return this.num(11); }
  public get wave_delay(): number { return this.num(12); }
  public get target_radius(): number { return this.num(13); }
  public get weight(): number { return this.num(14); }
  public get desc(): string { return this.str(15); }
}

export class s_boss_attack extends HGTable<s_boss_attack_item> {
  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_boss_attack_item(row), (item) => item.id);
  }
}
