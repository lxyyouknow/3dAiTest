import { HGDataBase, HGTable } from "./HGDataBase";
import type { EnemyKind } from "../config/gameConfig";

export class s_monster_item extends HGDataBase {
  public get id(): number { return this.num(0); }
  public get name(): string { return this.str(1); }
  public get kind(): EnemyKind { return this.str(2) as EnemyKind; }
  public get hp(): number { return this.num(3); }
  public get atk(): number { return this.num(4); }
  public get exp(): number { return this.num(5); }
  public get speed(): number { return this.num(6); }
  public get radius(): number { return this.num(7); }
  public get spawn_weight(): number { return this.num(8); }
  public get min_level(): number { return this.num(9); }
  public get skill_id(): number { return this.num(10); }
  public get desc(): string { return this.str(11); }
  public get sound_attack(): string { return this.str(12); }
  public get sound_hit(): string { return this.str(13); }
  public get sound_death(): string { return this.str(14); }
}

export class s_monster extends HGTable<s_monster_item> {
  readonly byKind = new Map<EnemyKind, s_monster_item>();

  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_monster_item(row), (item) => item.id);
    for (const item of this.items) {
      this.byKind.set(item.kind, item);
    }
  }

  getByKind(kind: EnemyKind) {
    return this.byKind.get(kind);
  }
}
