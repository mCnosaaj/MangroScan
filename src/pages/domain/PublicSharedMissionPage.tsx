import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { AlertCircle, Trees, ShieldCheck, Activity, MapPin, Calendar, Compass, LogIn } from "lucide-react";
import { shareLinksService, type PublicSharedMission } from "../../services/shareLinksService";
import { BrandLogo } from "../../components/common/BrandLogo";
import { ExpandableText } from "../../components/common/ExpandableText";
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
            className="button button--outline"
            style={{
              fontSize: "12px",
              height: "32px",
              padding: "0 14px",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <LogIn size={13} /> Sign In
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
                    {data.mission.mission_code}
                    {data.mission.mission_type ? ` · ${data.mission.mission_type}` : ""}
                  </span>
                  <h1 style={{ fontSize: "24px", fontWeight: 750, margin: "4px 0 8px", color: "var(--text)" }}>
                    {data.share_info.title || data.mission.mission_name}
                  </h1>
                  {data.share_info.description && (
                    <p style={{ color: "var(--text-muted)", fontSize: "14px", margin: "0 0 6px", maxWidth: "700px" }}>
                      {data.share_info.description}
                    </p>
                  )}
                  {data.mission.mission_objective && (
                    <ExpandableText
                      className="table-subtext"
                      maxChars={220}
                      text={data.mission.mission_objective}
                    />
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
                      {data.mission.site_area_hectares != null ? formatHectares(data.mission.site_area_hectares) : "—"}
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
              <div style={{ display: "grid", gap: "18px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
                  <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Trees size={15} color="var(--primary)" /> Total Detected
                    </span>
                    <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "var(--text)", fontVariantNumeric: "tabular-nums" }}>
                      {(data.summary.total_trees ?? 0).toLocaleString()}
                    </div>
                    <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Crown observation targets</small>
                  </div>

                  <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Activity size={15} color="#16a34a" /> Validation Status
                    </span>
                    <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "var(--text)", fontVariantNumeric: "tabular-nums" }}>
                      {(data.summary.validated_count ?? 0).toLocaleString()}
                    </div>
                    <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>
                      Manually validated ({(data.summary.unvalidated_count ?? 0).toLocaleString()} unvalidated)
                    </small>
                  </div>

                  <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Compass size={15} color="var(--primary)" /> Estimated Density
                    </span>
                    <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "var(--text)", fontVariantNumeric: "tabular-nums" }}>
                      {data.summary.estimated_density_per_hectare != null
                        ? `${Number(data.summary.estimated_density_per_hectare).toFixed(1)}`
                        : "—"}
                    </div>
                    <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Trees per hectare</small>
                  </div>

                  <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <ShieldCheck size={15} color="var(--primary)" /> Average Confidence
                    </span>
                    <div style={{ fontSize: "28px", fontWeight: 800, marginTop: "6px", color: "var(--text)", fontVariantNumeric: "tabular-nums" }}>
                      {(Number(data.summary.average_confidence ?? 0) * 100).toFixed(1)}%
                    </div>
                    <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Model prediction score</small>
                  </div>
                </div>

                {data.summary.species_breakdown && data.summary.species_breakdown.length > 0 ? (
                  <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "12px", overflow: "hidden" }}>
                    <div style={{ borderBottom: "1px solid var(--border)", padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                      <div>
                        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>Species Classification Summary</h2>
                        <small style={{ color: "var(--text-muted)" }}>Observed canopy detections grouped by predicted species</small>
                      </div>
                      <span className="status-badge status-badge--ai">AI generated</span>
                    </div>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Species</th>
                            <th style={{ textAlign: "right" }}>Observations</th>
                            <th>Validation</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.summary.species_breakdown.map((row) => (
                            <tr key={row.species_name}>
                              <td>
                                <em className="scientific-name" style={{ fontWeight: 600 }}>{row.species_name}</em>
                                {row.common_name ? <small className="table-subtext">{row.common_name}</small> : null}
                              </td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>
                                {row.count.toLocaleString()}
                              </td>
                              <td>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                                  <span className="status-badge status-badge--ai">AI generated</span>
                                  <StatusBadge status={row.unvalidated_count > 0 ? "unvalidated" : "validated"} />
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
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
