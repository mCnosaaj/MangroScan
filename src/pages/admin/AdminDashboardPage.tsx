import {
  Activity,
  ArrowRight,
  Bot,
  Cpu,
  History,
  Plane,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SystemHealthWidget } from "../../components/feedback/SystemHealthWidget";
import { useAuth } from "../../context/AuthContext";
import type { PermissionCode } from "../../lib/authz";
import {
  adminDashboardService,
  type AdminDashboardSnapshot,
} from "../../services/adminDashboardService";

interface AdminModule {
  label: string;
  detail: string;
  href: string;
  icon: LucideIcon;
  permission: PermissionCode;
  tags: string[];
  gradientTheme: "teal" | "blue" | "purple" | "amber" | "rose";
}

const adminModules: AdminModule[] = [
  {
    label: "AI Infrastructure & Models",
    detail: "FastAPI inference nodes, registered computer vision models, versions, and deployment promotion.",
    href: "/admin/ai-models",
    icon: Bot,
    permission: "ai_services.manage",
    tags: ["FastAPI Nodes", "YOLOv8 & Taxa Models", "Model Deployments"],
    gradientTheme: "teal",
  },
  {
    label: "Hardware & Drone Fleet",
    detail: "UAV airframes, onboard LiDAR and optical sensor payloads, calibration data, and field readiness.",
    href: "/admin/hardware/drones",
    icon: Plane,
    permission: "drones.read",
    tags: ["UAV Aircraft", "Sensor Payloads", "Airworthiness"],
    gradientTheme: "blue",
  },
  {
    label: "User Accounts & Directory",
    detail: "Account provisioning, operational lifecycle, organization assignments, and authentication audit.",
    href: "/admin/users",
    icon: Users,
    permission: "users.manage",
    tags: ["Identity Directory", "Field & Specialist Staff", "Account Lifecycle"],
    gradientTheme: "purple",
  },
  {
    label: "Access Control & Roles",
    detail: "Role-based authorization (RBAC), fine-grained permission assignments, and effective policy inspection.",
    href: "/admin/access/roles",
    icon: ShieldCheck,
    permission: "roles.manage",
    tags: ["RBAC Policy", "Effective Grants", "Authority Delegation"],
    gradientTheme: "amber",
  },
  {
    label: "Immutable Audit Trails",
    detail: "Tamper-evident system activity, cryptographic hashes, security events, and compliance forensics.",
    href: "/admin/audit-logs",
    icon: History,
    permission: "audit.read",
    tags: ["Security Trails", "Cryptographic Hashes", "Workflow History"],
    gradientTheme: "rose",
  },
];

function isHealthy(status: string) {
  return ["healthy", "online", "available", "ok"].includes(status.toLowerCase());
}

export function AdminDashboardPage() {
  const { profile } = useAuth();
  const canReadAiOverview = profile?.permissions.includes("ai_services.manage") ?? false;
  const [snapshot, setSnapshot] = useState<AdminDashboardSnapshot | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(canReadAiOverview);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!canReadAiOverview) return;
    setLoading(true);
    setError("");
    try {
      setSnapshot(await adminDashboardService.load());
      setRefreshedAt(new Date());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The administration overview is unavailable.");
    } finally {
      setLoading(false);
    }
  }, [canReadAiOverview]);

  useEffect(() => { void load(); }, [load]);

  const visibleModules = useMemo(
    () => adminModules.filter((module) => profile?.permissions.includes(module.permission)),
    [profile?.permissions],
  );

  const enabledServices = snapshot?.services.filter((service) => service.enabled).length ?? 0;
  const healthyServices = snapshot?.services.filter((service) => isHealthy(service.health_status)).length ?? 0;
  const activeJobs = (snapshot?.jobs.queued ?? 0) + (snapshot?.jobs.running ?? 0);
  const allServicesHealthy = snapshot?.services.length ? healthyServices === snapshot.services.length : true;

  return (
    <div className="page admin-dashboard">
      <PageHeader
        eyebrow="System administration & infrastructure"
        title="Administration dashboard"
        description="Comprehensive operational telemetry across AI inference pipelines, hardware assets, user identity, and cryptographic audit trails."
        actions={
          canReadAiOverview ? (
            <div className="admin-header-actions">
              {refreshedAt && (
                <span className="admin-timestamp-pill">
                  Synced {refreshedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
              <Button
                disabled={loading}
                icon={<RefreshCw size={15} />}
                onClick={() => void load()}
                variant="outline"
              >
                Refresh Telemetry
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Cluster System Status Banner */}
      {snapshot ? (
        <section className={`admin-cluster-status-banner ${allServicesHealthy ? "admin-cluster-status-banner--healthy" : "admin-cluster-status-banner--warning"}`}>
          <div className="admin-cluster-status-banner__left">
            <span className="admin-status-pulse-dot" />
            <div>
              <strong>
                {allServicesHealthy
                  ? "All Core AI & Infrastructure Services Operational"
                  : `${snapshot.services.length - healthyServices} Service(s) Require Administrative Attention`}
              </strong>
              <p>
                Connected to {snapshot.services.length} registered FastAPI endpoint{snapshot.services.length === 1 ? "" : "s"} · {snapshot.models.deployed} models serving real-time inference
              </p>
            </div>
          </div>
          <div className="admin-cluster-status-banner__right">
            <span className="admin-cluster-tag">Environment: {snapshot.services[0]?.environment?.toUpperCase() || "DEVELOPMENT"}</span>
            <span className="admin-cluster-tag">Active Jobs: {activeJobs}</span>
          </div>
        </section>
      ) : null}

      <SystemHealthWidget />

      {!canReadAiOverview ? (
        <section className="panel" role="status">
          <div>
            <strong>AI infrastructure overview is outside your current access</strong>
            <p>This dashboard will not request AISVC-01 without <code>ai_services.manage</code>. Use the authorized administration modules below.</p>
          </div>
        </section>
      ) : null}

      {error ? (
        <section className="enterprise-error" role="alert">
          <div>
            <strong>Unable to load AI infrastructure</strong>
            <p>{error}</p>
          </div>
          <Button onClick={() => void load()} variant="outline">Try again</Button>
        </section>
      ) : null}

      {loading && !snapshot ? <LoadingState label="Querying administration services and telemetry..." rows={4} /> : null}

      {snapshot ? (
        <>
          {/* Executive Stat Cards */}
          <section aria-label="AI infrastructure metrics" className="admin-stat-grid">
            <article className="admin-stat-card admin-stat-card--teal">
              <header className="admin-stat-card__header">
                <span className="admin-stat-card__title">Registered Services</span>
                <span className="admin-stat-card__icon-box"><Server size={18} /></span>
              </header>
              <div className="admin-stat-card__metric">{snapshot.services.length}</div>
              <footer className="admin-stat-card__footer">
                <span className="admin-stat-tag admin-stat-tag--positive">{enabledServices} Enabled</span>
                <span className="admin-stat-subtext">{snapshot.services.length - enabledServices} Disabled</span>
              </footer>
            </article>

            <article className="admin-stat-card admin-stat-card--green">
              <header className="admin-stat-card__header">
                <span className="admin-stat-card__title">Cluster Health</span>
                <span className="admin-stat-card__icon-box"><Activity size={18} /></span>
              </header>
              <div className="admin-stat-card__metric">{healthyServices}/{snapshot.services.length}</div>
              <footer className="admin-stat-card__footer">
                <span className="admin-stat-tag admin-stat-tag--positive">
                  {snapshot.services.length ? Math.round((healthyServices / snapshot.services.length) * 100) : 100}% Operational
                </span>
                <span className="admin-stat-subtext">Online & responding</span>
              </footer>
            </article>

            <article className="admin-stat-card admin-stat-card--purple">
              <header className="admin-stat-card__header">
                <span className="admin-stat-card__title">Deployed Models</span>
                <span className="admin-stat-card__icon-box"><Cpu size={18} /></span>
              </header>
              <div className="admin-stat-card__metric">{snapshot.models.deployed}</div>
              <footer className="admin-stat-card__footer">
                <span className="admin-stat-tag admin-stat-tag--neutral">{snapshot.models.total} Registered</span>
                <span className="admin-stat-subtext">{snapshot.models.versions} Versions</span>
              </footer>
            </article>

            <article className="admin-stat-card admin-stat-card--amber">
              <header className="admin-stat-card__header">
                <span className="admin-stat-card__title">Async Pipelines</span>
                <span className="admin-stat-card__icon-box"><Workflow size={18} /></span>
              </header>
              <div className="admin-stat-card__metric">{activeJobs}</div>
              <footer className="admin-stat-card__footer">
                <span className="admin-stat-tag admin-stat-tag--accent">{snapshot.jobs.completed} Completed</span>
                <span className="admin-stat-subtext">{snapshot.jobs.failed} Failed</span>
              </footer>
            </article>
          </section>

          {/* AI Services Health Section */}
          <section className="panel admin-services-panel">
            <header className="admin-services-panel__header">
              <div>
                <span className="section-kicker">Live Infrastructure Telemetry</span>
                <h2 className="admin-services-panel__title">AI Inference Services</h2>
                <p className="admin-services-panel__desc">
                  Canonical health status, deployed backend version, and runtime availability returned by FastAPI nodes.
                </p>
              </div>
              <Link className="admin-panel-action-link" to="/admin/ai-models">
                Manage AI Services & Models <ArrowRight size={15} />
              </Link>
            </header>

            {snapshot.services.length ? (
              <div className="admin-services-table-wrap">
                <table className="admin-services-table">
                  <caption className="sr-only">Registered AI service health</caption>
                  <thead>
                    <tr>
                      <th>Service Node</th>
                      <th>Environment</th>
                      <th>Lifecycle</th>
                      <th>Health State</th>
                      <th>Engine Version</th>
                      <th>Last Checked</th>
                      <th>Inspect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.services.map((service) => (
                      <tr key={service.ai_service_id}>
                        <td>
                          <div className="admin-service-identity">
                            <span className="admin-service-avatar"><Bot size={16} /></span>
                            <div>
                              <strong>{service.service_name}</strong>
                              <code className="admin-service-url">{service.base_url}</code>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="admin-env-pill">{service.environment}</span>
                        </td>
                        <td>
                          <StatusBadge status={service.enabled ? "enabled" : "disabled"} />
                        </td>
                        <td>
                          <div className="admin-health-badge-wrap">
                            <StatusBadge status={service.health_status} />
                          </div>
                        </td>
                        <td>
                          <span className="admin-version-pill">{service.service_version || "Not reported"}</span>
                        </td>
                        <td>
                          <span className="admin-checked-time">
                            {service.last_health_checked_at ? new Date(service.last_health_checked_at).toLocaleString() : "Not checked"}
                          </span>
                        </td>
                        <td>
                          <Link to="/admin/ai-models" className="admin-row-inspect-btn">
                            Configure <ArrowRight size={13} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                compact
                description="Register an AI service to begin infrastructure monitoring."
                icon={Bot}
                title="No AI services registered"
              />
            )}
          </section>
        </>
      ) : null}

      {/* Authorized Administration Modules Grid */}
      <section aria-label="Authorized administration modules" className="admin-modules-section">
        <header className="admin-modules-section__header">
          <div>
            <span className="section-kicker">Administrative Operations</span>
            <h2>Control Panels & Operational Domains</h2>
            <p>Access high-security control panels authorized for your system administration credentials.</p>
          </div>
        </header>

        <div className="admin-modules-grid">
          {visibleModules.map((module) => {
            const Icon = module.icon;
            return (
              <Link className={`admin-module-card admin-module-card--${module.gradientTheme}`} key={module.href} to={module.href}>
                <div className="admin-module-card__top">
                  <div className="admin-module-card__icon-squircle">
                    <Icon size={24} />
                  </div>
                  <div className="admin-module-card__arrow">
                    <ArrowRight size={18} />
                  </div>
                </div>

                <div className="admin-module-card__content">
                  <h3 className="admin-module-card__title">{module.label}</h3>
                  <p className="admin-module-card__detail">{module.detail}</p>
                </div>

                <div className="admin-module-card__tags">
                  {module.tags.map((tag) => (
                    <span className="admin-module-tag" key={tag}>{tag}</span>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {!visibleModules.length ? (
        <EmptyState
          description="Your account has no administration module permissions. Ask another System Administrator to review the role assignment."
          icon={ShieldCheck}
          title="No administration modules available"
        />
      ) : null}
    </div>
  );
}

