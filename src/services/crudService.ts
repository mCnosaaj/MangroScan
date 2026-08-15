export interface Actor {
  id?: string;
  name: string;
}

interface CrudConfig<TRow, TEntity> {
  table: string;
  columns: string;
  toEntity: (row: TRow) => TEntity;
  toRow: (entity: TEntity) => Record<string, unknown>;
  hasOwner?: boolean;
  orderBy?: string;
}

export function createCrudService<TRow extends { id: string }, TEntity extends { id: string }>(
  _config: CrudConfig<TRow, TEntity>,
) {
  const unavailable = async () => {
    throw new Error("Under Construction: no Laravel CRUD endpoint is available for this resource.");
  };
  return {
    async list(): Promise<TEntity[]> { return []; },
    create: unavailable,
    update: unavailable,
    remove: unavailable,
  };
}
