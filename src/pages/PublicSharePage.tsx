import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../services/supabaseClient";

export function PublicSharePage() {
  const { token = "" } = useParams();
  const [data, setData] = useState<unknown>();
  const [error, setError] = useState("");
  useEffect(() => {
    supabase.rpc("resolve_public_map_share", { p_token: token }).then(({ data: result, error: queryError }) => {
      if (queryError) setError("This share link is unknown, expired, or revoked.");
      else setData(result);
    });
  }, [token]);
  return <main className="auth-page"><section className="auth-card">
    <span className="auth-eyebrow">MangroScan shared view</span>
    <h1>Environmental monitoring result</h1>
    {error ? <p className="auth-error">{error}</p> : data ? <pre>{JSON.stringify(data, null, 2)}</pre> : <p>Validating secure link…</p>}
  </section></main>;
}
