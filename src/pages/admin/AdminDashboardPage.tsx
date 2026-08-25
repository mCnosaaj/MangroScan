import {
  ArrowRight,
  Bot,
  History,
  Plane,
  RefreshCw,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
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
}

const adminModules: AdminModule[] = [
  { label: "AI management", detail: "Services, registered models, versions, and deployment", href: "/admin/ai-models", icon: Bot, permission: "ai_services.manage" },
  { label: "Hardware", detail: "Drone and sensor inventory for field operations", href: "/admin/hardware/drones", icon: Plane, permission: "drones.read" },
  { label: "Users", detail: "Account lifecycle and organization access", href: "/admin/users", icon: Users, permission: "users.manage" },
  { label: "Access control", detail: "Role assignments and effective permissions", href: "/admin/access/roles", icon: ShieldCheck, permission: "roles.manage" },
  { label: "Audit logs", detail: "Immutable security and workflow activity", href: "/admin/audit-logs", icon: History, permission: "audit.read" },
];

function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="enterprise-metric-card">
    <span>{label}</span>
    <strong>{value}</strong>
    <p>{detail}</p>
  </article>;
}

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

  return <div className="page admin-dashboard">
    <PageHeader
      eyebrow="System administration"
      title="Administration dashboard"
      description="Review AI infrastructure health and move directly into the administration areas allowed by your effective permissions."
      actions={canReadAiOverview ? <div className="admin-refresh">
        <span>{refreshedAt ? `Updated ${refreshedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Not refreshed"}</span>
        <Button disabled={loading} icon={<RefreshCw size={16}/>} onClick={() => void load()} variant="outline">Refresh</Button>
      </div> : undefined}
    />

    {!canReadAiOverview ? <section className="panel" role="status">
      <div>
        <strong>AI infrastructure overview is outside your current access</strong>
        <p>This dashboard will not request AISVC-01 without <code>ai_services.manage</code>. Use the authorized administration modules below.</p>
      </div>
    </section> : null}

    {error ? <section className="enterprise-error" role="alert">
      <div><strong>Unable to load AI infrastructure</strong><p>{error}</p></div>
      <Button onClick={() => void load()} variant="outline">Try again</Button>
    </section> : null}

    {loading && !snapshot ? <LoadingState label="Loading administration overview" rows={4}/> : null}

    {snapshot ? <>
      <section aria-label="AI infrastructure overview" className="enterprise-metric-grid">
        <MetricCard label="Registered services" value={String(snapshot.services.length)} detail={`${enabledServices} enabled · ${snapshot.services.length - enabledServices} disabled`}/>
        <MetricCard label="Healthy services" value={String(healthyServices)} detail={`${snapshot.services.length - healthyServices} require attention or a health check`}/>
        <MetricCard label="Deployed models" value={String(snapshot.models.deployed)} detail={`${snapshot.models.total} registered · ${snapshot.models.versions} versions`}/>
        <MetricCard label="Active processing" value={String(activeJobs)} detail={`${snapshot.jobs.completed} completed · ${snapshot.jobs.failed} failed`}/>
      </section>

      <section className="enterprise-panel">
        <header>
          <div><h2>AI service health</h2><p>Canonical service state returned by AISVC-01.</p></div>
          <Link to="/admin/ai-models">Manage AI services <ArrowRight size={15}/></Link>
        </header>
        {snapshot.services.length ? <div className="enterprise-table-wrap"><table>
          <caption className="sr-only">Registered AI service health</caption>
          <thead><tr><th>Service</th><th>Environment</th><th>State</th><th>Health</th><th>Version</th><th>Last checked</th></tr></thead>
          <tbody>{snapshot.services.map((service) => <tr key={service.ai_service_id}>
            <td><strong>{service.service_name}</strong></td>
            <td>{service.environment}</td>
            <td><StatusBadge status={service.enabled ? "enabled" : "disabled"}/></td>
            <td><StatusBadge status={service.health_status}/></td>
            <td>{service.service_version || "Not reported"}</td>
            <td>{service.last_health_checked_at ? new Date(service.last_health_checked_at).toLocaleString() : "Not checked"}</td>
          </tr>)}</tbody>
        </table></div> : <EmptyState compact description="Register an AI service to begin infrastructure monitoring." icon={Bot} title="No AI services registered"/>}
      </section>
    </> : null}

    <section aria-label="Authorized administration modules" className="admin-module-preview">
      {visibleModules.map((module) => {
        const Icon = module.icon;
        return <Link className="panel" key={module.href} to={module.href}>
          <Icon/>
          <span><strong>{module.label}</strong><small>{module.detail}</small></span>
          <ArrowRight/>
        </Link>;
      })}
    </section>

    {!visibleModules.length ? <EmptyState description="Your account has no administration module permissions. Ask another System Administrator to review the role assignment." icon={ShieldCheck} title="No administration modules available"/> : null}
  </div>;
}
