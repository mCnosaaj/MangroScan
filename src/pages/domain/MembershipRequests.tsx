import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { adminAccessApi, type UserRegistrationRequestResource } from "../../api/adminAccess";
import { ApiError } from "../../api/client";
import { AppFormField, AppFormGrid, AppInput, AppSelect, AppTextarea } from "../../components/common/AppForm";
import { Button } from "../../components/common/Button";
import { LoadingState } from "../../components/common/LoadingState";
import { Modal } from "../../components/common/Modal";
import { StatusBadge } from "../../components/common/StatusBadge";
import { formatDateTime } from "../../utils/date";

const STAFF_ROLES: Record<string, string> = {
  researcher: "Researcher",
  environmental_specialist: "Environmental specialist",
  drone_operator: "Drone operator",
  system_administrator: "System administrator",
};

export function MembershipRequests({ canGrantAdmin, onApproved }: {
  canGrantAdmin: boolean;
  onApproved?: () => Promise<void>;
}) {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("pending");
  const [selected, setSelected] = useState<UserRegistrationRequestResource>();
  const [action, setAction] = useState<"approve" | "reject">("approve");
  const [roleCode, setRoleCode] = useState("");
  const [department, setDepartment] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const [result, setResult] = useState<string>();

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(search.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  const registrations = useQuery({
    queryKey: ["membership-requests", status, query],
    queryFn: () => adminAccessApi.listUserRegistrations({ status, q: query }),
  });

  const startReview = (request: UserRegistrationRequestResource) => {
    setSelected(request);
    setAction("approve");
    setRoleCode(request.requested_role_code);
    setDepartment(request.requested_department);
    setReason("");
    setActionError(undefined);
    setResult(undefined);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || selected?.status !== "pending") return;
    setActionError(undefined);
    if (action === "reject" && reason.trim().length < 3) {
      setActionError("Enter a reason so the decision can be understood and reviewed.");
      return;
    }
    if (action === "approve" && !department.trim()) {
      setActionError("Enter the approved department.");
      return;
    }

    setBusy(true);
    try {
      const request = action === "approve"
        ? await adminAccessApi.approveUserRegistration(selected.registration_id, { role_code: roleCode, department: department.trim() })
        : await adminAccessApi.rejectUserRegistration(selected.registration_id, reason.trim());
      setResult(`Membership request ${request.status} for ${request.first_name} ${request.last_name}.`);
      setSelected(undefined);
      await client.invalidateQueries({ queryKey: ["membership-requests"] });
      if (action === "approve") await onApproved?.();
    } catch (failure) {
      const fieldError = failure instanceof ApiError ? Object.values(failure.fieldErrors)[0]?.[0] : null;
      setActionError(fieldError ?? (failure instanceof Error ? failure.message : "The review could not be saved."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel table-panel" data-testid="registration-approvals-panel" aria-label="Membership queue">
      <div className="table-meta">
        <span>{registrations.data?.filter(({ status: requestStatus }) => requestStatus === "pending").length ?? 0} pending in this view</span>
      </div>
      <AppFormGrid className="membership-review-controls">
        <AppFormField htmlFor="membership-search" label="Search requests">
          <AppInput id="membership-search" maxLength={120} type="search" placeholder="Applicant, email, department, or organization"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </AppFormField>
        <AppFormField htmlFor="membership-status" label="Status">
          <AppSelect id="membership-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="">All statuses</option>
          </AppSelect>
        </AppFormField>
      </AppFormGrid>
      {result && <p className="success-message" role="status">{result}</p>}
      {registrations.isError ? (
        <div className="membership-review-controls" role="alert">
          <p>{registrations.error.message}</p>
          <Button variant="outline" type="button" onClick={() => void registrations.refetch()}>Retry</Button>
        </div>
      ) : registrations.isPending || query !== search.trim() ? (
        <LoadingState compact label="Loading membership requests" rows={2} />
      ) : registrations.data.length === 0 ? (
        <p className="membership-review-controls">No membership requests match these filters.</p>
      ) : (
        <div className="table-scroll" tabIndex={0} aria-label="Membership request results" role="region">
          <table className="membership-request-table">
            <thead><tr><th>Applicant</th><th className="membership-desktop-column">Organization</th><th className="membership-desktop-column">Department and role</th><th>Status</th><th className="membership-desktop-column">Submitted</th></tr></thead>
            <tbody>
              {registrations.data.map((request) => (
                <tr key={request.registration_id}>
                  <td><button className="membership-request-name" type="button" onClick={() => startReview(request)}
                    aria-label={`View request for ${request.first_name} ${request.last_name}`}>{request.first_name} {request.last_name}</button>
                    <small className="table-subtext">{request.email}</small>
                    <small className="table-subtext membership-mobile-organization">{request.organization_name ?? "Unavailable"}</small></td>
                  <td className="membership-desktop-column">{request.organization_name ?? "Unavailable"}</td>
                  <td className="membership-desktop-column">{request.requested_department}<small className="table-subtext">{STAFF_ROLES[request.requested_role_code] ?? request.requested_role_code}</small></td>
                  <td><StatusBadge status={request.status} /></td>
                  <td className="membership-desktop-column">{formatDateTime(request.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <Modal open title={`Membership request for ${selected.first_name} ${selected.last_name}`} eyebrow="" onClose={() => { if (!busy) setSelected(undefined); }}>
          <dl className="membership-review-details">
            <dt>Organization</dt><dd>{selected.organization_name ?? "Unavailable"}</dd>
            <dt>Applicant</dt><dd>{selected.email} ({selected.username})</dd>
            {selected.position_title && <><dt>Position title</dt><dd>{selected.position_title}</dd></>}
            <dt>Department</dt><dd>{selected.requested_department}</dd>
            <dt>Role</dt><dd>{STAFF_ROLES[selected.requested_role_code] ?? selected.requested_role_code}</dd>
            <dt>Submitted</dt><dd>{formatDateTime(selected.created_at)}</dd>
            <dt>Status</dt><dd><StatusBadge status={selected.status} /></dd>
            {selected.reviewed_at && <><dt>Reviewed</dt><dd>{formatDateTime(selected.reviewed_at)} {selected.reviewer_name ?? ""}</dd></>}
            {selected.rejection_reason && <><dt>Reason</dt><dd>{selected.rejection_reason}</dd></>}
          </dl>
          {selected.status === "pending" && (
            <form className="membership-review-form" onSubmit={submit}>
              {actionError && <p role="alert" className="error-message">{actionError}</p>}
              {action === "approve" ? <AppFormGrid>
                <AppFormField label="Approved department" htmlFor="review-department">
                  <AppInput id="review-department" required maxLength={120} disabled={busy} value={department} onChange={(event) => setDepartment(event.target.value)} />
                </AppFormField>
                <AppFormField label="Approved role" htmlFor="review-role">
                  <AppSelect id="review-role" required disabled={busy} value={roleCode} onChange={(event) => setRoleCode(event.target.value)}>
                    {Object.entries(STAFF_ROLES).filter(([role]) => canGrantAdmin || role !== "system_administrator")
                      .map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                  </AppSelect>
                </AppFormField>
              </AppFormGrid> : <AppFormField label="Reason for rejection" htmlFor="membership-rejection-reason">
                <AppTextarea id="membership-rejection-reason" required minLength={3} maxLength={1000} rows={3} autoFocus disabled={busy}
                  value={reason} onChange={(event) => setReason(event.target.value)} />
              </AppFormField>}
              <div className="membership-review-actions">
                <Button disabled={busy} type="button" variant="outline" onClick={() => {
                  setAction(action === "approve" ? "reject" : "approve");
                  setActionError(undefined);
                }}>{action === "approve" ? "Reject…" : "Back to approval"}</Button>
                <Button loading={busy} type="submit" variant={action === "approve" ? "primary" : "danger"}>
                  {action === "approve" ? "Approve membership" : "Confirm rejection"}
                </Button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </section>
  );
}
