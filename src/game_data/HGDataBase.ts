export class HGDataBase {
  constructor(protected readonly data: unknown[]) {}

  protected num(index: number) {
    return Number(this.data[index] ?? 0);
  }

  protected str(index: number) {
    return String(this.data[index] ?? "");
  }
}

export class HGTable<T extends HGDataBase> {
  readonly items: T[];
  protected readonly byId = new Map<number, T>();

  constructor(rows: unknown[][], create: (row: unknown[]) => T, getId: (item: T) => number) {
    this.items = rows.map(create);
    for (const item of this.items) {
      this.byId.set(getId(item), item);
    }
  }

  get(id: number) {
    return this.byId.get(id);
  }

  require(id: number, tableName: string) {
    const item = this.get(id);
    if (!item) {
      throw new Error(`${tableName} missing id ${id}`);
    }
    return item;
  }
}
