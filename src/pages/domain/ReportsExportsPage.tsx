import {
  Download,
  Eye,
  FileArchive,
  FileText,
  Plus,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { StatusBadge } from "../../components/common/StatusBadge";
import { DataCompletenessBadge } from "../../components/reports/DataCompletenessBadge";
import { ReportPreviewModal } from "../../components/reports/ReportPreviewModal";
import { ReportWizardModal } from "../../components/reports/ReportWizardModal";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { exportedFilesService } from "../../services/exportedFilesService";
import type {
  ExportedFileRecord,
  Report,
} from "../../types";
import {
  exportAnnotationCsv,
  exportAnnotationGeoJson,
  exportCocoAnnotations,
  exportYoloAnnotations,
} from "../../utils/annotationExports";
import { processAndExportReportFile } from "../../utils/reportExporters";
import { canManageReports } from "./shared";

type ReportTab =
  | "all"
  | "draft"
  | "ready"
  | "generated"
  | "approved";

type ReportExportFormat =
  | "PDF"
  | "CSV"
  | "XLSX"
  | "GeoJSON"
  | "KML";

type AnnotationExportFormat =
  | "coco"
  | "yolo"
  | "csv"
  | "geojson";

const DEFAULT_REPORT_FORMATS: ReportExportFormat[] = [
  "PDF",
  "CSV",
  "XLSX",
  "GeoJSON",
  "KML",
];

const REPORT_TABS: Array<{
  id: ReportTab;
  label: string;
}> = [
  { id: "all", label: "All reports" },
  { id: "draft", label: "Drafts" },
  { id: "ready", label: "Ready" },
  { id: "generated", label: "Generated" },
  { id: "approved", label: "Approved" },
];

function formatFileSize(bytes?: number | null) {
  if (!bytes) return "Not available";

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function MetricCard({
  label,
  value,
  description,
  tone,
}: {
  label: string;
  value: number | string;
  description: string;
  tone: "neutral" | "emerald" | "sky" | "amber";
}) {
  const toneClasses = {
    neutral:
      "border-slate-200 bg-white",
    emerald:
      "border-emerald-200/80 bg-emerald-50/60",
    sky:
      "border-sky-200/80 bg-sky-50/60",
    amber:
      "border-amber-200/80 bg-amber-50/60",
  };

  return (
    <article
      className={[
        "rounded-2xl border p-5 shadow-sm",
        toneClasses[tone],
      ].join(" ")}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
        {label}
      </p>

      <strong className="mt-3 block text-3xl font-semibold tracking-tight text-slate-950">
        {value}
      </strong>

      <p className="mt-1 text-sm leading-5 text-slate-600">
        {description}
      </p>
    </article>
  );
}

function EmptyReports({
  canCreate,
  onCreate,
}: {
  canCreate: boolean;
  onCreate: () => void;
}) {
  return (
    <section className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
        <FileText aria-hidden="true" size={24} />
      </div>

      <h2 className="mt-4 text-lg font-semibold text-slate-950">
        No reports match this filter
      </h2>

      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
        Change the selected status or prepare a new
        monitoring report.
      </p>

      {canCreate ? (
        <div className="mt-6">
          <Button
            icon={<Plus size={16} />}
            onClick={onCreate}
          >
            Prepare report
          </Button>
        </div>
      ) : null}
    </section>
  );
}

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

  const [wizardOpen, setWizardOpen] =
    useState(false);

  const [previewReport, setPreviewReport] =
    useState<Report | null>(null);

  const [activeTab, setActiveTab] =
    useState<ReportTab>("all");

  const [exportingKey, setExportingKey] =
    useState("");

  const speciesStats = useMemo(() => {
    const total = treeObservations.length || 1;

    return speciesReferences.map((species) => {
      const count = treeObservations.filter(
        (tree) =>
          tree.finalSpecies ===
          species.scientificName,
      ).length;

      return {
        scientificName: species.scientificName,
        localName: species.localName,
        count,
        percent: Math.round(
          (count / total) * 100,
        ),
      };
    });
  }, [speciesReferences, treeObservations]);

  const reportCounts = useMemo(
    () => ({
      all: reports.length,
      draft: reports.filter(
        (report) => report.status === "draft",
      ).length,
      ready: reports.filter(
        (report) =>
          report.status ===
          "ready_for_generation",
      ).length,
      generated: reports.filter(
        (report) =>
          report.status === "generated",
      ).length,
      approved: reports.filter(
        (report) => report.status === "approved",
      ).length,
    }),
    [reports],
  );

  const filteredReports = useMemo(
    () =>
      reports.filter((report) => {
        if (activeTab === "draft") {
          return report.status === "draft";
        }

        if (activeTab === "ready") {
          return (
            report.status ===
            "ready_for_generation"
          );
        }

        if (activeTab === "generated") {
          return report.status === "generated";
        }

        if (activeTab === "approved") {
          return report.status === "approved";
        }

        return true;
      }),
    [activeTab, reports],
  );

  const avgCompleteness =
    reports.length > 0
      ? Math.round(
          reports.reduce(
            (accumulator, report) =>
              accumulator +
              (report.completenessScore ?? 100),
            0,
          ) / reports.length,
        )
      : 100;

  const handleExportFormat = async (
    report: Report,
    format: ReportExportFormat,
  ) => {
    const operationKey = `${report.id}:${format}`;

    setExportingKey(operationKey);

    try {
      const targetSite = surveySites.find(
        (site) =>
          site.id === report.siteId ||
          site.name === report.siteName,
      );

      const targetMission = missions.find(
        (mission) =>
          mission.id === report.missionId ||
          mission.code === report.missionCode,
      );

      const { record } =
        await processAndExportReportFile(
          format,
          report,
          targetSite,
          targetMission,
          flightSessions.filter(
            (flight) =>
              !targetMission ||
              flight.missionCode ===
                targetMission.code,
          ),
          treeObservations.filter(
            (tree) =>
              !targetMission ||
              tree.missionCode ===
                targetMission.code,
          ),
          speciesStats,
          validationSessions.filter(
            (session) =>
              !targetMission ||
              session.missionCode ===
                targetMission.code,
          ),
          profile?.id,
        );

      addExportedFileRecord(record);

      updateReport({
        ...report,
        status: "generated",
        generatedAt: new Date()
          .toISOString()
          .slice(0, 10),
      });

      showToast(
        `${format} export generated for "${report.title}".`,
        "success",
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown error";

      showToast(
        `Export failed: ${message}`,
        "error",
      );
    } finally {
      setExportingKey("");
    }
  };

  const handleSignedDownload = async (
    file: ExportedFileRecord,
  ) => {
    try {
      const signedUrl =
        await exportedFilesService.getSignedUrl(
          file.storagePath,
        );

      if (!signedUrl) {
        showToast(
          "Could not retrieve the signed download URL.",
          "error",
        );

        return;
      }

      const link = document.createElement("a");

      link.href = signedUrl;
      link.download = file.fileName;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showToast(
        `Downloading ${file.fileName}.`,
        "success",
      );
    } catch {
      showToast(
        "Download request failed.",
        "error",
      );
    }
  };

  const exportAnnotations = (
    format: AnnotationExportFormat,
  ) => {
    const project =
      annotationProjects.find(
        (candidate) =>
          candidate.status === "active",
      ) ?? annotationProjects[0];

    if (!project) {
      showToast(
        "Create an annotation project before exporting training labels.",
        "error",
      );

      return;
    }

    const items = annotationItems.filter(
      (item) => item.projectId === project.id,
    );

    const itemIds = new Set(
      items.map((item) => item.id),
    );

    const objects = annotationObjects.filter(
      (object) => itemIds.has(object.itemId),
    );

    const result =
      format === "coco"
        ? exportCocoAnnotations({
            project,
            items,
            objects,
          })
        : format === "yolo"
          ? exportYoloAnnotations({
              project,
              items,
              objects,
            })
          : format === "geojson"
            ? exportAnnotationGeoJson({
                project,
                items,
                objects,
              })
            : exportAnnotationCsv({
                project,
                items,
                objects,
              });

    recordAnnotationExport({
      projectId: project.id,
      ...result,
    });

    showToast(
      `Annotation dataset exported as ${format.toUpperCase()}.`,
      "success",
    );
  };

  return (
    <div className="min-h-full bg-slate-50/70">
      <div className="mx-auto max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <PageHeader
          actions={
            canCreate ? (
              <Button
                icon={<Plus size={17} />}
                onClick={() =>
                  setWizardOpen(true)
                }
              >
                Prepare report
              </Button>
            ) : undefined
          }
          description="Prepare monitoring reports, validation summaries, spatial datasets, and authenticated export files."
          eyebrow="Monitoring reports"
          title="Reports and exports"
        />

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            description="Monitoring and validation reports"
            label="Total reports"
            tone="neutral"
            value={reports.length}
          />

          <MetricCard
            description="Average completeness score"
            label="Data completeness"
            tone="emerald"
            value={`${avgCompleteness}%`}
          />

          <MetricCard
            description="Files stored in the export registry"
            label="Exported files"
            tone="sky"
            value={exportedFiles.length}
          />

          <MetricCard
            description="Reports awaiting generation"
            label="Draft reports"
            tone="amber"
            value={reportCounts.draft}
          />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <nav
              aria-label="Report status"
              className="flex max-w-full gap-2 overflow-x-auto pb-1"
            >
              {REPORT_TABS.map((tab) => {
                const active =
                  activeTab === tab.id;

                return (
                  <button
                    aria-current={
                      active ? "page" : undefined
                    }
                    className={[
                      "inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2",
                      "text-sm font-semibold transition",
                      "focus:outline-none focus:ring-4 focus:ring-emerald-100",
                      active
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-transparent bg-white text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900",
                    ].join(" ")}
                    key={tab.id}
                    onClick={() =>
                      setActiveTab(tab.id)
                    }
                    type="button"
                  >
                    {tab.label}

                    <span
                      className={[
                        "rounded-full px-2 py-0.5 text-xs",
                        active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600",
                      ].join(" ")}
                    >
                      {reportCounts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Training labels
              </span>

              <Button
                onClick={() =>
                  exportAnnotations("coco")
                }
                size="sm"
                variant="outline"
              >
                COCO
              </Button>

              <Button
                onClick={() =>
                  exportAnnotations("yolo")
                }
                size="sm"
                variant="outline"
              >
                YOLO
              </Button>

              <Button
                onClick={() =>
                  exportAnnotations("csv")
                }
                size="sm"
                variant="outline"
              >
                CSV
              </Button>

              <Button
                onClick={() =>
                  exportAnnotations("geojson")
                }
                size="sm"
                variant="outline"
              >
                GeoJSON
              </Button>
            </div>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          {filteredReports.map((report) => {
            const targetSite = surveySites.find(
              (site) =>
                site.id === report.siteId ||
                site.name === report.siteName,
            );

            const targetMission = missions.find(
              (mission) =>
                mission.id === report.missionId ||
                mission.code ===
                  report.missionCode,
            );

            const formats =
              (report.formats ??
                DEFAULT_REPORT_FORMATS) as ReportExportFormat[];

            return (
              <article
                className={[
                  "flex min-w-0 flex-col rounded-2xl border border-slate-200",
                  "bg-white shadow-sm transition",
                  "hover:border-emerald-200 hover:shadow-md",
                ].join(" ")}
                key={report.id}
              >
                <div className="flex-1 p-5 sm:p-6">
                  <header className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                        {report.type}
                      </p>

                      <h2 className="mt-2 text-lg font-semibold leading-7 text-slate-950">
                        {report.title}
                      </h2>
                    </div>

                    <StatusBadge
                      status={report.status}
                    />
                  </header>

                  <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Mission
                      </dt>

                      <dd className="mt-1 text-sm font-semibold text-slate-900">
                        {report.missionCode ||
                          targetMission?.code ||
                          "Not assigned"}
                      </dd>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Survey site
                      </dt>

                      <dd className="mt-1 truncate text-sm font-semibold text-slate-900">
                        {targetSite?.name ||
                          report.siteName ||
                          "Not assigned"}
                      </dd>
                    </div>
                  </dl>

                  {report.audience ? (
                    <div className="mt-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Intended audience
                      </p>

                      <p className="mt-1 text-sm leading-6 text-slate-700">
                        {report.audience}
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-5">
                    <DataCompletenessBadge
                      checks={
                        report.completenessDetails
                      }
                      score={
                        report.completenessScore
                      }
                      showDetails={false}
                    />
                  </div>
                </div>

                <footer className="border-t border-slate-200 bg-slate-50/60 px-5 py-4 sm:px-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <Button
                      icon={<Eye size={15} />}
                      onClick={() =>
                        setPreviewReport(report)
                      }
                      size="sm"
                      variant="outline"
                    >
                      Preview
                    </Button>

                    <div className="flex flex-wrap items-center gap-2">
                      {formats.map((format) => (
                        <Button
                          key={format}
                          loading={
                            exportingKey ===
                            `${report.id}:${format}`
                          }
                          onClick={() =>
                            void handleExportFormat(
                              report,
                              format,
                            )
                          }
                          size="sm"
                          variant={
                            format === "PDF"
                              ? "primary"
                              : "ghost"
                          }
                        >
                          {format}
                        </Button>
                      ))}

                      {canCreate ? (
                        <button
                          aria-label={`Archive ${report.title}`}
                          className={[
                            "inline-flex h-9 w-9 items-center justify-center rounded-lg",
                            "text-slate-400 transition",
                            "hover:bg-red-50 hover:text-red-600",
                            "focus:outline-none focus:ring-4 focus:ring-red-100",
                          ].join(" ")}
                          onClick={() =>
                            deleteReport(report.id)
                          }
                          title="Archive report"
                          type="button"
                        >
                          <Trash2
                            aria-hidden="true"
                            size={15}
                          />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </footer>
              </article>
            );
          })}

          {!filteredReports.length ? (
            <EmptyReports
              canCreate={canCreate}
              onCreate={() => setWizardOpen(true)}
            />
          ) : null}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-col gap-3 border-b border-slate-200 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                Export history
              </p>

              <h2 className="mt-1 text-lg font-semibold text-slate-950">
                Exported files
              </h2>

              <p className="mt-1 text-sm text-slate-600">
                Authenticated files generated from
                monitoring reports.
              </p>
            </div>

            <span className="text-sm font-medium text-slate-500">
              {exportedFiles.length}{" "}
              {exportedFiles.length === 1
                ? "record"
                : "records"}
            </span>
          </header>

          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left">
              <thead className="bg-slate-50">
                <tr className="border-b border-slate-200">
                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    File
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Format
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Report
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Size
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Exported by
                  </th>

                  <th className="px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Date
                  </th>

                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {exportedFiles.map((file) => (
                  <tr
                    className="transition hover:bg-slate-50/70"
                    key={file.id}
                  >
                    <td className="max-w-xs px-5 py-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                          <FileArchive
                            aria-hidden="true"
                            size={17}
                          />
                        </div>

                        <div className="min-w-0">
                          <strong
                            className="block truncate text-sm font-semibold text-slate-900"
                            title={file.fileName}
                          >
                            {file.fileName}
                          </strong>

                          <span className="mt-0.5 block truncate font-mono text-[11px] text-slate-400">
                            {file.id}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4">
                      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {file.exportType}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-700">
                      {file.reportId ||
                        "Direct export"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                      {formatFileSize(
                        file.fileSizeBytes,
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-700">
                      {file.exportedByName ||
                        file.exportedBy ||
                        "System"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                      {formatDateTime(
                        file.exportedAt,
                      )}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <Button
                        icon={
                          <Download size={14} />
                        }
                        onClick={() =>
                          void handleSignedDownload(
                            file,
                          )
                        }
                        size="sm"
                        variant="ghost"
                      >
                        Download
                      </Button>
                    </td>
                  </tr>
                ))}

                {!exportedFiles.length ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="px-6 py-12 text-center">
                        <FileText
                          aria-hidden="true"
                          className="mx-auto text-slate-400"
                          size={28}
                        />

                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          No exported files
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          Generate an export from a
                          report to create an audit
                          record.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <ReportWizardModal
          annotationItems={undefined}
          annotationObjects={undefined}
          flightSessions={flightSessions}
          missions={missions}
          onClose={() => setWizardOpen(false)}
          onSubmit={(newReport) => {
            const reportObject: Report = {
              id: `RPT-${Date.now()
                .toString()
                .slice(-6)}`,
              title:
                newReport.title ||
                "Monitoring Report",
              type:
                newReport.type ||
                "Mission Monitoring Report",
              audience:
                newReport.audience ||
                "Prepared for LGU and DENR review",
              siteId: newReport.siteId,
              siteName: newReport.siteName,
              missionId: newReport.missionId,
              missionCode:
                newReport.missionCode,
              flightIds:
                newReport.flightIds || [],
              interpretation:
                newReport.interpretation,
              limitations:
                newReport.limitations,
              recommendations:
                newReport.recommendations,
              status:
                newReport.status || "draft",
              completenessScore:
                newReport.completenessScore ??
                100,
              completenessDetails:
                newReport.completenessDetails ||
                [],
              generatedAt: new Date()
                .toISOString()
                .slice(0, 10),
              formats:
                newReport.formats ||
                DEFAULT_REPORT_FORMATS,
            };

            addReport(reportObject);

            showToast(
              `Report "${reportObject.title}" prepared.`,
              "success",
            );
          }}
          open={wizardOpen}
          surveySites={surveySites}
          treeObservations={treeObservations}
          validationSessions={validationSessions}
        />

        <ReportPreviewModal
          flights={flightSessions.filter(
            (flight) =>
              !previewReport?.missionCode ||
              flight.missionCode ===
                previewReport.missionCode,
          )}
          mission={missions.find(
            (mission) =>
              mission.id ===
                previewReport?.missionId ||
              mission.code ===
                previewReport?.missionCode,
          )}
          onClose={() => setPreviewReport(null)}
          onExport={(format) => {
            if (previewReport) {
              void handleExportFormat(
                previewReport,
                format,
              );
            }
          }}
          open={Boolean(previewReport)}
          report={previewReport}
          site={surveySites.find(
            (site) =>
              site.id === previewReport?.siteId ||
              site.name ===
                previewReport?.siteName,
          )}
          trees={treeObservations.filter(
            (tree) =>
              !previewReport?.missionCode ||
              tree.missionCode ===
                previewReport.missionCode,
          )}
        />
      </div>
    </div>
  );
}