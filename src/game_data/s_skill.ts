import { HGDataBase, HGTable } from "./HGDataBase";

export class s_skill_item extends HGDataBase {
  public get id(): number { return this.num(0); }
  public get name(): string { return this.str(1); }
  public get skill_type(): number { return this.num(2); }
  public get param1(): number { return this.num(3); }
  public get param2(): number { return this.num(4); }
  public get param3(): number { return this.num(5); }
  public get param4(): number { return this.num(6); }
  public get desc(): string { return this.str(7); }
  public get icon(): string { return this.str(8); }
  public get sound_cast(): string { return this.str(9); }
  public get sound_impact(): string { return this.str(10); }
}

export class s_skill extends HGTable<s_skill_item> {
  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_skill_item(row), (item) => item.id);
  }
}
