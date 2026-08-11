import {
  BatteryCharging,
  CalendarDays,
  Check,
  ClipboardList,
  Cpu,
  History,
  MapPin,
  Plane,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  ApprovalDecision,
  ApprovalDetail,
} from "../../services/operationalLifecycleService";
import { approvalDecisionLabel, approvalNoteError } from "../../utils/approvals";
import { formatDateTime } from "../../utils/date";
import { AppFormField, AppTextarea } from "../common/AppForm";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { StatusBadge } from "../common/StatusBadge";

const text = (record: Record<string, unknown> | undefined, key: string, fallback = "Not recorded") =>
  String(record?.[key] ?? fallback);
const list = (value: unknown) => Array.isArray(value) ? value as Record<string, unknown>[] : [];
const displayName = (record: Record<string, unknown>) =>
  text(record, "name", text(record, "display_name", text(record, "asset_code")));

export function ApprovalDetailDialog({
  busy,
  detail,
  error,
  onClose,
  onDecision,
}: {
  busy: boolean;
  detail: ApprovalDetail | null;
  error: string;
  onClose: () => void;
  onDecision: (decision: ApprovalDecision, notes: string) => Promise<void>;
}) {
  const [decision, setDecision] = useState<ApprovalDecision | null>(null);
  const [notes, setNotes] = useState("");
  const [attempted, setAttempted] = useState(false);

  const entityId = detail
    ? text(detail.entity, detail.entity_type === "mission" ? "mission_id" : "flight_session_id")
    : "";

  useEffect(() => {
    setDecision(null);
    setNotes("");
    setAttempted(false);
  }, [entityId]);

  const noteError = decision ? approvalNoteError(decision, notes) : "";
  const entity = detail?.entity;
  const code = detail
    ? text(entity, detail.entity_type === "mission" ? "mission_code" : "sortie_code")
    : "";
  const currentStatus = detail
    ? text(entity, detail.entity_type === "mission" ? "status" : "review_status")
    : "";

  const resources = useMemo(() => detail ? [
    ...list(detail.drones),
    ...(detail.drone ? [detail.drone] : []),
  ] : [], [detail]);

  const submitDecision = async (nextDecision: ApprovalDecision) => {
    const validationError = approvalNoteError(nextDecision, notes);
    setAttempted(true);
    if (validationError) return;
    await onDecision(nextDecision, notes.trim());
  };

  return (
    <Modal
      description={detail
        ? `Review the complete ${detail.entity_type} revision before making an approval decision.`
        : undefined}
      eyebrow={detail ? `Environmental Specialist · ${detail.entity_type} approval` : "Environmental Specialist"}
      footer={detail ? (
        decision ? (
          <>
            <div className="approval-footer__context">
              <strong>{decision === "rejected" ? "Rejection confirmation" : "Decision note"}</strong>
              <span>{decision === "rejected" ? "This returns the submitted revision to its owner." : "Your note is recorded in approval history."}</span>
            </div>
            <Button disabled={busy} onClick={() => { setDecision(null); setAttempted(false); }} variant="ghost">Cancel</Button>
            <Button
              icon={decision === "rejected" ? <X size={15} /> : <RotateCcw size={15} />}
              loading={busy}
              onClick={() => void submitDecision(decision)}
              variant={decision === "rejected" ? "danger" : "outline"}
            >
              {approvalDecisionLabel(decision)}
            </Button>
          </>
        ) : (
          <>
            <div className="approval-footer__context">
              <strong>Decision actions</strong>
              <span>Approve is the primary positive action. Rejection requires confirmation.</span>
            </div>
            <Button disabled={busy} icon={<RotateCcw size={15} />} onClick={() => setDecision("changes_requested")} variant="outline">Request changes</Button>
            <Button disabled={busy} icon={<X size={15} />} onClick={() => setDecision("rejected")} variant="danger">Reject</Button>
            <Button icon={<Check size={15} />} loading={busy} onClick={() => void submitDecision("approved")}>Approve</Button>
          </>
        )
      ) : null}
      onClose={onClose}
      open={Boolean(detail)}
      size="xl"
      title={detail ? `${detail.entity_type === "mission" ? "Mission" : "Flight"} ${code}` : "Approval details"}
    >
      {detail ? (
        <div className="approval-detail">
          <header className="approval-detail__summary">
            <div className="approval-detail__summary-icon"><ShieldCheck aria-hidden="true" size={24} /></div>
            <div>
              <span>Revision {text(entity, "revision")}</span>
              <h3>{text(entity, "title", code)}</h3>
              <p>{detail.entity_type === "mission" ? "Mission plan submitted for specialist review." : `Flight plan for ${text(detail.mission, "mission_code", "the parent mission")}.`}</p>
            </div>
            <StatusBadge status={currentStatus} />
          </header>

          {error ? <div className="approval-detail__error" role="alert"><strong>Decision could not be saved</strong><span>{error}</span></div> : null}

          <div className="approval-detail__overview">
            <ApprovalSection icon={MapPin} title="Survey site">
              <dl className="approval-metadata">
                <Metadata label="Site" value={text(detail.site, "name")} />
                <Metadata label="Code" value={text(detail.site, "site_code")} technical />
                <Metadata label="Location" value={[
                  text(detail.site, "barangay", ""),
                  text(detail.site, "city_municipality", ""),
                  text(detail.site, "province", ""),
                ].filter(Boolean).join(", ") || "Not recorded"} />
              </dl>
            </ApprovalSection>

            <ApprovalSection icon={CalendarDays} title="Schedule">
              <dl className="approval-metadata">
                <Metadata label="Planned start" value={formatDateTime(text(entity, "planned_start", ""))} />
                <Metadata label="Planned end" value={formatDateTime(text(entity, "planned_end", ""))} />
                {detail.entity_type === "flight" ? <Metadata label="Altitude" value={`${text(entity, "planned_altitude_m")} m AGL`} /> : null}
              </dl>
            </ApprovalSection>
          </div>

          <ApprovalSection icon={ClipboardList} title="Mission objective">
            <p className="approval-prose">{text(entity, "objective", text(detail.mission, "objective"))}</p>
          </ApprovalSection>

          <ApprovalSection icon={Users} title="Team members">
            <div className="approval-chip-list">
              {list(detail.team).map((member, index) => (
                <span key={`${text(member, "user_id", String(index))}-${index}`}>
                  <strong>{displayName(member)}</strong>
                  <small>{text(member, "role", text(member, "team_role", "Team member")).replaceAll("_", " ")}</small>
                </span>
              ))}
              {detail.pilot ? <span><strong>{displayName(detail.pilot)}</strong><small>Pilot</small></span> : null}
              {!list(detail.team).length && !detail.pilot ? <EmptyLine>No team members are recorded.</EmptyLine> : null}
            </div>
          </ApprovalSection>

          <ApprovalSection icon={Plane} title="Drone, sensors, and batteries">
            <div className="approval-resource-groups">
              <ResourceGroup icon={Plane} label="Aircraft" records={resources} />
              <ResourceGroup icon={Cpu} label="Sensors" records={detail.sensors} />
              <ResourceGroup icon={BatteryCharging} label="Batteries" records={detail.batteries} />
            </div>
          </ApprovalSection>

          {detail.flights?.length ? (
            <ApprovalSection icon={Plane} title="Planned flights or sorties">
              <div className="approval-flight-list">
                {detail.flights.map((flight) => (
                  <article key={text(flight, "flight_session_id")}>
                    <div><strong>{text(flight, "sortie_code")}</strong><span>{text(flight, "objective")}</span></div>
                    <div><span>{formatDateTime(text(flight, "planned_start", ""))}</span><StatusBadge status={text(flight, "review_status")} /></div>
                  </article>
                ))}
              </div>
            </ApprovalSection>
          ) : null}

          {detail.waypoints?.length ? (
            <ApprovalSection icon={MapPin} title="Planned route">
              <p className="approval-prose">{detail.waypoints.length} ordered waypoints are attached to this flight plan.</p>
            </ApprovalSection>
          ) : null}

          <ApprovalSection icon={History} title="Approval history">
            {detail.history.length ? (
              <ol className="approval-history">
                {detail.history.map((event, index) => (
                  <li key={text(event, "approval_history_id", String(index))}>
                    <span aria-hidden="true" />
                    <div>
                      <strong>{text(event, "event_type").replaceAll("_", " ")} · revision {text(event, "revision")}</strong>
                      <p>{text(event, "notes", "No decision note recorded.")}</p>
                      <time>{formatDateTime(text(event, "created_at", ""))}</time>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <EmptyLine>No prior approval events.</EmptyLine>}
          </ApprovalSection>

          {decision ? (
            <section className={`approval-decision-composer approval-decision-composer--${decision}`}>
              <div>
                <strong>{decision === "rejected" ? "Confirm mission rejection" : "Request specific changes"}</strong>
                <p>{decision === "rejected"
                  ? "Explain why this revision cannot proceed. The reason will remain in approval history."
                  : "Tell the submitter exactly what must change before resubmission."}</p>
              </div>
              <AppFormField
                error={attempted ? noteError : ""}
                helperText="Write a concise, actionable note for the mission planner or pilot."
                htmlFor="approval-decision-notes"
                label={decision === "rejected" ? "Rejection reason" : "Required changes"}
              >
                <AppTextarea
                  aria-invalid={Boolean(attempted && noteError)}
                  id="approval-decision-notes"
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder={decision === "rejected"
                    ? "Describe the safety, resource, schedule, or scientific issue…"
                    : "List the changes needed for approval…"}
                  value={notes}
                />
              </AppFormField>
            </section>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function ApprovalSection({
  children,
  icon: Icon,
  title,
}: {
  children: React.ReactNode;
  icon: typeof MapPin;
  title: string;
}) {
  return (
    <section className="approval-section">
      <header><Icon aria-hidden="true" size={17} /><h4>{title}</h4></header>
      {children}
    </section>
  );
}

function Metadata({ label, technical, value }: { label: string; technical?: boolean; value: string }) {
  return <div><dt>{label}</dt><dd className={technical ? "technical-id" : undefined}>{value}</dd></div>;
}

function ResourceGroup({
  icon: Icon,
  label,
  records,
}: {
  icon: typeof Plane;
  label: string;
  records: Record<string, unknown>[];
}) {
  return (
    <div>
      <span><Icon aria-hidden="true" size={15} />{label}</span>
      {records.length ? records.map((record, index) => (
        <strong key={`${displayName(record)}-${index}`}>{displayName(record)}</strong>
      )) : <small>None assigned</small>}
    </div>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return <p className="approval-empty">{children}</p>;
}
