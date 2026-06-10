import { HGDataBase, HGTable } from "./HGDataBase";

export class s_boss_item extends HGDataBase {
  public get id(): number { return this.num(0); }
  public get name(): string { return this.str(1); }
  public get hp(): number { return this.num(2); }
  public get atk(): number { return this.num(3); }
  public get speed(): number { return this.num(4); }
  public get radius(): number { return this.num(5); }
  public get skill_id(): number { return this.num(6); }
  public get attack_ids(): number[] {
    return this.str(7)
      .split("|")
      .map((id) => Number(id))
      .filter((id) => id > 0);
  }
  public get desc(): string { return this.str(8); }
  public get model_url(): string { return this.str(9); }
  public get model_scale(): number { return this.num(10) || 1; }
  public get model_yaw(): number { return this.num(11) || 0; }
  public get anim_idle(): string { return this.str(12); }
  public get anim_run(): string { return this.str(13); }
  public get anim_attack(): string { return this.str(14); }
  public get anim_hit(): string { return this.str(15); }
  public get anim_death(): string { return this.str(16); }
  public get sound_bgm(): string { return this.str(17); }
  public get sound_intro(): string { return this.str(18); }
  public get sound_attack(): string { return this.str(19); }
  public get sound_hit(): string { return this.str(20); }
  public get sound_death(): string { return this.str(21); }
}

export class s_boss extends HGTable<s_boss_item> {
  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_boss_item(row), (item) => item.id);
  }
}
