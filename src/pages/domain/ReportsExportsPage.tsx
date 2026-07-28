import { useState } from "react";
import {
  Download,
  Plus,
  FileText,
  Eye,
  Trash2,
  Tag,
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import type { Report, ExportedFileRecord } from "../../types";
import { canManageReports } from "./shared";
import { PageHeader } from "../../components/common/PageHeader";
import { Button } from "../../components/common/Button";
import { StatusBadge } from "../../components/common/StatusBadge";
import { DataCompletenessBadge } from "../../components/reports/DataCompletenessBadge";
import { ReportWizardModal } from "../../components/reports/ReportWizardModal";
import { ReportPreviewModal } from "../../components/reports/ReportPreviewModal";
import { processAndExportReportFile } from "../../utils/reportExporters";
import { exportedFilesService } from "../../services/exportedFilesService";
import {
  exportAnnotationCsv,
  exportAnnotationGeoJson,
  exportCocoAnnotations,
  exportYoloAnnotations,
} from "../../utils/annotationExports";

export function ReportsExportsPage() {
  const {
    showToast,
    reports,
    exportedFiles,
    missions,
    surveySites,
    flightSessions,
    treeObservations,
    speciesReferences,
    validationSessions,
    annotationProjects,
    annotationItems,
    annotationObjects,
    recordAnnotationExport,
    addReport,
    updateReport,
    deleteReport,
    addExportedFileRecord,
  } = useApp();
  const { profile } = useAuth();
  const canCreate = canManageReports(profile?.role);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [previewReport, setPreviewReport] = useState<Report | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "draft" | "ready" | "generated" | "approved">("all");

  const speciesStats = speciesReferences.map((species) => {
    const total = treeObservations.length || 1;
    const count = treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length;
    return {
      scientificName: species.scientificName,
      localName: species.localName,
      count,
      percent: Math.round((count / total) * 100),
    };
  });

  const filteredReports = reports.filter((r) => {
    if (activeTab === "draft") return r.status === "draft";
    if (activeTab === "ready") return r.status === "ready_for_generation";
    if (activeTab === "generated") return r.status === "generated";
    if (activeTab === "approved") return r.status === "approved";
    return true;
  });

  const avgCompleteness = reports.length > 0
    ? Math.round(reports.reduce((acc, r) => acc + (r.completenessScore ?? 100), 0) / reports.length)
    : 100;

  const handleExportFormat = async (report: Report, format: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML") => {
    try {
      const targetSite = surveySites.find((s) => s.id === report.siteId || s.name === report.siteName);
      const targetMission = missions.find((m) => m.id === report.missionId || m.code === report.missionCode);

      const { record } = await processAndExportReportFile(
        format,
        report,
        targetSite,
        targetMission,
        flightSessions.filter((f) => !targetMission || f.missionCode === targetMission.code),
        treeObservations.filter((t) => !targetMission || t.missionCode === targetMission.code),
        speciesStats,
        validationSessions.filter((v) => !targetMission || v.missionCode === targetMission.code),
        profile?.id,
      );

      addExportedFileRecord(record);
      updateReport({ ...report, status: "generated", generatedAt: new Date().toISOString().slice(0, 10) });
      showToast(`${format} export generated for "${report.title}".`, "success");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      showToast(`Export failed: ${message}`, "error");
    }
  };

  const handleSignedDownload = async (file: ExportedFileRecord) => {
    try {
      const signedUrl = await exportedFilesService.getSignedUrl(file.storagePath);
      if (signedUrl) {
        const a = document.createElement("a");
        a.href = signedUrl;
        a.download = file.fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast(`Downloading ${file.fileName}...`);
      } else {
        showToast("Could not retrieve signed download URL.", "error");
      }
    } catch {
      showToast("Download request failed.", "error");
    }
  };

  const exportAnnotations = (format: "coco" | "yolo" | "csv" | "geojson") => {
    const project = annotationProjects.find((candidate) => candidate.status === "active") ?? annotationProjects[0];
    if (!project) {
      showToast("Create an annotation project before exporting training labels.", "error");
      return;
    }
    const items = annotationItems.filter((item) => item.projectId === project.id);
    const objects = annotationObjects.filter((object) => items.some((item) => item.id === object.itemId));
    const result =
      format === "coco"
        ? exportCocoAnnotations({ project, items, objects })
        : format === "yolo"
          ? exportYoloAnnotations({ project, items, objects })
          : format === "geojson"
            ? exportAnnotationGeoJson({ project, items, objects })
            : exportAnnotationCsv({ project, items, objects });
    recordAnnotationExport({ projectId: project.id, ...result });
    showToast(`Annotation dataset exported (${format.toUpperCase()}).`);
  };

  return (
    <div className="page space-y-6">
      <PageHeader
        actions={
          canCreate ? (
            <Button icon={<Plus size={17} />} onClick={() => setWizardOpen(true)}>
              Prepare Report
            </Button>
          ) : undefined
        }
        description="Prepare LGU/DENR-ready monitoring, ground-truth validation, canopy analysis, and dataset export packages."
        eyebrow="reports - exported_files - annotation_exports"
        title="Report Preparation & Export Workspace"
      />

      {/* Enterprise KPI Metric Cards */}
      <section className="enterprise-metric-grid">
        <article className="enterprise-metric-card">
          <span>Total Reports</span>
          <strong>{reports.length}</strong>
          <p className="text-slate-500">Prepared monitoring packages</p>
        </article>

        <article className="enterprise-metric-card">
          <span>Avg Data Quality</span>
          <strong className="text-emerald-700">{avgCompleteness}%</strong>
          <p className="text-slate-500">Audit & completeness score</p>
        </article>

        <article className="enterprise-metric-card">
          <span>Exported Files</span>
          <strong className="text-sky-700">{exportedFiles.length}</strong>
          <p className="text-slate-500">Authenticated storage records</p>
        </article>

        <article className="enterprise-metric-card">
          <span>Draft / Pending</span>
          <strong className="text-amber-700">{reports.filter((r) => r.status === "draft").length}</strong>
          <p className="text-slate-500">Awaiting generation</p>
        </article>
      </section>

      {/* Filter Tabs & Quick Action Toolbar */}
      <div className="panel p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
          {[
            { id: "all", label: "All Reports", count: reports.length },
            { id: "draft", label: "Drafts", count: reports.filter((r) => r.status === "draft").length },
            { id: "ready", label: "Ready", count: reports.filter((r) => r.status === "ready_for_generation").length },
            { id: "generated", label: "Generated", count: reports.filter((r) => r.status === "generated").length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as "all" | "draft" | "ready" | "generated")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 border ${
                activeTab === tab.id
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300 shadow-sm"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                activeTab === tab.id ? "bg-emerald-200/60 text-emerald-900" : "bg-slate-100 text-slate-600"
              }`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-semibold flex items-center gap-1">
            <Tag size={13} className="text-emerald-700" /> Training Labels:
          </span>
          <Button size="sm" variant="outline" onClick={() => exportAnnotations("coco")}>COCO</Button>
          <Button size="sm" variant="outline" onClick={() => exportAnnotations("yolo")}>YOLO</Button>
          <Button size="sm" variant="outline" onClick={() => exportAnnotations("geojson")}>GeoJSON</Button>
        </div>
      </div>

      {/* Report Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredReports.map((report) => {
          const targetSite = surveySites.find((s) => s.id === report.siteId || s.name === report.siteName);
          const targetMission = missions.find((m) => m.id === report.missionId || m.code === report.missionCode);

          return (
            <div
              key={report.id}
              className="panel p-5 flex flex-col justify-between space-y-4 hover:border-emerald-300 hover:shadow-md transition-all group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold tracking-wide uppercase">
                      {report.type}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors leading-snug">
                      {report.title}
                    </h4>
                  </div>
                  <StatusBadge status={report.status} />
                </div>

                <p className="text-xs text-slate-600">
                  Mission: <strong className="text-slate-900 font-semibold">{report.missionCode || targetMission?.code || "N/A"}</strong>
                  {targetSite ? ` · ${targetSite.name}` : ""}
                </p>

                <DataCompletenessBadge score={report.completenessScore} checks={report.completenessDetails} showDetails={false} />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Eye size={14} />}
                  onClick={() => setPreviewReport(report)}
                >
                  Preview
                </Button>

                <div className="flex items-center gap-1.5">
                  {(report.formats || ["PDF", "CSV", "XLSX", "GeoJSON", "KML"]).slice(0, 3).map((fmt) => (
                    <Button
                      key={fmt}
                      size="sm"
                      variant="ghost"
                      onClick={() => handleExportFormat(report, fmt as "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML")}
                    >
                      {fmt}
                    </Button>
                  ))}
                  {canCreate && (
                    <button
                      title="Archive report"
                      onClick={() => deleteReport(report.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors rounded hover:bg-rose-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredReports.length === 0 && (
          <div className="col-span-full panel p-12 text-center text-slate-500 space-y-3 border-dashed">
            <FileText className="w-12 h-12 text-slate-400 mx-auto" />
            <h4 className="text-base font-bold text-slate-800">No reports found for this filter.</h4>
            <p className="text-xs max-w-md mx-auto text-slate-500">
              Click <strong>Prepare Report</strong> to start the scientific report creation journey.
            </p>
            {canCreate && (
              <Button icon={<Plus size={15} />} onClick={() => setWizardOpen(true)}>
                Prepare Report
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Exported Files Registry & Audit History Table */}
      <section className="panel table-panel">
        <div className="panel__header flex items-center justify-between p-4 border-b border-slate-100">
          <div>
            <span className="section-kicker">Authenticated Audit Records</span>
            <h3>Exported Files Registry</h3>
          </div>
          <span className="text-xs text-slate-500 font-medium">{exportedFiles.length} record(s)</span>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>File Name</th>
                <th>Format</th>
                <th>Report ID</th>
                <th>File Size</th>
                <th>Exported By</th>
                <th>Export Timestamp</th>
                <th>Signed Download</th>
              </tr>
            </thead>
            <tbody>
              {exportedFiles.map((file) => (
                <tr key={file.id}>
                  <td>
                    <strong className="text-slate-900">{file.fileName}</strong>
                    <small className="table-subtext">{file.id}</small>
                  </td>
                  <td>
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-800 text-xs font-semibold border border-sky-200">
                      {file.exportType}
                    </span>
                  </td>
                  <td>
                    <code className="text-xs text-emerald-800 font-semibold">{file.reportId || "Direct Export"}</code>
                  </td>
                  <td>
                    {file.fileSizeBytes ? `${(file.fileSizeBytes / 1024).toFixed(1)} KB` : "N/A"}
                  </td>
                  <td>{file.exportedByName || file.exportedBy || "System"}</td>
                  <td>{new Date(file.exportedAt).toLocaleString()}</td>
                  <td>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Download size={14} />}
                      onClick={() => handleSignedDownload(file)}
                    >
                      Download
                    </Button>
                  </td>
                </tr>
              ))}

              {exportedFiles.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-6 text-slate-500">
                    No exported files recorded yet. Generate an export from a report card to create a storage audit record.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Report Preparation Wizard Modal */}
      <ReportWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        surveySites={surveySites}
        missions={missions}
        flightSessions={flightSessions}
        treeObservations={treeObservations}
        validationSessions={validationSessions}
        onSubmit={(newReport) => {
          const reportObj: Report = {
            id: `RPT-${Date.now().toString().slice(-6)}`,
            title: newReport.title || "Monitoring Report",
            type: newReport.type || "Mission Monitoring Report",
            audience: newReport.audience || "Prepared for LGU/DENR review",
            siteId: newReport.siteId,
            siteName: newReport.siteName,
            missionId: newReport.missionId,
            missionCode: newReport.missionCode,
            flightIds: newReport.flightIds || [],
            interpretation: newReport.interpretation,
            limitations: newReport.limitations,
            recommendations: newReport.recommendations,
            status: newReport.status || "draft",
            completenessScore: newReport.completenessScore ?? 100,
            completenessDetails: newReport.completenessDetails || [],
            generatedAt: new Date().toISOString().slice(0, 10),
            formats: newReport.formats || ["PDF", "CSV", "XLSX", "GeoJSON", "KML"],
          };
          addReport(reportObj);
          showToast(`Report "${reportObj.title}" prepared.`, "success");
        }}
      />

      {/* Report Live Interactive Preview Modal */}
      <ReportPreviewModal
        open={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        report={previewReport}
        site={surveySites.find((s) => s.id === previewReport?.siteId || s.name === previewReport?.siteName)}
        mission={missions.find((m) => m.id === previewReport?.missionId || m.code === previewReport?.missionCode)}
        flights={flightSessions.filter((f) => !previewReport?.missionCode || f.missionCode === previewReport.missionCode)}
        trees={treeObservations.filter((t) => !previewReport?.missionCode || t.missionCode === previewReport.missionCode)}
        onExport={(fmt) => {
          if (previewReport) handleExportFormat(previewReport, fmt);
        }}
      />
    </div>
  );
}
