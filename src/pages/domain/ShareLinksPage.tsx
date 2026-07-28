import { useEffect, useState } from "react";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { supabase } from "../../services/supabaseClient";

interface ShareRow { share_id: string; expires_at: string; revoked_at: string | null; access_count: number; created_at: string; }

export function ShareLinksPage() {
  const [rows, setRows] = useState<ShareRow[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    supabase.from("public_map_shares").select("share_id, expires_at, revoked_at, access_count, created_at")
      .order("created_at", { ascending: false })
      .then(({ data, error: queryError }) => queryError ? setError(queryError.message) : setRows((data ?? []) as ShareRow[]));
  }, []);
  return <div className="page">
    <PageHeader eyebrow="Research outputs" title="Share Links" description="Review expiring public map and report links created for authorized mission outputs."/>
    {error && <p className="alert alert--error">{error}</p>}
    <section className="panel table-wrap"><table><caption className="sr-only">Generated share links</caption><thead><tr><th>Share ID</th><th>Created</th><th>Expires</th><th>Accesses</th><th>Status</th></tr></thead><tbody>
      {rows.map((row) => <tr key={row.share_id}><td>{row.share_id}</td><td>{new Date(row.created_at).toLocaleString()}</td><td>{new Date(row.expires_at).toLocaleString()}</td><td>{row.access_count}</td><td><StatusBadge status={row.revoked_at ? "revoked" : new Date(row.expires_at) < new Date() ? "expired" : "active"}/></td></tr>)}
    </tbody></table></section>
  </div>;
}
