import { Building2, Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { adminAccessApi, type OrganizationRequestResource, type OrganizationResource, type PermissionResource, type RoleResource } from "../../api/adminAccess";
import { ApiError } from "../../api/client";
import { Button } from "../../components/common/Button";
import { ConfirmDeleteModal } from "../../components/common/ConfirmDeleteModal";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { LoadingState } from "../../components/common/LoadingState";
import { useApp } from "../../context/AppContext";
import { AppToolbar } from "../../components/common/AppToolbar";
import { MarkdownContent, RichTextEditor } from "../../components/common/RichTextEditor";
import { TablePagination } from "../../components/common/TablePagination";

function message(error: unknown) {
  if (error instanceof ApiError) {
    return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  }
  return error instanceof Error ? error.message : "The request could not be completed.";
}

const ORGANIZATION_TYPE_OPTIONS = [
  { value: "lgu", label: "Local Government Unit (LGU)" },
  { value: "government_denr", label: "National Agency / DENR PENRO" },
  { value: "denr", label: "DENR" },
  { value: "academic", label: "University / Marine Research Lab" },
  { value: "school", label: "School" },
  { value: "ngo", label: "Conservation NGO / Foundation" },
  { value: "private_research", label: "Private Ecological Research" },
  { value: "research_group", label: "Research Group" },
  { value: "community_cooperative", label: "Community Cooperative" },
] as const;

interface OrganizationForm {
  organization_name: string; organization_type: string; contact_email: string;
  contact_number: string; address: string; status: "active" | "inactive";
}

const blankOrganization: OrganizationForm = {
  organization_name: "", organization_type: "research_group", contact_email: "",
  contact_number: "", address: "", status: "active" as const,
};

export function OrganizationsDirectoryPage() {
  const { showToast } = useApp();
  const [activeTab, setActiveTab] = useState<"directory" | "requests">("directory");
  const [records, setRecords] = useState<OrganizationResource[]>([]);
  const [requests, setRequests] = useState<OrganizationRequestResource[]>([]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<OrganizationResource | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<OrganizationResource | null>(null);
  const [reviewingRequest, setReviewingRequest] = useState<OrganizationRequestResource | null>(null);
  const [submittingNewRequest, setSubmittingNewRequest] = useState(false);
  const [newRequestForm, setNewRequestForm] = useState({
    organization_name: "",
    organization_type: "research_group",
    contact_name: "",
    contact_email: "",
    contact_phone: "",
    address: "",
    institutional_background: "",
    justification: "",
  });
  const [form, setForm] = useState(blankOrganization);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await adminAccessApi.listOrganizations({ search: query || undefined, per_page: 100 }));
      setError("");
    } catch (failure) {
      setError(message(failure));
    } finally {
      setLoading(false);
    }
  }, [query]);

  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      setRequests(await adminAccessApi.listOrganizationRequests());
    } catch {
      // Ignored
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadRequests();
  }, [load, loadRequests]);

  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === "pending").length,
    [requests]
  );

  const open = (record?: OrganizationResource) => {
    setEditing(record ?? null);
    setForm(record ? {
      organization_name: record.organization_name,
      organization_type: record.organization_type,
      contact_email: record.contact_email ?? "",
      contact_number: record.contact_number ?? "",
      address: record.address ?? "",
      status: record.status,
    } : blankOrganization);
    if (record) void adminAccessApi.getOrganization(record.organization_id).then((fresh) => {
      setEditing(fresh);
      setForm({
        organization_name: fresh.organization_name,
        organization_type: fresh.organization_type,
        contact_email: fresh.contact_email ?? "",
        contact_number: fresh.contact_number ?? "",
        address: fresh.address ?? "",
        status: fresh.status,
      });
    }).catch((failure) => setError(message(failure)));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const body = {
        organization_name: form.organization_name,
        organization_type: form.organization_type,
        contact_email: form.contact_email || null,
        contact_number: form.contact_number || null,
        address: form.address || null,
      };
      if (editing) await adminAccessApi.updateOrganization(editing.organization_id, { ...body, status: form.status });
      else await adminAccessApi.createOrganization(body);
      setEditing(undefined); await load();
      showToast("Organization saved successfully.", "success");
    } catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  };

  const confirmDeleteOrganization = async () => {
    if (!deleting) return;
    await adminAccessApi.deleteOrganization(deleting.organization_id);
    showToast(`Organization "${deleting.organization_name}" deleted.`, "success");
    setDeleting(null);
    await Promise.all([load(), loadRequests()]);
  };

  const handleApproveRequest = async (requestId: string) => {
    setSaving(true);
    try {
      await adminAccessApi.approveOrganizationRequest(requestId);
      showToast("Organization approved. Tenant, staff accounts, and activation emails created.", "success");
      setReviewingRequest(null);
      await loadRequests();
      await load();
    } catch (failure) {
      showToast(message(failure), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    setSaving(true);
    try {
      await adminAccessApi.rejectOrganizationRequest(requestId, rejectReason || undefined);
      showToast("Organization request rejected.", "info");
      setReviewingRequest(null);
      setIsRejecting(false);
      setRejectReason("");
      await loadRequests();
    } catch (failure) {
      showToast(message(failure), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitNewRequest = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminAccessApi.createOrganizationRequest(newRequestForm);
      showToast("Organization registration request submitted.", "success");
      setSubmittingNewRequest(false);
      setNewRequestForm({
        organization_name: "",
        organization_type: "research_group",
        contact_name: "",
        contact_email: "",
        contact_phone: "",
        address: "",
        institutional_background: "",
        justification: "",
      });
      await loadRequests();
    } catch (failure) {
      showToast(message(failure), "error");
    } finally {
      setSaving(false);
    }
  };

  return <div className="page">
    <PageHeader
      eyebrow="tenants & onboarding"
      title="Organizations & Requests"
      description="Manage active tenant organizations and review institutional onboarding requests."
    />

    <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "16px" }}>
      <div className="view-toggle">
        <button
          type="button"
          aria-pressed={activeTab === "directory"}
          onClick={() => setActiveTab("directory")}
        >
          <Building2 size={15} />
          Directory ({records.length})
        </button>
        <button
          type="button"
          aria-pressed={activeTab === "requests"}
          onClick={() => setActiveTab("requests")}
        >
          <ShieldCheck size={15} />
          Requests {pendingRequestsCount > 0 && <span style={{ background: "var(--accent, #d97706)", color: "#fff", borderRadius: "10px", padding: "1px 6px", fontSize: "10px", fontWeight: 700 }}>{pendingRequestsCount}</span>}
        </button>
      </div>
    </div>

    {activeTab === "directory" ? (
      <>
        <AppToolbar
          onSearchChange={(value) => setQuery(value)}
          searchPlaceholder="Search organizations"
          searchValue={query}
          actions={
            <div style={{ display: "flex", gap: "8px" }}>
              <Button variant="outline" onClick={() => setSubmittingNewRequest(true)}>Submit Request</Button>
              <Button icon={<Building2 size={16}/>} onClick={() => open()}>New organization</Button>
            </div>
          }
        />
        {error ? <p className="error-message">{error}</p> : null}
        <section className="panel table-panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5}>Loading…</td></tr>
                ) : records.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: "center", padding: "30px", color: "var(--text-muted)" }}>No organizations found.</td></tr>
                ) : (
                  records.map((record) => (
                    <tr key={record.organization_id} data-clickable="true" onClick={() => open(record)}>
                      <td><strong>{record.organization_name}</strong></td>
                      <td>{record.organization_type.replaceAll("_", " ")}</td>
                      <td>{record.contact_email || "—"}</td>
                      <td><StatusBadge status={record.status}/></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          <Button size="sm" variant="outline" onClick={() => open(record)}>Edit</Button>
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<Trash2 size={14} />}
                            aria-label={`Delete ${record.organization_name}`}
                            onClick={() => setDeleting(record)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </>
    ) : (
      <>
        <AppToolbar
          searchPlaceholder="Filter requests by organization or contact"
          actions={
            <Button icon={<Building2 size={16}/>} onClick={() => setSubmittingNewRequest(true)}>
              Submit New Request
            </Button>
          }
        />
        <section className="panel table-panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Organization Name</th>
                  <th>Type</th>
                  <th>Contact Person</th>
                  <th>Contact Email</th>
                  <th>Phone</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loadingRequests ? (
                  <tr><td colSpan={8}>Loading requests…</td></tr>
                ) : requests.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: "center", padding: "30px", color: "var(--text-muted)" }}>No organization requests recorded.</td></tr>
                ) : (
                  requests.map((req) => (
                    <tr key={req.request_id} data-clickable="true" onClick={() => setReviewingRequest(req)}>
                      <td><strong>{req.organization_name}</strong></td>
                      <td>{req.organization_type.replaceAll("_", " ")}</td>
                      <td>{req.contact_name}</td>
                      <td>{req.contact_email}</td>
                      <td>{req.contact_phone || "—"}</td>
                      <td>{req.created_at ? new Date(req.created_at).toLocaleDateString() : "—"}</td>
                      <td><StatusBadge status={req.status}/></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="outline" onClick={() => setReviewingRequest(req)}>
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </>
    )}

    {/* Organization Edit / Create Modal */}
    <Modal open={editing !== undefined} onClose={() => setEditing(undefined)} title={`${editing ? "Edit" : "Create"} organization`} description="Organization records define tenant ownership and scope.">
      <form className="form-grid" onSubmit={submit}>
        <label className="field"><span>Name</span><input required value={form.organization_name} onChange={(event) => setForm({...form, organization_name:event.target.value})}/></label>
        <label className="field"><span>Type</span><select value={form.organization_type} onChange={(event) => setForm({...form, organization_type:event.target.value})}>{ORGANIZATION_TYPE_OPTIONS.map((opt)=><option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label>
        <label className="field"><span>Contact email</span><input type="email" value={form.contact_email} onChange={(event) => setForm({...form, contact_email:event.target.value})}/></label>
        <label className="field"><span>Contact number</span><input value={form.contact_number} onChange={(event) => setForm({...form, contact_number:event.target.value})}/></label>
        <label className="field field--wide"><span>Address</span><textarea value={form.address} onChange={(event) => setForm({...form, address:event.target.value})}/></label>
        {editing ? <label className="field"><span>Status</span><select value={form.status} onChange={(event) => setForm({...form, status:event.target.value as "active"|"inactive"})}><option value="active">active</option><option value="inactive">inactive</option></select></label> : null}
        <div className="modal-actions field--wide"><Button type="button" variant="ghost" onClick={() => setEditing(undefined)}>Cancel</Button><Button disabled={saving} type="submit">{saving ? "Saving…" : "Save"}</Button></div>
      </form>
    </Modal>

    {/* Organization Delete Confirmation Modal */}
    <ConfirmDeleteModal
      open={deleting !== null}
      onClose={() => setDeleting(null)}
      onConfirm={confirmDeleteOrganization}
      title="Delete organization"
      itemType="organization"
      itemName={deleting?.organization_name}
      warningMessage="This will soft-delete the organization and block workspace access for its members."
    />

    {/* Request Review Modal */}
    <Modal
      open={reviewingRequest !== null}
      onClose={() => { setReviewingRequest(null); setIsRejecting(false); setRejectReason(""); }}
      title={`Vetting Dossier: ${reviewingRequest?.organization_name ?? ""}`}
      description="Review the full institutional profile, survey intent, personnel roster, and compliance attestations before making a decision."
    >
      {reviewingRequest && (
        <div style={{ display: "grid", gap: "20px" }}>

          {/* ── Section 1: Institutional Profile ─────────────────────────── */}
          <section>
            <p style={{ margin: "0 0 10px", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
              § 1 — Institutional Profile
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 20px", background: "var(--surface-muted)", padding: "14px", borderRadius: "8px" }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Organization Name</small>
                <div style={{ fontWeight: 700, fontSize: "15px" }}>{reviewingRequest.organization_name}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Institution Type</small>
                <div style={{ fontWeight: 600, textTransform: "capitalize" }}>{reviewingRequest.organization_type.replaceAll("_", " ")}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Review Status</small>
                <div><StatusBadge status={reviewingRequest.status} /></div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Primary Contact</small>
                <div>{reviewingRequest.contact_name}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Contact Email</small>
                <div><a href={`mailto:${reviewingRequest.contact_email}`} style={{ color: "var(--accent-green, #16a34a)" }}>{reviewingRequest.contact_email}</a></div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Phone</small>
                <div>{reviewingRequest.contact_phone || "—"}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Address</small>
                <div>{reviewingRequest.address || "—"}</div>
              </div>
              {reviewingRequest.website_url && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Official Website</small>
                  <div><a href={reviewingRequest.website_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-green, #16a34a)", wordBreak: "break-all" }}>{reviewingRequest.website_url}</a></div>
                </div>
              )}
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Submitted</small>
                <div>{reviewingRequest.created_at ? new Date(reviewingRequest.created_at).toLocaleString() : "—"}</div>
              </div>
              {reviewingRequest.reviewed_at && (
                <div>
                  <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Reviewed At</small>
                  <div>{new Date(reviewingRequest.reviewed_at).toLocaleString()}</div>
                </div>
              )}
            </div>

            {reviewingRequest.institutional_background && (
              <div style={{ marginTop: "12px" }}>
                <small style={{ color: "var(--text-muted)", fontSize: "11px", fontWeight: 600 }}>Institutional Background</small>
                <div style={{ margin: "6px 0 0", padding: "12px 14px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "13px", lineHeight: "1.6" }}>
                  <MarkdownContent value={reviewingRequest.institutional_background} />
                </div>
              </div>
            )}
          </section>

          {/* ── Section 2: Survey Intent & Land Access ────────────────────── */}
          <section>
            <p style={{ margin: "0 0 10px", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
              § 2 — Survey Intent & Land Access
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 20px", background: "var(--surface-muted)", padding: "14px", borderRadius: "8px" }}>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Target Coastal Region</small>
                <div>{reviewingRequest.target_coastal_region || "—"}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Land / Site Access Type</small>
                <div style={{ textTransform: "capitalize" }}>{reviewingRequest.land_access_type?.replaceAll("_", " ") || "—"}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Estimated Site Area</small>
                <div>{reviewingRequest.target_site_area_hectares != null ? `${reviewingRequest.target_site_area_hectares} ha` : "—"}</div>
              </div>
              <div>
                <small style={{ color: "var(--text-muted)", fontSize: "11px" }}>Survey Frequency</small>
                <div style={{ textTransform: "capitalize" }}>{reviewingRequest.intended_survey_frequency?.replaceAll("_", " ") || "—"}</div>
              </div>
            </div>

            {(reviewingRequest.registration_reason || reviewingRequest.justification) && (
              <div style={{ marginTop: "12px" }}>
                <small style={{ color: "var(--text-muted)", fontSize: "11px", fontWeight: 600 }}>Research Justification & Registration Reason</small>
                <div style={{ margin: "6px 0 0", padding: "12px 14px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "8px", fontSize: "13px", lineHeight: "1.6" }}>
                  <MarkdownContent value={reviewingRequest.registration_reason || reviewingRequest.justification || "No justification provided."} />
                </div>
              </div>
            )}
          </section>

          {/* ── Section 3: Personnel Roster ───────────────────────────────── */}
          {reviewingRequest.personnel && reviewingRequest.personnel.length > 0 && (
            <section>
              <p style={{ margin: "0 0 10px", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
                § 3 — Designated Personnel ({reviewingRequest.personnel.length})
              </p>
              <div style={{ display: "grid", gap: "8px" }}>
                {reviewingRequest.personnel.map((person, idx) => (
                  <div key={idx} style={{ display: "grid", gridTemplateColumns: "160px 1fr 1fr", gap: "8px 16px", alignItems: "center", padding: "10px 14px", background: "var(--surface-muted)", borderRadius: "8px", border: "1px solid var(--border)" }}>
                    <div>
                      <span style={{ display: "inline-block", padding: "2px 8px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "4px", fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--text-muted)" }}>
                        {person.role.replaceAll("_", " ")}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: "13px" }}>{person.name}</div>
                    <div style={{ fontSize: "12px" }}>
                      <a href={`mailto:${person.email}`} style={{ color: "var(--accent-green, #16a34a)" }}>{person.email}</a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ── Section 4: Compliance Attestations ───────────────────────── */}
          <section>
            <p style={{ margin: "0 0 10px", fontSize: "11px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)" }}>
              § 4 — Compliance Attestations
            </p>
            <div style={{ display: "grid", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px", background: reviewingRequest.caap_compliance_acknowledged ? "rgba(22, 163, 74, 0.07)" : "var(--surface-muted)", border: `1px solid ${reviewingRequest.caap_compliance_acknowledged ? "rgba(22, 163, 74, 0.25)" : "var(--border)"}`, borderRadius: "8px" }}>
                <span style={{ fontSize: "16px" }}>{reviewingRequest.caap_compliance_acknowledged ? "✅" : "⬜"}</span>
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600 }}>CAAP & LGU Coastal Regulatory Acknowledgement</div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {reviewingRequest.caap_compliance_acknowledged ? "Acknowledged — organization commits to CAAP, LGU, and DENR compliance." : "Not acknowledged."}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 14px", background: reviewingRequest.data_sharing_agreed ? "rgba(22, 163, 74, 0.07)" : "var(--surface-muted)", border: `1px solid ${reviewingRequest.data_sharing_agreed ? "rgba(22, 163, 74, 0.25)" : "var(--border)"}`, borderRadius: "8px" }}>
                <span style={{ fontSize: "16px" }}>{reviewingRequest.data_sharing_agreed ? "✅" : "⬜"}</span>
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600 }}>MangroScan Data Sharing & Research Use Agreement</div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {reviewingRequest.data_sharing_agreed ? "Agreed — organization consents to anonymized data aggregation for DENR & academic research." : "Not agreed."}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ── Rejection Reason (if any) ─────────────────────────────────── */}
          {reviewingRequest.status === "rejected" && reviewingRequest.rejection_reason && (
            <div style={{ padding: "12px 14px", background: "rgba(220, 38, 38, 0.08)", border: "1px solid rgba(220, 38, 38, 0.2)", borderRadius: "8px" }}>
              <strong style={{ color: "#ef4444", fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Rejection Reason</strong>
              <div style={{ marginTop: "6px" }}>
                <MarkdownContent value={reviewingRequest.rejection_reason} />
              </div>
            </div>
          )}

          {/* ── Decision Actions ──────────────────────────────────────────── */}
          {reviewingRequest.status === "pending" && (
            <>
              {isRejecting ? (
                <div style={{ display: "grid", gap: "10px", borderTop: "1px solid var(--border)", paddingTop: "14px" }}>
                  <label className="field field--wide" style={{ margin: 0 }}>
                    <span style={{ marginBottom: "6px", display: "block" }}>Reason for Rejection</span>
                    <RichTextEditor
                      ariaLabel="Rejection rationale"
                      placeholder="Specify rationale for rejecting this request (supports bold, lists, links)..."
                      value={rejectReason}
                      onChange={setRejectReason}
                      maxLength={20_000}
                      compact
                    />
                  </label>
                  <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                    <Button variant="ghost" onClick={() => setIsRejecting(false)}>Cancel</Button>
                    <Button variant="danger" disabled={saving} onClick={() => handleRejectRequest(reviewingRequest.request_id)}>
                      Confirm Rejection
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="modal-actions" style={{ borderTop: "1px solid var(--border)", paddingTop: "14px", display: "flex", justifyContent: "space-between" }}>
                  <Button variant="danger" onClick={() => setIsRejecting(true)}>Reject Request</Button>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <Button variant="ghost" onClick={() => setReviewingRequest(null)}>Close</Button>
                    <Button disabled={saving} onClick={() => handleApproveRequest(reviewingRequest.request_id)}>
                      {saving ? "Processing…" : "Approve & Create Tenant"}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}

          {reviewingRequest.status !== "pending" && (
            <div className="modal-actions">
              <Button variant="ghost" onClick={() => setReviewingRequest(null)}>Close</Button>
            </div>
          )}
        </div>
      )}
    </Modal>

    {/* Submit New Request Modal */}
    <Modal
      open={submittingNewRequest}
      onClose={() => setSubmittingNewRequest(false)}
      title="Submit Organization Onboarding Request"
      description="Submit credentials and mission intent for institutional access approval."
    >
      <form className="form-grid" onSubmit={handleSubmitNewRequest}>
        <label className="field"><span>Organization Name</span><input required value={newRequestForm.organization_name} onChange={(e) => setNewRequestForm({...newRequestForm, organization_name: e.target.value})}/></label>
        <label className="field"><span>Type</span><select value={newRequestForm.organization_type} onChange={(e) => setNewRequestForm({...newRequestForm, organization_type: e.target.value})}>{["school","lgu","denr","ngo","research_group"].map((value)=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select></label>
        <label className="field"><span>Primary Contact Name</span><input required value={newRequestForm.contact_name} onChange={(e) => setNewRequestForm({...newRequestForm, contact_name: e.target.value})}/></label>
        <label className="field"><span>Contact Email</span><input required type="email" value={newRequestForm.contact_email} onChange={(e) => setNewRequestForm({...newRequestForm, contact_email: e.target.value})}/></label>
        <label className="field"><span>Contact Phone</span><input value={newRequestForm.contact_phone} onChange={(e) => setNewRequestForm({...newRequestForm, contact_phone: e.target.value})}/></label>
        <label className="field"><span>Address / LGU Area</span><input value={newRequestForm.address} onChange={(e) => setNewRequestForm({...newRequestForm, address: e.target.value})}/></label>
        <label className="field field--wide">
          <span>Institutional Background & Mission Mandate</span>
          <RichTextEditor
            ariaLabel="Institutional background"
            placeholder="Describe organization background, conservation history, and prior research activities..."
            value={newRequestForm.institutional_background}
            onChange={(val) => setNewRequestForm({ ...newRequestForm, institutional_background: val })}
            maxLength={20_000}
          />
        </label>
        <label className="field field--wide">
          <span>Research & Conservation Justification</span>
          <RichTextEditor
            ariaLabel="Research and conservation justification"
            placeholder="Describe survey scope, coastal jurisdiction, research goals, and intended use..."
            value={newRequestForm.justification}
            onChange={(val) => setNewRequestForm({ ...newRequestForm, justification: val })}
            maxLength={20_000}
          />
        </label>
        <div className="modal-actions field--wide">
          <Button type="button" variant="ghost" onClick={() => setSubmittingNewRequest(false)}>Cancel</Button>
          <Button disabled={saving} type="submit">{saving ? "Submitting…" : "Submit Request"}</Button>
        </div>
      </form>
    </Modal>
  </div>;
}

function useAccessCatalog() {
  const [roles, setRoles] = useState<RoleResource[]>([]);
  const [permissions, setPermissions] = useState<PermissionResource[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => { void Promise.all([adminAccessApi.listRoles(), adminAccessApi.listPermissions()])
    .then(([nextRoles, nextPermissions]) => { setRoles(nextRoles); setPermissions(nextPermissions); setError(""); })
    .catch((failure) => setError(message(failure)))
    .finally(() => setLoading(false)); }, []);
  return { roles, permissions, error, loading };
}

export function RolesDirectoryPage() {
  const { roles, permissions, error, loading } = useAccessCatalog();
  const { showToast } = useApp();
  const [roleId, setRoleId] = useState("");
  const [assignedPermissions, setAssignedPermissions] = useState<PermissionResource[] | null>(null);
  const [editedPermissionIds, setEditedPermissionIds] = useState<Set<string>>(new Set());
  const [assignmentError, setAssignmentError] = useState("");
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [editingPermissions, setEditingPermissions] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const assignmentRequest = useRef(0);
  const selectedRole = useMemo(() => roles.find((role) => role.role_id === roleId), [roleId, roles]);
  const originalPermissionIds = useMemo(
    () => new Set((assignedPermissions ?? []).map((permission) => permission.permission_id)),
    [assignedPermissions],
  );
  const availablePermissions = useMemo(() => {
    const byId = new Map(permissions.map((permission) => [permission.permission_id, permission]));
    for (const permission of assignedPermissions ?? []) byId.set(permission.permission_id, permission);
    return [...byId.values()].sort((left, right) => left.permission_code.localeCompare(right.permission_code));
  }, [assignedPermissions, permissions]);
  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PermissionResource[]>();
    for (const permission of availablePermissions) {
      const group = permission.permission_code.split(".")[0]?.replaceAll("_", " ") || "other";
      groups.set(group, [...(groups.get(group) ?? []), permission]);
    }
    return [...groups.entries()];
  }, [availablePermissions]);
  const changes = useMemo(() => {
    const added = availablePermissions.filter((permission) =>
      editedPermissionIds.has(permission.permission_id) && !originalPermissionIds.has(permission.permission_id));
    const removed = availablePermissions.filter((permission) =>
      originalPermissionIds.has(permission.permission_id) && !editedPermissionIds.has(permission.permission_id));
    const unchanged = availablePermissions.filter((permission) =>
      originalPermissionIds.has(permission.permission_id) === editedPermissionIds.has(permission.permission_id));
    return { added, removed, unchanged };
  }, [availablePermissions, editedPermissionIds, originalPermissionIds]);
  const hasChanges = changes.added.length > 0 || changes.removed.length > 0;

  const loadAssignments = useCallback(async (nextRoleId: string) => {
    const request = ++assignmentRequest.current;
    setAssignmentLoading(true);
    setAssignmentError("");
    setAssignedPermissions(null);
    setEditingPermissions(false);
    setConfirming(false);
    try {
      const result = await adminAccessApi.getRolePermissions(nextRoleId);
      if (request !== assignmentRequest.current) return;
      setAssignedPermissions(result.permissions);
      setEditedPermissionIds(new Set(result.permissions.map((permission) => permission.permission_id)));
    } catch (failure) {
      if (request !== assignmentRequest.current) return;
      setAssignmentError(message(failure));
    } finally {
      if (request === assignmentRequest.current) setAssignmentLoading(false);
    }
  }, []);

  useEffect(() => {
    if (roleId) {
      void loadAssignments(roleId);
      return;
    }
    assignmentRequest.current += 1;
    setAssignedPermissions(null);
    setEditedPermissionIds(new Set());
    setAssignmentError("");
    setAssignmentLoading(false);
    setEditingPermissions(false);
    setConfirming(false);
  }, [loadAssignments, roleId]);

  const togglePermission = (permissionId: string) => {
    if (!editingPermissions) return;
    setEditedPermissionIds((current) => {
      const next = new Set(current);
      if (next.has(permissionId)) next.delete(permissionId);
      else next.add(permissionId);
      return next;
    });
  };

  const toggleGroup = (groupPermissions: PermissionResource[]) => {
    if (!editingPermissions) return;
    setEditedPermissionIds((current) => {
      const next = new Set(current);
      const allSelected = groupPermissions.every((permission) => next.has(permission.permission_id));
      for (const permission of groupPermissions) {
        if (allSelected) next.delete(permission.permission_id);
        else next.add(permission.permission_id);
      }
      return next;
    });
  };

  const cancelEditing = () => {
    setEditedPermissionIds(new Set(originalPermissionIds));
    setEditingPermissions(false);
    setConfirming(false);
    setAssignmentError("");
  };

  const savePermissions = async () => {
    if (!selectedRole || !hasChanges) return;
    setSaving(true);
    setAssignmentError("");
    try {
      await adminAccessApi.setRolePermissions(selectedRole.role_id, [...editedPermissionIds]);
      const confirmed = await adminAccessApi.getRolePermissions(selectedRole.role_id);
      setAssignedPermissions(confirmed.permissions);
      setEditedPermissionIds(new Set(confirmed.permissions.map((permission) => permission.permission_id)));
      setEditingPermissions(false);
      setConfirming(false);
      showToast(`Permissions for ${selectedRole.role_name} were updated and verified.`, "success");
    } catch (failure) {
      setAssignmentError(message(failure));
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  };

  return <div className="page">
    <PageHeader eyebrow="roles · role permissions" title="Roles and access profiles" description="Review current role assignments and deliberately update organization-scoped access." />
    {error ? <p className="error-message">{error}</p> : null}
    <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Role</th><th>Code</th><th>Scope</th><th>Description</th><th>Action</th></tr></thead><tbody>
      {loading ? <tr><td colSpan={5}><LoadingState compact label="Loading roles and permissions" rows={4}/></td></tr> : roles.length ? roles.map((role)=><tr key={role.role_id}><td>{role.role_name}</td><td>{role.role_code}</td><td>{role.is_system_role?"System":"Organization"}</td><td>{role.description||"—"}</td><td><Button aria-label={`Review ${role.role_name}`} disabled={saving} size="sm" variant="outline" onClick={() => setRoleId(role.role_id)}>Review</Button></td></tr>) : <tr><td colSpan={5}>No roles are available.</td></tr>}
    </tbody></table></div></section>

    <section className="panel"><div className="panel__header"><div><span className="eyebrow">RBAC-05 · RBAC-04</span><h3>Role permission assignments</h3></div>{assignedPermissions && selectedRole && !selectedRole.is_system_role ? <div className="section-actions">{editingPermissions ? <><Button disabled={saving} onClick={cancelEditing} size="sm" variant="ghost">Cancel</Button><Button disabled={!hasChanges || saving} onClick={() => setConfirming(true)} size="sm">Review changes</Button></> : <Button icon={<Pencil size={15}/>} onClick={() => setEditingPermissions(true)} size="sm" variant="outline">Edit permissions</Button>}</div> : null}</div>
      <label className="field role-permission-selector"><span>Role</span><select disabled={saving} value={roleId} onChange={(event)=>setRoleId(event.target.value)}><option value="">Select role</option>{roles.map((role)=><option key={role.role_id} value={role.role_id}>{role.role_name}</option>)}</select></label>

      <div className="permissions-container">
        {!roleId ? (
          <div className="permissions-empty-state">
            <div className="empty-state-icon">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="40" height="40" rx="8" fill="currentColor" opacity="0.1"/>
                <path d="M13 15a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2V15z" stroke="currentColor" strokeWidth="1.5" fill="none"/>
                <path d="M18 20h4M18 24h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </div>
            <h3>No role selected</h3>
            <p>Select a role to load its complete server-confirmed permission assignment set.</p>
          </div>
        ) : assignmentLoading ? <div className="permission-groups permission-groups--loading" aria-label={`Loading permissions for ${selectedRole?.role_name ?? "selected role"}`} role="status">
          {Array.from({ length: 4 }, (_, index) => <section className="permission-category-card permission-category-card--loading" key={index} aria-hidden="true"><span/><span/><span/><span/></section>)}
          <span className="permission-groups__loading-label"><span className="button__spinner" aria-hidden="true"/>Loading current permissions for {selectedRole?.role_name}…</span>
        </div>
          : assignmentError ? <div className="permissions-load-error" role="alert"><div><h3>Permissions could not be loaded</h3><p>{assignmentError}</p></div><Button onClick={() => void loadAssignments(roleId)} size="sm" variant="outline">Try again</Button></div>
          : assignedPermissions ? <>
            <div className="role-permission-status" role="status">
              <ShieldCheck aria-hidden="true" size={18}/>
              <span><strong>{editedPermissionIds.size}</strong> of {availablePermissions.length} permissions {editingPermissions ? "selected in this draft" : "currently assigned"}.</span>
            </div>
            {selectedRole?.is_system_role ? <div className="permissions-readonly-note"><ShieldCheck aria-hidden="true" size={18}/><div><h3>System role is read only</h3><p>Current assignments are visible, but the system protects default roles from permission replacement. Create or select an organization role to make changes.</p></div></div> : null}
            <div className="permission-groups" aria-label={`Permissions for ${selectedRole?.role_name}`}>
              {permissionGroups.map(([group, groupPermissions]) => {
                const selectedCount = groupPermissions.filter((permission) => editedPermissionIds.has(permission.permission_id)).length;
                const allSelected = selectedCount === groupPermissions.length;
                return <section className="permission-category-card" key={group}>
                  <header className="permission-category-header">
                    {editingPermissions ? <label className="category-select"><input aria-label={`Toggle all ${group} permissions`} checked={allSelected} onChange={() => toggleGroup(groupPermissions)} type="checkbox"/><span className="category-name">{group}</span></label> : <span className="category-name">{group}</span>}
                    <span className="category-badge">{selectedCount} / {groupPermissions.length}</span>
                  </header>
                  <div className="permission-items">
                    {groupPermissions.map((permission) => <label className="permission-item" key={permission.permission_id}>
                      <input aria-label={permission.permission_code} checked={editedPermissionIds.has(permission.permission_id)} disabled={!editingPermissions} onChange={() => togglePermission(permission.permission_id)} type="checkbox"/>
                      <span><span className="permission-code">{permission.permission_code}</span><span className="permission-name">{permission.permission_name}{permission.description ? ` · ${permission.description}` : ""}</span></span>
                    </label>)}
                  </div>
                </section>;
              })}
            </div>
          </> : null}
      </div>
    </section>
    <Modal description="Review the complete permission replacement before confirming changes." onClose={() => { if (!saving) setConfirming(false); }} open={confirming} size="lg" title={`Update permissions for ${selectedRole?.role_name ?? "role"}?`}>
      <div className="permission-change-summary">
        <section><h3>Added</h3>{changes.added.length ? <ul>{changes.added.map((permission) => <li key={permission.permission_id}><strong>{permission.permission_name}</strong><code>{permission.permission_code}</code></li>)}</ul> : <p>No permissions added.</p>}</section>
        <section><h3>Removed</h3>{changes.removed.length ? <ul>{changes.removed.map((permission) => <li key={permission.permission_id}><strong>{permission.permission_name}</strong><code>{permission.permission_code}</code></li>)}</ul> : <p>No permissions removed.</p>}</section>
        <p className="permission-unchanged-count"><strong>{changes.unchanged.length}</strong> permission{changes.unchanged.length === 1 ? "" : "s"} unchanged</p>
        {assignmentError ? <p className="error-message" role="alert">{assignmentError}</p> : null}
        <div className="modal-actions"><Button disabled={saving} onClick={() => setConfirming(false)} type="button" variant="ghost">Cancel</Button><Button loading={saving} onClick={() => void savePermissions()} type="button">Confirm changes</Button></div>
      </div>
    </Modal>
  </div>;
}

export function PermissionsDirectoryPage() {
  const { permissions, error, loading } = useAccessCatalog();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const filtered = permissions.filter((p) =>
    `${p.permission_code} ${p.permission_name} ${p.description ?? ""}`.toLowerCase().includes(query.toLowerCase())
  );
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  return <div className="page">
    <PageHeader eyebrow="Access control" title="Permission catalog" description="Read-only permission definitions catalog and authorization hierarchy." />
    <AppToolbar
      onSearchChange={(value) => { setQuery(value); setPage(1); }}
      searchPlaceholder="Search permissions by code or name"
      searchValue={query}
    />
    {error ? <p className="error-message">{error}</p> : null}
    <section className="panel table-panel">
      <div className="table-scroll"><table><thead><tr><th>Code</th><th>Name</th><th>Description</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={3}><LoadingState compact label="Loading permission catalog" rows={5}/></td></tr> : visible.length ? visible.map((permission)=><tr key={permission.permission_id}><td>{permission.permission_code}</td><td>{permission.permission_name}</td><td>{permission.description||"—"}</td></tr>) : <tr><td colSpan={3}>No permissions match.</td></tr>}
      </tbody></table></div>
      <TablePagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
    </section>
  </div>;
}
