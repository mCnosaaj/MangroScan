import { ArrowLeft, ShieldAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { operationsApi } from "../../api/operations";
import { LoadingState } from "../common/LoadingState";

interface MissionStatusGuardProps {
  children: ReactNode;
  allowedStatuses?: string[];
}

export function MissionStatusGuard({
  children,
  allowedStatuses = ["approved", "in_progress", "completed"],
}: MissionStatusGuardProps) {
  const { missionId = "" } = useParams();
  const [checking, setChecking] = useState(true);
  const [missionStatus, setMissionStatus] = useState<string | null>(null);
  const [isApproved, setIsApproved] = useState(false);
  const [missionTitle, setMissionTitle] = useState("");
  const [checkError, setCheckError] = useState("");

  useEffect(() => {
    if (!missionId) {
      setChecking(false);
      return;
    }

    let isCurrent = true;
    operationsApi
      .getMission(missionId)
      .then((detail) => {
        if (!isCurrent) return;
        const status = detail.mission?.status ?? "";
        const approved = Boolean(detail.mission?.approved_by) || allowedStatuses.includes(status);
        setMissionStatus(status);
        setIsApproved(approved);
        setMissionTitle(detail.mission?.mission_title ?? detail.mission?.mission_code ?? "");
      })
      .catch((err: unknown) => {
        if (!isCurrent) return;
        setCheckError(err instanceof Error ? err.message : "Unable to verify mission access.");
      })
      .finally(() => {
        if (isCurrent) setChecking(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [allowedStatuses, missionId]);

  if (checking) {
    return (
      <div className="page" style={{ padding: "40px 20px" }}>
        <LoadingState label="Verifying mission authorization and workflow readiness…" rows={3} />
      </div>
    );
  }

  if (checkError) {
    return (
      <div className="page" style={{ padding: "40px 20px" }}>
        <section className="enterprise-error" role="alert">
          <div>
            <strong>Mission verification failed</strong>
            <p>{checkError}</p>
          </div>
          <Link className="button button--outline" to="/research/missions">
            <ArrowLeft size={16} /> Back to missions
          </Link>
        </section>
      </div>
    );
  }

  if (missionStatus && !isApproved && !allowedStatuses.includes(missionStatus)) {
    return (
      <div className="page" style={{ maxWidth: 720, margin: "60px auto", padding: "0 20px" }}>
        <div className="panel" style={{ padding: "36px 32px", textAlign: "center", display: "grid", gap: 18 }}>
          <div style={{ display: "inline-flex", justifyContent: "center", color: "var(--warning)" }}>
            <ShieldAlert size={48} />
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Mission Access Restricted</h2>
          <p style={{ color: "var(--text-muted)", fontSize: 14, lineHeight: 1.6, margin: 0 }}>
            The mission <strong>{missionTitle || missionId}</strong> is currently in{" "}
            <code style={{ background: "var(--surface-muted)", padding: "2px 8px", borderRadius: 4, fontWeight: 600 }}>
              {missionStatus.replaceAll("_", " ")}
            </code>{" "}
            status. Navigating to mission results, spatial maps, or analytics requires the mission to be{" "}
            <strong>approved</strong> or <strong>completed</strong>.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 8 }}>
            <Link className="button button--primary" to={`/research/missions/${missionId}`}>
              Open mission workspace
            </Link>
            <Link className="button button--outline" to="/research/missions">
              <ArrowLeft size={16} /> View all missions
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
