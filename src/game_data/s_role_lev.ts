import { HGDataBase, HGTable } from "./HGDataBase";

export class s_role_lev_item extends HGDataBase {
  public get lev(): number { return this.num(0); }
  public get unlock_equip_id(): number { return this.num(1); }
  public get hp(): number { return this.num(2); }
  public get atk(): number { return this.num(3); }
  public get bullets_per_shot(): number { return this.num(4); }
  public get fire_interval(): number { return this.num(5); }
  public get bullet_speed(): number { return this.num(6); }
  public get move_speed(): number { return this.num(7); }
  public get exp_to_next(): number { return this.num(8); }
  public get desc(): string { return this.str(9); }
  public get model_url(): string { return this.str(10); }
  public get model_scale(): number { return this.num(11) || 1; }
  public get model_yaw(): number { return this.num(12) || 0; }
  public get anim_idle(): string { return this.str(13); }
  public get anim_run(): string { return this.str(14); }
  public get anim_attack(): string { return this.str(15); }
  public get anim_hit(): string { return this.str(16); }
  public get anim_death(): string { return this.str(17); }
  public get sound_attack(): string { return this.str(18); }
  public get sound_hit(): string { return this.str(19); }
  public get sound_death(): string { return this.str(20); }
}

export class s_role_lev extends HGTable<s_role_lev_item> {
  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_role_lev_item(row), (item) => item.lev);
  }
}
