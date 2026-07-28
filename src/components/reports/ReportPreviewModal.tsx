import {
  BarChart3,
  Download,
  FileText,
  Layers,
  MapPin,
  Plane,
  ShieldCheck,
  Trees,
} from "lucide-react";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type {
  FlightSession,
  Mission,
  Report,
  SurveySite,
  TreeObservation,
} from "../../types";
import { DataCompletenessBadge } from "./DataCompletenessBadge";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";

interface ReportPreviewModalProps {
  open: boolean;
  onClose: () => void;
  report: Report | null;
  site?: SurveySite | null;
  mission?: Mission | null;
  flights?: FlightSession[];
  trees?: TreeObservation[];
  onExport: (format: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML") => void;
}

const SPECIES_COLORS = [
  "#176B4D",
  "#2F7D5B",
  "#4F9A73",
  "#78B894",
  "#9BCBAB",
  "#BFDCCA",
  "#7B8F84",
];

function getMedian(values: number[]): number {
  if (values.length === 0) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function ReportPreviewModal({
  open,
  onClose,
  report,
  site,
  mission,
  flights = [],
  trees = [],
  onExport,
}: ReportPreviewModalProps) {
  if (!open || !report) return null;

  const speciesMap = new Map<string, number>();

  trees.forEach((tree) => {
    const species = tree.finalSpecies || "Unclassified";
    speciesMap.set(species, (speciesMap.get(species) || 0) + 1);
  });

  const speciesChartData = Array.from(speciesMap.entries())
    .map(([name, count]) => ({
      name,
      value: count,
    }))
    .sort((a, b) => b.value - a.value);

  const heightValues = trees
    .map((tree) => tree.finalHeight)
    .filter((height): height is number => typeof height === "number" && height > 0);

  const ageValues = trees
    .map((tree) => tree.estimatedAge)
    .filter((age): age is number => typeof age === "number" && age > 0);

  const averageHeight =
    heightValues.length > 0
      ? (
          heightValues.reduce((total, value) => total + value, 0) /
          heightValues.length
        ).toFixed(1)
      : "0.0";

  const medianAge = Math.round(getMedian(ageValues));
  const classifiedTrees = trees.filter((tree) => tree.finalSpecies).length;
  const classificationCoverage =
    trees.length > 0 ? Math.round((classifiedTrees / trees.length) * 100) : 0;

  const coordinates =
    site?.latitude && site?.longitude
      ? `${site.latitude.toFixed(4)}° N, ${site.longitude.toFixed(4)}° E`
      : "Coordinates not available";

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Report Preview: ${report.title}`}
      description="Review the mission-linked monitoring report before generating exports."
    >
      {/* No nested overflow container here. The shared Modal should own the only scrollbar. */}
      <div className="overflow-hidden rounded-2xl border border-[#D8E7DE] bg-white">
          {/* Report cover */}
          <section className="relative border-b border-[#D8E7DE] bg-[#176B4D] px-5 py-6 text-white sm:px-7">
            <div className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 opacity-[0.08]">
              <FileText className="h-32 w-32" />
            </div>

            <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {report.audience || "Prepared for LGU/DENR review"}
                </div>

                <h2 className="text-xl font-semibold leading-tight sm:text-2xl text-white">
                  {report.title}
                </h2>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-emerald-50/85">
                  <span>{report.type}</span>
                  <span className="hidden h-1 w-1 rounded-full bg-emerald-100/50 sm:inline-block" />
                  <span>
                    Report ID:{" "}
                    <code className="rounded bg-black/10 px-1.5 py-0.5 text-emerald-50">
                      {report.id}
                    </code>
                  </span>
                </div>
              </div>

              <div className="w-fit rounded-xl border border-white/20 bg-white/10 p-3 backdrop-blur-sm">
                <DataCompletenessBadge
                  score={report.completenessScore}
                  checks={report.completenessDetails}
                  showDetails={false}
                />
              </div>
            </div>
          </section>

          <div className="space-y-6 p-5 sm:p-6">
            {/* Completeness advisory */}
            {report.completenessDetails?.some((check) => !check.passed) && (
              <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="mb-3 flex items-start gap-3">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
                  <div>
                    <h3 className="text-sm font-semibold text-amber-950">
                      Data completeness advisory
                    </h3>
                    <p className="mt-1 text-sm text-amber-800">
                      Some report sections may be incomplete. Review the checks
                      below before generating a formal monitoring package.
                    </p>
                  </div>
                </div>

                <DataCompletenessBadge
                  score={report.completenessScore}
                  checks={report.completenessDetails}
                  showDetails
                />
              </section>
            )}

            {/* Context summary */}
            <section>
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#2F7D5B]">
                    Report context
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    Survey and mission overview
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <article className="rounded-xl border border-[#D8E7DE] bg-[#F4FAF6] p-4">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF5EF] text-[#176B4D]">
                    <MapPin className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Survey site
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {site?.name || "Unassigned site"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{coordinates}</p>
                </article>

                <article className="rounded-xl border border-[#D8E7DE] bg-[#F4FAF6] p-4">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF5EF] text-[#176B4D]">
                    <Layers className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Survey mission
                  </p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {mission?.title || "Unassigned mission"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Code:{" "}
                    <span className="font-medium text-[#176B4D]">
                      {mission?.code || "N/A"}
                    </span>
                  </p>
                </article>

                <article className="rounded-xl border border-[#D8E7DE] bg-[#F4FAF6] p-4">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF5EF] text-[#176B4D]">
                    <Plane className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Flight sessions
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">
                    {flights.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Linked to this report context
                  </p>
                </article>

                <article className="rounded-xl border border-[#D8E7DE] bg-[#F4FAF6] p-4">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF5EF] text-[#176B4D]">
                    <Trees className="h-4.5 w-4.5" />
                  </div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Trees observed
                  </p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">
                    {trees.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {classificationCoverage}% classified
                  </p>
                </article>
              </div>
            </section>

            {/* Key findings */}
            <section className="rounded-xl border border-[#D8E7DE] bg-[#F9FCFA] p-5">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EAF5EF] text-[#176B4D]">
                  <BarChart3 className="h-4.5 w-4.5" />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#2F7D5B]">
                    Key findings
                  </p>
                  <h3 className="text-base font-semibold text-slate-900">
                    Canopy and species summary
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl bg-[#F4FAF6] p-4">
                  <p className="text-xs text-slate-500">Observed trees</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {trees.length}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F4FAF6] p-4">
                  <p className="text-xs text-slate-500">Species represented</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {speciesChartData.length}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F4FAF6] p-4">
                  <p className="text-xs text-slate-500">Average canopy height</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {averageHeight}
                    <span className="ml-1 text-sm font-medium text-slate-500">m</span>
                  </p>
                </div>

                <div className="rounded-xl bg-[#F4FAF6] p-4">
                  <p className="text-xs text-slate-500">Median approximate age</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">
                    {medianAge}
                    <span className="ml-1 text-sm font-medium text-slate-500">
                      yrs
                    </span>
                  </p>
                </div>
              </div>
            </section>

            {/* Species analysis */}
            {speciesChartData.length > 0 && (
              <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(280px,0.95fr)]">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#2F7D5B]">
                    Species composition
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    Distribution of classified observations
                  </h3>
                  <p className="mt-2 max-w-2xl text-sm text-slate-500">
                    The chart summarizes final species labels recorded for the
                    selected site and mission.
                  </p>

                  <div className="mt-4 h-60 w-full rounded-xl border border-[#D8E7DE] bg-[#F9FCFA] p-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={speciesChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={2}
                        >
                          {speciesChartData.map((species, index) => (
                            <Cell
                              key={`${species.name}-${index}`}
                              fill={
                                SPECIES_COLORS[index % SPECIES_COLORS.length]
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#ffffff",
                            borderColor: "#D8E7DE",
                            borderRadius: "10px",
                            color: "#0F172A",
                            boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
                          }}
                        />
                        <Legend
                          verticalAlign="bottom"
                          iconType="circle"
                          wrapperStyle={{
                            color: "#475569",
                            fontSize: "12px",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-[#D8E7DE] bg-[#F9FCFA] p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Species breakdown
                    </h4>
                    <span className="rounded-full bg-[#EAF5EF] px-2.5 py-1 text-xs font-medium text-[#176B4D]">
                      {trees.length} observations
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {speciesChartData.map((species, index) => {
                      const percentage =
                        trees.length > 0
                          ? Math.round((species.value / trees.length) * 100)
                          : 0;

                      return (
                        <div
                          key={species.name}
                          className="rounded-lg border border-[#D8E7DE] bg-white p-3"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-3 w-3 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    SPECIES_COLORS[
                                      index % SPECIES_COLORS.length
                                    ],
                                }}
                              />
                              <span className="truncate text-sm font-medium italic text-slate-800">
                                {species.name}
                              </span>
                            </div>

                            <div className="shrink-0 text-right">
                              <p className="text-sm font-semibold text-[#176B4D]">
                                {species.value}
                              </p>
                              <p className="text-xs text-slate-500">
                                {percentage}%
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#EAF5EF]">
                            <div
                              className="h-full rounded-full bg-[#2F7D5B]"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* Interpretation */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <article className="rounded-xl border border-[#D8E7DE] bg-[#F9FCFA] p-5">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#2F7D5B]">
                  Environmental interpretation
                </p>
                <div className="mt-3 border-l-2 border-[#78B894] pl-4">
                  <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                    {report.interpretation ||
                      "No environmental interpretation has been added to this report."}
                  </p>
                </div>
              </article>

              <article className="rounded-xl border border-[#D8E7DE] bg-[#F9FCFA] p-5">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#2F7D5B]">
                  LGU / DENR recommendations
                </p>
                <div className="mt-3 border-l-2 border-[#78B894] pl-4">
                  <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                    {report.recommendations ||
                      "No management recommendations have been added to this report."}
                  </p>
                </div>
              </article>
            </section>

            {/* Export actions */}
            <section className="flex flex-col gap-4 border-t border-[#D8E7DE] pt-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <p className="text-sm font-medium text-slate-800">
                  Generate report files
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Each export creates an authenticated{" "}
                  <code className="rounded bg-[#EAF5EF] px-1.5 py-0.5 font-medium text-[#176B4D]">
                    exported_files
                  </code>{" "}
                  record for traceability.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(report.formats || [
                  "PDF",
                  "CSV",
                  "XLSX",
                  "GeoJSON",
                  "KML",
                ]).map((format) => (
                  <Button
                    key={format}
                    size="sm"
                    variant="secondary"
                    icon={<Download size={14} />}
                    onClick={() =>
                      onExport(
                        format as "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML",
                      )
                    }
                  >
                    Export {format}
                  </Button>
                ))}
              </div>
            </section>
          </div>
      </div>
    </Modal>
  );
}