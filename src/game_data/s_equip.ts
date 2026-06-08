import { HGDataBase, HGTable } from "./HGDataBase";
import type { BulletStyle } from "../config/gameConfig";

export class s_equip_item extends HGDataBase {
  public get id(): number { return this.num(0); }
  public get name(): string { return this.str(1); }
  public get posid(): number { return this.num(2); }
  public get atk(): number { return this.num(3); }
  public get hp(): number { return this.num(4); }
  public get defense(): number { return this.num(5); }
  public get atk_speed(): number { return this.num(6); }
  public get move_speed(): number { return this.num(7); }
  public get attack_range(): number { return this.num(8); }
  public get skill_id(): number { return this.num(9); }
  public get bullet_style(): BulletStyle { return this.str(10) as BulletStyle; }
  public get desc(): string { return this.str(11); }
  public get icon(): string { return this.str(12); }
}

export class s_equip extends HGTable<s_equip_item> {
  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_equip_item(row), (item) => item.id);
  }
}
