import { Download, FileOutput, FileSpreadsheet, FileText, MapPin, Plus, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  downloadReportCsvFile,
  downloadReportPdfFile,
  governanceApi,
  type ExportedFileResource,
  type ReportResource,
} from "../../api/governance";
import { normalizeStorageUrl } from "../../api/media";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { MarkdownContent, RichTextEditor } from "../../components/common/RichTextEditor";
import { StatusBadge } from "../../components/common/StatusBadge";
import { SpatialWorkspaceMap, type SpatialLayer } from "../../components/maps/SpatialWorkspaceMap";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";

import { useExportedFiles, useMissions, useReport, useReportPreview, useReports } from "../../hooks/queries";

type ReportType = ReportResource["report_type"];
const keyFor = (reportId: string, action: string) => `web-${reportId}-${action}-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`.slice(0, 100);
const metric = (value: string | null, percentage = false) => value === null ? "Not evaluated" : percentage ? `${(Number(value) * 100).toFixed(1)}%` : Number(value).toFixed(2);

export function ReportsExportsPage() {
  const { showToast } = useApp();
  const { profile } = useAuth();
  const permissions = profile?.permissions ?? [];

  const { data: missionsList = [] } = useMissions({ per_page: 100 });
  const { data: reports = [], isLoading: reportsLoading, error: reportsQueryError, refetch: refetchReports } = useReports();
  const [selectedId, setSelectedId] = useState("");
  const activeId = selectedId || (reports[0]?.report_id ?? "");

  const { data: detail = null, isLoading: detailLoading, error: detailQueryError, refetch: refetchDetail } = useReport(activeId);
  const { data: preview = null, isLoading: previewLoading, refetch: refetchPreview } = useReportPreview(activeId, Boolean(activeId));
  const canDownload = permissions.includes("exports.download");
  const { data: exports = [], refetch: refetchExports } = useExportedFiles(activeId, canDownload);

  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [missionId, setMissionId] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ReportType>("monitoring_summary");
  const [audience, setAudience] = useState("");
  const [summary, setSummary] = useState("");
  const [interpretation, setInterpretation] = useState("");
  const [limitations, setLimitations] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [exportFormat, setExportFormat] = useState<ExportedFileResource["export_type"]>("csv");

  const canCreate = permissions.includes("reports.create");
  const canGenerate = permissions.includes("reports.generate");
  const canApprove = permissions.includes("reports.approve");
  const canExport = permissions.includes("results.export") && canGenerate;

  const selectedMission = useMemo(() => {
    return missionsList.find((item) => (item.mission_id ?? (item as unknown as { id: string }).id) === missionId);
  }, [missionId, missionsList]);

  // Sync draft form fields when detail changes
  useEffect(() => {
    if (detail) {
      setTitle(detail.report.report_title);
      setType(detail.report.report_type);
      setAudience(detail.report.audience ?? "");
      setSummary(detail.report.summary ?? "");
      setInterpretation(detail.report.interpretation ?? "");
      setLimitations(detail.report.limitations ?? "");
      setRecommendations(detail.report.recommendations ?? "");
    }
  }, [detail]);

  const loading = reportsLoading || (detailLoading && !detail);
  const combinedError = error || (reportsQueryError instanceof Error ? reportsQueryError.message : "") || (detailQueryError instanceof Error ? detailQueryError.message : "");

  const refresh = async () => {
    await refetchReports();
    if (activeId) {
      await Promise.all([
        refetchDetail(),
        refetchPreview(),
        ...(canDownload ? [refetchExports()] : []),
      ]);
    }
  };
  const openCreate = () => { setMissionId(""); setTitle(""); setType("monitoring_summary"); setAudience(""); setSummary(""); setInterpretation(""); setLimitations(""); setRecommendations(""); setCreateOpen(true); };
  const closeCreate = () => { setCreateOpen(false); };
  const createDraft = async (event: FormEvent) => {
    event.preventDefault();
    const siteId = selectedMission?.site_id ?? (selectedMission as unknown as { siteId?: string })?.siteId;
    const targetMissionId = selectedMission?.mission_id ?? (selectedMission as unknown as { id?: string })?.id;
    if (!siteId || !targetMissionId) { setError("Select a mission with a current survey site."); return; }
    setBusy("create"); setError("");
    try {
      const created = await governanceApi.createReport({ mission_id: targetMissionId, site_id: siteId, report_title: title.trim(), report_type: type, audience: audience.trim() || null, summary: summary.trim() || null });
      setCreateOpen(false); setSelectedId(created.report_id); await refresh(); showToast("Report draft created from canonical mission evidence.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The report draft could not be created."); }
    finally { setBusy(""); }
  };
  const updateDraft = async () => {
    if (!detail) return;
    setBusy("update"); setError("");
    try {
      await governanceApi.updateReport(detail.report.report_id, { report_title: title.trim(), report_type: type, audience: audience.trim() || null, summary: summary.trim() || null, interpretation: interpretation.trim() || null, limitations: limitations.trim() || null, recommendations: recommendations.trim() || null });
      await refresh(); showToast("Report draft updated.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The report could not be updated."); }
    finally { setBusy(""); }
  };
  const generatePdf = async () => {
    if (!detail) return;
    setBusy("generate"); setError("");
    try {
      const job = await governanceApi.generateReport(detail.report.report_id, { format: "PDF", options: { page_size: "a4", orientation: "portrait", include_source_summary: true } }, keyFor(detail.report.report_id, "pdf"));
      await refresh();
      setNotice(`Report PDF generated (job ${job.job_id}). You can preview the sections below or download the PDF.`);
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : "PDF generation could not be queued."); }
    finally { setBusy(""); }
  };
  const downloadPdf = async () => {
    if (!detail) return;
    setBusy("download-pdf"); setError("");
    try {
      const fileName = await downloadReportPdfFile(detail.report.report_id, `${detail.source_summary.mission.mission_code}-report.pdf`);
      showToast(`Downloaded ${fileName}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The report PDF could not be downloaded.");
    } finally {
      setBusy("");
    }
  };
  const exportCsv = async (includeComparison = false) => {
    if (!detail) return;
    setBusy(includeComparison ? "export-csv-audit" : "export-csv");
    setError("");
    try {
      const suffix = includeComparison ? "detections-ai-vs-manual.csv" : "detections.csv";
      const fileName = await downloadReportCsvFile(
        detail.report.report_id,
        `${detail.source_summary.mission.mission_code}-${suffix}`,
        includeComparison,
      );
      showToast(`Exported CSV file ${fileName}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The CSV export could not be generated.");
    } finally {
      setBusy("");
    }
  };
  const decide = async (decision: "approved" | "rejected") => {
    if (!detail) return;
    const notes = window.prompt(`${decision === "approved" ? "Approval" : "Rejection"} notes (optional)`) ?? "";
    setBusy(decision); setError("");
    try { await governanceApi.approveReport(detail.report.report_id, { decision, notes: notes.trim() || null }); await refresh(); showToast(`Report ${decision}.`); }
    catch (failure) { setError(failure instanceof Error ? failure.message : `The report could not be ${decision}.`); }
    finally { setBusy(""); }
  };
  const archive = async () => {
    if (!detail) return;
    setBusy("archive"); setError("");
    try { await governanceApi.updateReport(detail.report.report_id, { report_status: "archived" }); await refresh(); showToast("Report draft archived."); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The report could not be archived."); }
    finally { setBusy(""); }
  };
  const queueExport = async () => {
    if (!detail) return;
    setBusy("export"); setError("");
    try { const job = await governanceApi.createExport(detail.report.report_id, { format: exportFormat }, keyFor(detail.report.report_id, exportFormat)); setNotice(`${exportFormat.toUpperCase()} export queued as job ${job.job_id}. Refresh the registry after the worker completes.`); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The export could not be queued."); }
    finally { setBusy(""); }
  };
  const download = async (item: ExportedFileResource) => {
    setBusy(item.export_file_id); setError("");
    try {
      const issued = await governanceApi.downloadExport(item.export_file_id);
      const targetUrl = normalizeStorageUrl(issued.url);
      window.open(targetUrl, "_blank", "noopener,noreferrer");
      setNotice(`Temporary download issued until ${new Date(issued.expires_at).toLocaleString()}.`);
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The temporary download could not be issued."); }
    finally { setBusy(""); }
  };

  const reportMapLayers: SpatialLayer[] = useMemo(() => {
    if (!preview?.map_geojson?.features?.length) return [];
    return [{
      id: "tree",
      label: "Survey detections",
      features: preview.map_geojson.features as SpatialLayer["features"],
      color: "#1b8d62",
      enabled: true,
    }];
  }, [preview]);

  const report = detail?.report;
  return <div className="page reports-workflow-page">
    <PageHeader eyebrow="Reports & Evidence" title="Evidence reports" description="Author mission-scoped reports, verify their source evidence, generate private artifacts, and retrieve audited exports." actions={<div className="flex flex-wrap gap-2"><Button disabled={loading} icon={<RefreshCw size={16}/>} onClick={() => void refresh()} variant="outline">Refresh</Button>{canCreate ? <Button icon={<Plus size={16}/>} onClick={openCreate}>New draft</Button> : null}</div>}/>
    {combinedError ? <section className="enterprise-error" role="alert"><div><strong>Report workflow needs attention</strong><p>{combinedError}</p></div></section> : null}
    {notice ? <section className="enterprise-success" role="status">{notice}</section> : null}
    {createOpen ? <section className="panel"><div className="panel__header"><div><h2>Prepare report draft</h2><p>The selected mission determines the site and canonical source lineage.</p></div></div><form className="form-grid" onSubmit={createDraft}>
      <div className="form-group"><label htmlFor="report-mission">Mission</label><select id="report-mission" onChange={(event) => setMissionId(event.target.value)} required value={missionId}><option value="">Select mission</option>{missionsList.map((item) => <option key={item.mission_id} value={item.mission_id}>{item.mission_code} · {item.mission_title}</option>)}</select></div>
      <div className="form-group"><label htmlFor="report-type">Report type</label><select id="report-type" onChange={(event) => setType(event.target.value as ReportType)} value={type}><option value="monitoring_summary">Monitoring summary</option><option value="validation_report">Validation report</option><option value="species_report">Species report</option></select></div>
      <div className="form-group form-group--full"><label htmlFor="report-title">Title</label><input id="report-title" maxLength={200} onChange={(event) => setTitle(event.target.value)} required value={title}/></div>
      <div className="form-group"><label htmlFor="report-audience">Audience</label><input id="report-audience" maxLength={2000} onChange={(event) => setAudience(event.target.value)} value={audience}/></div>
      <div className="form-group form-group--full"><label htmlFor="report-summary">Summary</label><RichTextEditor ariaLabel="Report summary" id="report-summary" maxLength={20_000} onChange={setSummary} placeholder="Summarize the mission evidence and principal findings…" value={summary}/></div>
      <div className="modal-actions form-group--full"><Button onClick={closeCreate} type="button" variant="outline">Cancel</Button><Button loading={busy === "create"} type="submit">Create draft</Button></div>
    </form></section> : null}
    {loading && !reports.length ? <LoadingState label="Loading report records" rows={5}/> : null}
    <section className="dashboard-preview-grid">
      <article className="panel table-panel"><div className="panel__header"><div><h2>Report registry</h2><p>{reports.length} tenant-visible records</p></div><FileText size={18}/></div><div className="table-scroll"><table><thead><tr><th>Report</th><th>Type</th><th>Status</th><th>Updated</th></tr></thead><tbody>
        {reports.map((item) => <tr key={item.report_id}><td><button className="table-link" onClick={() => setSelectedId(item.report_id)} type="button"><strong>{item.report_title}</strong></button></td><td>{item.report_type.replaceAll("_", " ")}</td><td><StatusBadge status={item.report_status}/></td><td>{new Date(item.updated_at).toLocaleString()}</td></tr>)}
        {!loading && !reports.length ? <tr><td colSpan={4}><EmptyState compact description="Create a mission-scoped draft to begin the report workflow." icon={FileText} title="No reports yet"/></td></tr> : null}
      </tbody></table></div></article>
      <article className="panel"><div className="panel__header"><div><h2>Canonical source summary</h2><p>Live evidence used to assess generation readiness.</p></div></div>
        {busy === "detail" && !detail ? <LoadingState compact label="Loading report evidence" rows={4}/> : detail ? <dl className="resource-summary-list"><div><dt>Mission</dt><dd>{detail.source_summary.mission.mission_code}</dd></div><div><dt>Trees</dt><dd>{detail.source_summary.trees.total}</dd></div><div><dt>Validated</dt><dd>{detail.source_summary.trees.validated}</dd></div><div><dt>Ground truth</dt><dd>{detail.source_summary.validation.ground_truth_records}</dd></div><div><dt>Species accuracy</dt><dd>{metric(detail.source_summary.accuracy.species_accuracy, true)}</dd></div><div><dt>Height RMSE</dt><dd>{metric(detail.source_summary.accuracy.height_rmse)}</dd></div></dl> : <EmptyState compact description="Select a report to inspect its source evidence." title="No report selected"/>}
      </article>
    </section>
    {report ? <>
      <section className="panel"><div className="panel__header"><div><h2>{report.report_title}</h2><p>{report.report_type.replaceAll("_", " ")} · {detail.source_summary.site.site_name}</p></div><StatusBadge status={report.report_status}/></div>
        <div className="form-grid"><div className="form-group form-group--full"><label htmlFor="edit-title">Report title</label><input disabled={!canCreate || report.report_status !== "draft"} id="edit-title" maxLength={200} onChange={(event) => setTitle(event.target.value)} value={title}/></div>
          <div className="form-group"><label htmlFor="edit-type">Type</label><select disabled={!canCreate || report.report_status !== "draft"} id="edit-type" onChange={(event) => setType(event.target.value as ReportType)} value={type}><option value="monitoring_summary">Monitoring summary</option><option value="validation_report">Validation report</option><option value="species_report">Species report</option></select></div><div className="form-group"><label htmlFor="edit-audience">Audience</label><input disabled={!canCreate || report.report_status !== "draft"} id="edit-audience" onChange={(event) => setAudience(event.target.value)} value={audience}/></div>
          {[
            { label: "Summary", value: summary, setter: setSummary, placeholder: "Summarize the mission evidence and principal findings…" },
            { label: "Interpretation", value: interpretation, setter: setInterpretation, placeholder: "Interpret the ecological meaning of the observed evidence…" },
            { label: "Limitations", value: limitations, setter: setLimitations, placeholder: "Record sampling, model, or field limitations…" },
            { label: "Recommendations", value: recommendations, setter: setRecommendations, placeholder: "Set out evidence-backed next actions…" },
          ].map(({ label, value, setter, placeholder }) => {
            const id = `edit-${label.toLowerCase()}`;
            const editable = canCreate && report.report_status === "draft";
            return <div className="form-group form-group--full" key={label}><label htmlFor={editable ? id : undefined}>{label}</label>{editable
              ? <RichTextEditor ariaLabel={`Report ${label.toLowerCase()}`} id={id} maxLength={20_000} onChange={setter} placeholder={placeholder} value={value}/>
              : <MarkdownContent emptyText={`No ${label.toLowerCase()} recorded.`} value={value}/>}</div>;
          })}
        </div><div className="modal-actions">{canCreate && report.report_status === "draft" ? <><Button loading={busy === "update"} onClick={() => void updateDraft()}>Save draft</Button><Button loading={busy === "archive"} onClick={() => void archive()} variant="outline">Archive</Button></> : null}{canGenerate && report.report_status === "draft" ? <Button loading={busy === "generate"} onClick={() => void generatePdf()} variant="success">Generate PDF</Button> : null}<Button icon={<Download size={15}/>} loading={busy === "download-pdf"} onClick={() => void downloadPdf()} variant="outline">Download PDF</Button>{canExport ? <><Button icon={<FileSpreadsheet size={15}/>} loading={busy === "export-csv"} onClick={() => void exportCsv(false)} variant="outline">Export CSV</Button><Button icon={<FileSpreadsheet size={15}/>} loading={busy === "export-csv-audit"} onClick={() => void exportCsv(true)} variant="outline">Export CSV (AI vs Manual)</Button></> : null}{canApprove && report.report_status === "generated" ? <><Button loading={busy === "approved"} onClick={() => void decide("approved")} variant="success">Approve</Button><Button loading={busy === "rejected"} onClick={() => void decide("rejected")} variant="danger">Reject to draft</Button></> : null}</div>
      </section>
      <section className="panel" data-testid="report-preview-section">
        <div className="panel__header">
          <div>
            <h2>Report preview &amp; verification evidence</h2>
            <p>{preview ? `Generated on ${new Date(preview.generated_at).toLocaleString()} · Status: ${preview.has_generated_pdf ? "PDF archived" : "Live draft preview"}` : "Structured preview matching the generated PDF and CSV export."}</p>
          </div>
          <FileText size={18}/>
        </div>
        {previewLoading && !preview ? <LoadingState compact label="Building mission report preview" rows={5}/> : preview ? (
          <div className="report-preview-stack" style={{ display: "grid", gap: "1.25rem" }}>
            <dl className="resource-summary-list" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem" }}>
              <div><dt>Mission name</dt><dd>{preview.mission.mission_title || "Not available"}</dd></div>
              <div><dt>Mission ID</dt><dd>{preview.mission.mission_code || preview.mission.mission_id}</dd></div>
              <div><dt>Location</dt><dd>{preview.mission.location || "Not available"}</dd></div>
              <div><dt>Survey date</dt><dd>{preview.mission.survey_date ? new Date(preview.mission.survey_date).toLocaleDateString() : "Not available"}</dd></div>
              <div><dt>Total detections</dt><dd>{preview.totals.total_detections}</dd></div>
              <div><dt>Verification breakdown</dt><dd>{preview.totals.manually_verified} Manually verified · {preview.totals.ai_generated} AI-generated{preview.totals.rejected_count ? ` (${preview.totals.rejected_count} Rejected excluded)` : ""}</dd></div>
            </dl>

            <div className="dashboard-preview-grid">
              <div>
                <h3 style={{ marginBottom: "0.5rem" }}>Classification breakdown</h3>
                <div className="table-scroll">
                  <table>
                    <thead><tr><th>Category / Species</th><th>Detections</th></tr></thead>
                    <tbody>
                      {preview.totals.species_breakdown.map((entry) => (
                        <tr key={entry.species}><td>{entry.species}</td><td>{entry.count}</td></tr>
                      ))}
                      <tr><td><strong>Total</strong></td><td><strong>{preview.totals.total_detections}</strong></td></tr>
                    </tbody>
                  </table>
                </div>
                <h3 style={{ margin: "1rem 0 0.5rem" }}>Field validation notes</h3>
                {preview.field_notes.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: "1.2rem", display: "grid", gap: "0.35rem" }}>
                    {preview.field_notes.map((note, idx) => <li key={`${idx}-${note.slice(0, 20)}`}>{note}</li>)}
                  </ul>
                ) : <p className="muted">Not available</p>}
              </div>

              <div>
                <h3 style={{ marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}><MapPin size={15}/> Detection spatial map</h3>
                {reportMapLayers.length > 0 ? (
                  <div style={{ height: 280, borderRadius: "var(--radius-md)", overflow: "hidden", border: "1px solid var(--border)" }}>
                    <SpatialWorkspaceMap layers={reportMapLayers} />
                  </div>
                ) : (
                  <EmptyState compact description="Georeferenced GPS coordinates: Not available for this mission." icon={MapPin} title="No map coordinates"/>
                )}
              </div>
            </div>

            <div>
              <h3 style={{ marginBottom: "0.5rem" }}>Detection log ({preview.detections.length})</h3>
              <div className="table-scroll" style={{ maxHeight: 340 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Mission ID</th>
                      <th>Image</th>
                      <th>Detection ID</th>
                      <th>AI Category (Conf.)</th>
                      <th>Verified Category</th>
                      <th>Verification Status</th>
                      <th>Reviewed By / Date</th>
                      <th>Latitude</th>
                      <th>Longitude</th>
                      <th>Age Estimate</th>
                      <th>Notes / Rejection</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.detections.map((det) => (
                      <tr key={det.tree_observation_id}>
                        <td>{det.mission_code}</td>
                        <td>{det.image_name ?? "Not available"}</td>
                        <td>{det.tree_code ?? det.tree_observation_id}</td>
                        <td>
                          {det.ai_category ?? det.category}
                          <small className="table-subtext">
                            {(det.ai_confidence ?? det.confidence) !== null
                              ? `${((det.ai_confidence ?? det.confidence)! * 100).toFixed(1)}%`
                              : "N/A"}
                          </small>
                        </td>
                        <td>{det.verified_category ?? (det.validation_status_raw !== "unvalidated" ? det.category : "Pending manual review")}</td>
                        <td>
                          <span className={`status-badge status-badge--${det.verification_status === "Manually verified" ? "validated" : det.requires_manual_verification || det.verification_status === "AI-generated - Unverified" ? "watch" : "pending"}`}>
                            {det.verification_status_detailed ?? det.verification_status}
                          </span>
                        </td>
                        <td>
                          {det.verified_by_name ?? "Not reviewed"}
                          {det.verified_at ? <small className="table-subtext">{new Date(det.verified_at).toLocaleDateString()}</small> : null}
                        </td>
                        <td>{det.latitude !== null ? det.latitude.toFixed(6) : "Not available"}</td>
                        <td>{det.longitude !== null ? det.longitude.toFixed(6) : "Not available"}</td>
                        <td>{det.age_estimate_years !== null ? `${det.age_estimate_years} yrs` : "Not available"}</td>
                        <td style={{ whiteSpace: "pre-wrap", minWidth: 160 }}>{det.rejection_reason ?? det.notes ?? "Not available"}</td>
                      </tr>
                    ))}
                    {preview.detections.length === 0 ? <tr><td colSpan={11}>No active detections recorded for this mission.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="panel" style={{ background: "var(--surface-subtle, rgba(16, 185, 129, 0.04))", padding: "0.9rem 1rem" }}>
              <h3 style={{ margin: "0 0 0.35rem" }}>Limitations and Confidence</h3>
              <p style={{ margin: 0 }}>{preview.limitations}</p>
              <p className="muted" style={{ margin: "0.4rem 0 0", fontSize: "0.82rem" }}>
                Generated: {new Date(preview.generated_at).toLocaleString()} ({preview.generated_at})
              </p>
            </div>
          </div>
        ) : <EmptyState compact description="Select a report above to load its mission report preview." title="Preview unavailable"/>}
      </section>
      <section className="panel table-panel"><div className="panel__header"><div><h2>Export registry</h2><p>Completed private artifacts with audited temporary retrieval.</p></div><FileOutput size={18}/></div>
        {canExport ? <div className="toolbar"><div className="form-group"><label htmlFor="export-format">Canonical result format</label><select id="export-format" onChange={(event) => setExportFormat(event.target.value as ExportedFileResource["export_type"])} value={exportFormat}><option value="csv">CSV</option><option value="xlsx">XLSX</option><option value="geojson">GeoJSON</option><option value="kml">KML</option></select></div><Button loading={busy === "export"} onClick={() => void queueExport()}>Queue export</Button></div> : null}
        <div className="table-scroll"><table><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Exported</th><th>Retrieval</th></tr></thead><tbody>{exports.map((item) => <tr key={item.export_file_id}><td><strong>{item.file_name}</strong></td><td>{item.export_type.toUpperCase()}</td><td>{(item.file_size_bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB</td><td>{new Date(item.exported_at).toLocaleString()}</td><td>{canDownload ? <Button icon={<Download size={15}/>} loading={busy === item.export_file_id} onClick={() => void download(item)} size="sm" variant="outline">Download</Button> : "Permission required"}</td></tr>)}{!exports.length ? <tr><td colSpan={5}><EmptyState compact description={canDownload ? "Queue an export, then refresh after the worker completes." : "Export metadata requires exports.download permission."} title="No downloadable exports"/></td></tr> : null}</tbody></table></div>
      </section>
    </> : null}
  </div>;
}
