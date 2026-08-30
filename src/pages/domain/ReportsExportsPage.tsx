import { Download, FileOutput, FileText, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { governanceApi, type ExportedFileResource, type ReportResource, type ReportSourceSummary } from "../../api/governance";
import { Button } from "../../components/common/Button";
import { EmptyState } from "../../components/common/EmptyState";
import { LoadingState } from "../../components/common/LoadingState";
import { PageHeader } from "../../components/common/PageHeader";
import { MarkdownContent, RichTextEditor } from "../../components/common/RichTextEditor";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";

type ReportType = ReportResource["report_type"];
const keyFor = (reportId: string, action: string) => `web-${reportId}-${action}-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`.slice(0, 100);
const metric = (value: string | null, percentage = false) => value === null ? "Not evaluated" : percentage ? `${(Number(value) * 100).toFixed(1)}%` : Number(value).toFixed(2);

export function ReportsExportsPage() {
  const { missions, showToast } = useApp();
  const { profile } = useAuth();
  const permissions = profile?.permissions ?? [];
  const [reports, setReports] = useState<ReportResource[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<{ report: ReportResource; source_summary: ReportSourceSummary } | null>(null);
  const [exports, setExports] = useState<ExportedFileResource[]>([]);
  const [loading, setLoading] = useState(true);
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
  const canDownload = permissions.includes("exports.download");
  const selectedMission = useMemo(() => missions.find((item) => item.id === missionId), [missionId, missions]);

  const loadList = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const items = await governanceApi.listReports({ per_page: 100, page: 1 });
      setReports(items);
      setSelectedId((current) => current && items.some((item) => item.report_id === current) ? current : items[0]?.report_id ?? "");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Reports are unavailable."); }
    finally { setLoading(false); }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) { setDetail(null); setExports([]); return; }
    setBusy("detail"); setError("");
    try {
      const [nextDetail, nextExports] = await Promise.all([governanceApi.getReport(id), canDownload ? governanceApi.listExportedFiles({ report_id: id, page: 1 }) : Promise.resolve([])]);
      setDetail(nextDetail); setExports(nextExports);
      setTitle(nextDetail.report.report_title); setType(nextDetail.report.report_type); setAudience(nextDetail.report.audience ?? ""); setSummary(nextDetail.report.summary ?? ""); setInterpretation(nextDetail.report.interpretation ?? ""); setLimitations(nextDetail.report.limitations ?? ""); setRecommendations(nextDetail.report.recommendations ?? "");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Report detail is unavailable."); }
    finally { setBusy(""); }
  }, [canDownload]);

  useEffect(() => { void loadList(); }, [loadList]);
  useEffect(() => { void loadDetail(selectedId); }, [loadDetail, selectedId]);

  const refresh = async () => { await loadList(); if (selectedId) await loadDetail(selectedId); };
  const openCreate = () => { setMissionId(""); setTitle(""); setType("monitoring_summary"); setAudience(""); setSummary(""); setInterpretation(""); setLimitations(""); setRecommendations(""); setCreateOpen(true); };
  const closeCreate = () => { setCreateOpen(false); if (selectedId) void loadDetail(selectedId); };
  const createDraft = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedMission?.siteId) { setError("Select a mission with a current survey site."); return; }
    setBusy("create"); setError("");
    try {
      const created = await governanceApi.createReport({ mission_id: selectedMission.id, site_id: selectedMission.siteId, report_title: title.trim(), report_type: type, audience: audience.trim() || null, summary: summary.trim() || null });
      setCreateOpen(false); setSelectedId(created.report_id); await loadList(); showToast("Report draft created from canonical mission evidence.");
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
    try { const job = await governanceApi.generateReport(detail.report.report_id, { format: "PDF", options: { page_size: "a4", orientation: "portrait", include_source_summary: true } }, keyFor(detail.report.report_id, "pdf")); setNotice(`PDF generation queued as job ${job.job_id}. Refresh after the report worker completes.`); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "PDF generation could not be queued."); }
    finally { setBusy(""); }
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
    try { const issued = await governanceApi.downloadExport(item.export_file_id); window.open(issued.url, "_blank", "noopener,noreferrer"); setNotice(`Temporary download issued until ${new Date(issued.expires_at).toLocaleString()}.`); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "The temporary download could not be issued."); }
    finally { setBusy(""); }
  };

  const report = detail?.report;
  return <div className="page reports-workflow-page">
    <PageHeader eyebrow="Reports · Laravel API" title="Evidence reports" description="Author mission-scoped reports, verify their source evidence, generate private artifacts, and retrieve audited exports." actions={<div className="flex flex-wrap gap-2"><Button disabled={loading} icon={<RefreshCw size={16}/>} onClick={() => void refresh()} variant="outline">Refresh</Button>{canCreate ? <Button icon={<Plus size={16}/>} onClick={openCreate}>New draft</Button> : null}</div>}/>
    {error ? <section className="enterprise-error" role="alert"><div><strong>Report workflow needs attention</strong><p>{error}</p></div></section> : null}
    {notice ? <section className="enterprise-success" role="status">{notice}</section> : null}
    {createOpen ? <section className="panel"><div className="panel__header"><div><h2>Prepare report draft</h2><p>The selected mission determines the site and canonical source lineage.</p></div></div><form className="form-grid" onSubmit={createDraft}>
      <div className="form-group"><label htmlFor="report-mission">Mission</label><select id="report-mission" onChange={(event) => setMissionId(event.target.value)} required value={missionId}><option value="">Select mission</option>{missions.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.title}</option>)}</select></div>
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
        </div><div className="modal-actions">{canCreate && report.report_status === "draft" ? <><Button loading={busy === "update"} onClick={() => void updateDraft()}>Save draft</Button><Button loading={busy === "archive"} onClick={() => void archive()} variant="outline">Archive</Button></> : null}{canGenerate && report.report_status === "draft" ? <Button loading={busy === "generate"} onClick={() => void generatePdf()} variant="success">Generate PDF</Button> : null}{canApprove && report.report_status === "generated" ? <><Button loading={busy === "approved"} onClick={() => void decide("approved")} variant="success">Approve</Button><Button loading={busy === "rejected"} onClick={() => void decide("rejected")} variant="danger">Reject to draft</Button></> : null}</div>
      </section>
      <section className="panel table-panel"><div className="panel__header"><div><h2>Export registry</h2><p>Completed private artifacts with audited temporary retrieval.</p></div><FileOutput size={18}/></div>
        {canExport ? <div className="toolbar"><div className="form-group"><label htmlFor="export-format">Canonical result format</label><select id="export-format" onChange={(event) => setExportFormat(event.target.value as ExportedFileResource["export_type"])} value={exportFormat}><option value="csv">CSV</option><option value="xlsx">XLSX</option><option value="geojson">GeoJSON</option><option value="kml">KML</option></select></div><Button loading={busy === "export"} onClick={() => void queueExport()}>Queue export</Button></div> : null}
        <div className="table-scroll"><table><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Exported</th><th>Retrieval</th></tr></thead><tbody>{exports.map((item) => <tr key={item.export_file_id}><td><strong>{item.file_name}</strong></td><td>{item.export_type.toUpperCase()}</td><td>{(item.file_size_bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB</td><td>{new Date(item.exported_at).toLocaleString()}</td><td>{canDownload ? <Button icon={<Download size={15}/>} loading={busy === item.export_file_id} onClick={() => void download(item)} size="sm" variant="outline">Download</Button> : "Permission required"}</td></tr>)}{!exports.length ? <tr><td colSpan={5}><EmptyState compact description={canDownload ? "Queue an export, then refresh after the worker completes." : "Export metadata requires exports.download permission."} title="No downloadable exports"/></td></tr> : null}</tbody></table></div>
      </section>
    </> : null}
  </div>;
}
