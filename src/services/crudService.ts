import { auditService } from "./auditService";
import { supabase } from "./supabaseClient";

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
  config: CrudConfig<TRow, TEntity>,
) {
  const { table, columns, toEntity, toRow, hasOwner, orderBy } = config;

  return {
    async list(): Promise<TEntity[]> {
      const query = supabase.from(table).select(columns);
      const { data, error } = await (orderBy ? query.order(orderBy) : query);
      if (error) throw error;
      return ((data ?? []) as unknown as TRow[]).map(toEntity);
    },

    async create(entity: TEntity, actor: Actor): Promise<void> {
      const row = { ...toRow(entity), ...(hasOwner ? { created_by: actor.id ?? null } : {}) };
      const { error } = await supabase.from(table).insert(row);
      if (error) throw error;
      await auditService.log(table, "create", entity.id, actor.name, `Created ${table} record`);
    },

    async update(entity: TEntity, actor: Actor): Promise<void> {
      const { error } = await supabase.from(table).update(toRow(entity)).eq("id", entity.id);
      if (error) throw error;
      await auditService.log(table, "update", entity.id, actor.name, `Updated ${table} record`);
    },

    async remove(id: string, actor: Actor): Promise<void> {
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
      await auditService.log(table, "delete", id, actor.name, `Deleted ${table} record`);
    },
  };
}
