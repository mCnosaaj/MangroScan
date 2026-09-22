import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { AlertCircle, Trees, ShieldCheck, Activity, MapPin, Calendar, Compass, ArrowLeft } from "lucide-react";
import { shareLinksService, type PublicSharedMission } from "../../services/shareLinksService";
import { BrandLogo } from "../../components/common/BrandLogo";
import { StatusBadge } from "../../components/common/StatusBadge";
import { formatHectares } from "../../utils/geo";

export function PublicSharedMissionPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PublicSharedMission | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    setError(null);
    shareLinksService
      .getPublicShare(token)
      .then((res) => setData(res))
      .catch((err) => {
        const msg = err instanceof Error ? err.message : "The requested mission share link is invalid or expired.";
        setError(msg);
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg, #f8fafc)", display: "flex", flexDirection: "column" }}>
      {/* Top Banner */}
      <header
        style={{
          borderBottom: "1px solid var(--border)",
          background: "var(--surface)",
          padding: "16px 28px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <BrandLogo />
          <span
            style={{
              borderLeft: "1px solid var(--border)",
              paddingLeft: "14px",
              fontSize: "12px",
              color: "var(--text-muted)",
              fontWeight: 600,
            }}
          >
            Public Research Dissemination
          </span>
        </div>
        <div>
          <Link
            to="/login"
            style={{
              fontSize: "12px",
              fontWeight: 650,
              color: "var(--primary)",
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <ArrowLeft size={14} /> MangroScan Portal
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ flex: 1, maxWidth: "1100px", width: "100%", margin: "32px auto", padding: "0 20px" }}>
        {loading && (
          <div style={{ textAlign: "center", padding: "80px 20px", color: "var(--text-muted)" }}>
            <p style={{ fontSize: "16px" }}>Loading shared mission data…</p>
          </div>
        )}

        {error && (
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "12px",
              padding: "48px 24px",
              textAlign: "center",
              maxWidth: "500px",
              margin: "60px auto",
            }}
          >
            <AlertCircle size={42} color="#ef4444" style={{ margin: "0 auto 16px" }} />
            <h2 style={{ fontSize: "18px", margin: "0 0 8px" }}>Share Link Unavailable</h2>
            <p style={{ color: "var(--text-muted)", fontSize: "14px", margin: "0 0 20px" }}>{error}</p>
            <Link
              to="/login"
              className="button button--primary button--sm"
              style={{ display: "inline-block", textDecoration: "none" }}
            >
              Return to Portal
            </Link>
          </div>
        )}

        {data && data.mission && (
          <div style={{ display: "grid", gap: "24px" }}>
            {/* Header info card */}
            <div
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "12px",
                padding: "24px 28px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                <div>
                  <span style={{ fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--primary)" }}>
                    {data.mission.mission_code} · {data.mission.mission_type}
                  </span>
                  <h1 style={{ fontSize: "24px", fontWeight: 750, margin: "4px 0 8px", color: "var(--text)" }}>
                    {data.mission.mission_name}
                  </h1>
                  {data.share_info.description && (
                    <p style={{ color: "var(--text-muted)", fontSize: "14px", margin: 0, maxWidth: "700px" }}>
                      {data.share_info.description}
                    </p>
                  )}
                </div>
                <div>
                  <StatusBadge status={data.mission.status} />
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "18px",
                  marginTop: "20px",
                  borderTop: "1px solid var(--border)",
                  paddingTop: "18px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <MapPin size={18} color="var(--primary)" />
                  <div>
                    <small style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Survey Site</small>
                    <strong style={{ fontSize: "13px" }}>{data.mission.site_name || "—"}</strong>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Compass size={18} color="var(--primary)" />
                  <div>
                    <small style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Survey Area</small>
                    <strong style={{ fontSize: "13px" }}>
                      {data.mission.site_area_hectares != null ? `${formatHectares(data.mission.site_area_hectares)} ha` : "—"}
                    </strong>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Calendar size={18} color="var(--primary)" />
                  <div>
                    <small style={{ color: "var(--text-muted)", display: "block", fontSize: "11px" }}>Planned / Conducted</small>
                    <strong style={{ fontSize: "13px" }}>
                      {data.mission.planned_start_date ? new Date(data.mission.planned_start_date).toLocaleDateString() : "—"}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Analytics Summary */}
            {data.summary ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Trees size={15} color="var(--primary)" /> Total Detected
                  </span>
                  <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "var(--text)" }}>
                    {data.summary.total_trees.toLocaleString()}
                  </div>
                  <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Crown observation targets</small>
                </div>

                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Activity size={15} color="#16a34a" /> Healthy Canopies
                  </span>
                  <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "#16a34a" }}>
                    {data.summary.healthy_count.toLocaleString()}
                  </div>
                  <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Dense vegetative vigor</small>
                </div>

                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Activity size={15} color="#d97706" /> Degraded / Stressed
                  </span>
                  <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "#d97706" }}>
                    {data.summary.degraded_count.toLocaleString()}
                  </div>
                  <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Chlorosis / defoliation</small>
                </div>

                <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                  <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <ShieldCheck size={15} color="var(--primary)" /> Average Confidence
                  </span>
                  <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "var(--text)" }}>
                    {(Number(data.summary.average_confidence) * 100).toFixed(1)}%
                  </div>
                  <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Model prediction score</small>
                </div>
              </div>
            ) : (
              <div
                style={{
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "30px",
                  textAlign: "center",
                  color: "var(--text-muted)",
                }}
              >
                Telemetry and count aggregations are undergoing validation processing for this mission.
              </div>
            )}
          </div>
        )}
      </main>

      <footer
        style={{
          borderTop: "1px solid var(--border)",
          padding: "20px",
          textAlign: "center",
          fontSize: "12px",
          color: "var(--text-muted)",
        }}
      >
        MangroScan Autonomous Mangrove Monitoring Platform · Public Research Share
      </footer>
    </div>
  );
}
