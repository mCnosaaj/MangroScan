import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { manageAdminRecord, type AdminEntity } from "../../services/adminManagementService";
import { supabase } from "../../services/supabaseClient";
import { useAuth } from "../../context/AuthContext";
import type { PermissionCode } from "../../lib/authz";
import { Button } from "../common/Button";
import { RowActionsMenu } from "../common/RowActionsMenu";
import { Modal } from "../common/Modal";
import { PageHeader } from "../common/PageHeader";
import { TablePagination } from "../common/TablePagination";

export interface AdminField {
  name: string;
  label: string;
  type?: "text" | "textarea" | "number" | "datetime-local" | "date" | "select" | "checkbox" | "multiselect";
  required?: boolean;
  placeholder?: string;
  options?: { label: string; value: string }[];
  lookup?: { table: string; value: string; label: string };
  defaultValue?: string | boolean | string[];
  wide?: boolean;
}

interface AdminRegistryProps {
  title: string;
  description: string;
  table: string;
  columns: string[];
  selectColumns?: string[];
  idColumn?: string;
  entity?: AdminEntity;
  fields?: AdminField[];
  searchColumns?: string[];
  createLabel?: string;
  protectSystemRecords?: boolean;
}

type Row = Record<string, unknown>;
type FormValue = string | boolean | string[];
const EMPTY_FIELDS: AdminField[] = [];
const EMPTY_SEARCH_COLUMNS: string[] = [];
const MANAGE_PERMISSION: Record<AdminEntity, PermissionCode> = {
  mission: "missions.plan",
  ai_model: "ai_models.manage",
  ai_model_version: "ai_model_versions.manage",
  drone: "hardware.drones.manage",
  sensor: "hardware.sensors.manage",
  calibration: "hardware.calibrations.manage",
  role: "roles.manage",
  permission: "permissions.manage",
};

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  if (/^\d{4}-\d\d-\d\dT/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.valueOf())) return date.toLocaleString();
  }
  return text;
}

function failureMessage(failure: unknown, fallback: string): string {
  if (failure instanceof Error) return failure.message;
  if (failure && typeof failure === "object" && "message" in failure && typeof failure.message === "string") {
    return failure.message;
  }
  return fallback;
}

function initialValues(fields: AdminField[], row?: Row): Record<string, FormValue> {
  return Object.fromEntries(fields.map((field) => {
    const current = row?.[field.name];
    if (field.type === "checkbox") return [field.name, Boolean(current ?? field.defaultValue)];
    if (field.type === "multiselect") {
      return [field.name, Array.isArray(current) ? current.map(String) : (field.defaultValue ?? [])];
    }
    if (field.type === "datetime-local" && current) {
      return [field.name, new Date(String(current)).toISOString().slice(0, 16)];
    }
    if (field.type === "date" && current) return [field.name, String(current).slice(0, 10)];
    return [field.name, String(current ?? field.defaultValue ?? "")];
  }));
}

export function AdminRegistry({
  title,
  description,
  table,
  columns,
  selectColumns = EMPTY_SEARCH_COLUMNS,
  idColumn = columns[0],
  entity,
  fields = EMPTY_FIELDS,
  searchColumns = EMPTY_SEARCH_COLUMNS,
  createLabel = "New record",
  protectSystemRecords = false,
}: AdminRegistryProps) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Row | null | undefined>(undefined);
  const [form, setForm] = useState<Record<string, FormValue>>({});
  const [saving, setSaving] = useState(false);
  const [lookups, setLookups] = useState<Record<string, { label: string; value: string }[]>>({});
  const [handledCreateQuery, setHandledCreateQuery] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const selection = useMemo(
    () => [...new Set([...columns, ...selectColumns])].join(","),
    [columns, selectColumns],
  );
  const canManage = Boolean(entity && profile?.permissions.includes(MANAGE_PERMISSION[entity]));

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    let request = supabase
      .from(table)
      .select(selection, { count: "exact" })
      .order(idColumn, { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    const trimmed = query.trim().replaceAll(",", " ");
    if (trimmed && searchColumns.length) {
      request = request.or(searchColumns.map((column) => `${column}.ilike.%${trimmed}%`).join(","));
    }
    const { data, error: requestError, count: total } = await request;
    if (requestError) setError(requestError.message);
    else {
      setRows((data ?? []) as unknown as Row[]);
      setCount(total ?? 0);
    }
    setLoading(false);
  }, [idColumn, page, pageSize, query, searchColumns, selection, table]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (entity && canManage && searchParams.get("create") === "1" && !handledCreateQuery) {
      setForm(initialValues(fields));
      setEditing(null);
      setHandledCreateQuery(true);
    }
    if (!searchParams.has("create") && handledCreateQuery) setHandledCreateQuery(false);
  }, [canManage, entity, fields, handledCreateQuery, searchParams]);
  useEffect(() => {
    const requested = fields.filter((field) => field.lookup);
    void Promise.all(requested.map(async (field) => {
      const lookup = field.lookup!;
      const { data, error: lookupError } = await supabase
        .from(lookup.table)
        .select(`${lookup.value},${lookup.label}`)
        .order(lookup.label);
      if (lookupError) throw lookupError;
      return [field.name, ((data ?? []) as unknown as Row[]).map((item) => ({
        value: String(item[lookup.value]),
        label: String(item[lookup.label]),
      }))] as const;
    })).then((entries) => setLookups(Object.fromEntries(entries))).catch(() => {
      setError("Some form options could not be loaded.");
    });
  }, [fields]);

  const openCreate = () => {
    setForm(initialValues(fields));
    setEditing(null);
  };
  const openEdit = (row: Row) => {
    setForm(initialValues(fields, row));
    setEditing(row);
  };
  const close = () => {
    setEditing(undefined);
    setSaving(false);
    if (searchParams.has("create")) {
      const next = new URLSearchParams(searchParams);
      next.delete("create");
      setSearchParams(next, { replace: true });
    }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!entity) return;
    setSaving(true);
    setError("");
    try {
      await manageAdminRecord(editing ? "update" : "create", entity, editing ? String(editing[idColumn]) : null, form);
      close();
      await load();
    } catch (failure) {
      setError(failureMessage(failure, "The record could not be saved."));
      setSaving(false);
    }
  };
  const remove = async (row: Row) => {
    if (!entity || !window.confirm(`Delete this ${entity.replaceAll("_", " ")}? This cannot be undone.`)) return;
    setError("");
    try {
      await manageAdminRecord("delete", entity, String(row[idColumn]), {});
      await load();
    } catch (failure) {
      setError(failureMessage(failure, "The record could not be deleted."));
    }
  };

  const canChange = (row: Row) => !(protectSystemRecords && row.is_system === true);

  return (
    <div className="page">
      <PageHeader
        eyebrow={table}
        title={title}
        description={description}
        actions={canManage ? <Button icon={<Plus size={16} />} onClick={openCreate}>{createLabel}</Button> : undefined}
      />
      {error && <div className="error-message">{error}</div>}
      <section className="panel toolbar admin-registry-toolbar" aria-label={`${title} filters`}>
        <div className="toolbar__search">
          <Search aria-hidden="true" size={17} />
          <input
            aria-label={`Search ${title}`}
            placeholder={`Search ${title.toLowerCase()}`}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }}
          />
        </div>
      </section>
      <section className="panel table-panel">
        <div className="table-meta">
          <span>{loading ? "Loading records…" : `${count} total records`}</span>
          <span>{canManage ? "Create, edit, and remove records from this registry" : "Read-only operational registry"}</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map((column) => <th key={column}>{column.replaceAll("_", " ")}</th>)}
                {canManage && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan={columns.length + (canManage ? 1 : 0)}>Loading…</td></tr> : rows.length === 0 ? (
                <tr><td colSpan={columns.length + (canManage ? 1 : 0)}>No records found.</td></tr>
              ) : rows.map((row, index) => (
                <tr key={String(row[idColumn] ?? index)}>
                  {columns.map((column) => <td key={column}>{displayValue(row[column])}</td>)}
                  {canManage && <td>
                    <RowActionsMenu
                      actions={[
                        { label: "Edit record", icon: Pencil, disabled: !canChange(row), onSelect: () => openEdit(row) },
                        { label: "Delete record", icon: Trash2, disabled: !canChange(row), tone: "danger", onSelect: () => remove(row) },
                      ]}
                      label={`Actions for ${String(row[idColumn])}`}
                    />
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={page}
          pageSize={pageSize}
          total={count}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
      </section>
      <Modal
        description={`Provide the authoritative details for this ${entity?.replaceAll("_", " ") ?? "record"}.`}
        onClose={close}
        open={editing !== undefined}
        title={`${editing ? "Edit" : "Create"} ${entity?.replaceAll("_", " ") ?? "record"}`}
      >
        <form className="form-grid" onSubmit={submit}>
          {fields.map((field) => {
            const value = form[field.name] ?? (field.type === "checkbox" ? false : "");
            const options = field.options ?? lookups[field.name] ?? [];
            const className = `field${field.wide ? " field--wide" : ""}`;
            if (field.type === "checkbox") {
              return <label className={`${className} checkbox-field`} key={field.name}>
                <input
                  checked={Boolean(value)}
                  onChange={(event) => setForm({ ...form, [field.name]: event.target.checked })}
                  type="checkbox"
                />
                <span>{field.label}</span>
              </label>;
            }
            if (field.type === "multiselect") {
              return <label className={className} key={field.name}>
                <span>{field.label}{field.required && <b>*</b>}</span>
                <select
                  aria-label={field.label}
                  multiple
                  required={field.required}
                  size={Math.min(8, Math.max(4, options.length))}
                  value={value as string[]}
                  onChange={(event) => setForm({
                    ...form,
                    [field.name]: Array.from(event.target.selectedOptions, (option) => option.value),
                  })}
                >
                  {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>;
            }
            return <label className={className} key={field.name}>
              <span>{field.label}{field.required && <b>*</b>}</span>
              {field.type === "textarea" ? (
                <textarea
                  placeholder={field.placeholder}
                  required={field.required}
                  rows={4}
                  value={String(value)}
                  onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
                />
              ) : field.type === "select" ? (
                <select
                  required={field.required}
                  value={String(value)}
                  onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
                >
                  {!field.required && <option value="">None</option>}
                  {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              ) : (
                <input
                  placeholder={field.placeholder}
                  required={field.required}
                  step={field.type === "number" ? "any" : undefined}
                  type={field.type ?? "text"}
                  value={String(value)}
                  onChange={(event) => setForm({ ...form, [field.name]: event.target.value })}
                />
              )}
            </label>;
          })}
          <div className="modal-actions field--wide">
            <Button onClick={close} type="button" variant="ghost">Cancel</Button>
            <Button disabled={saving} type="submit">{saving ? "Saving…" : "Save record"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
