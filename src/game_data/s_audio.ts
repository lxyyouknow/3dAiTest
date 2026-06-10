import { HGDataBase, HGTable } from "./HGDataBase";

export class s_audio_item extends HGDataBase {
  public get id(): number { return this.num(0); }
  public get key(): string { return this.str(1); }
  public get category(): "bgm" | "sfx" { return this.str(2) as "bgm" | "sfx"; }
  public get url(): string { return this.str(3); }
  public get volume(): number { return this.num(4) || 1; }
  public get loop(): boolean { return this.num(5) === 1; }
  public get fade_ms(): number { return this.num(6); }
  public get fallback(): string { return this.str(7); }
}

export class s_audio extends HGTable<s_audio_item> {
  readonly byKey = new Map<string, s_audio_item>();

  constructor(rows: unknown[][]) {
    super(rows, (row) => new s_audio_item(row), (item) => item.id);
    for (const item of this.items) {
      this.byKey.set(item.key, item);
    }
  }

  getByKey(key: string) {
    return this.byKey.get(key);
  }
}
