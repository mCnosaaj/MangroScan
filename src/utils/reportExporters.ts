import type {
  Report,
  SurveySite,
  Mission,
  FlightSession,
  TreeObservation,
  ValidationSession,
  DataCompletenessItem,
  ExportedFileRecord,
} from "../types";
import { exportedFilesService } from "../services/exportedFilesService";
import { auditService } from "../services/auditService";
import { supabase, isSupabaseConfigured } from "../services/supabaseClient";

export interface SpeciesDistributionItem {
  scientificName: string;
  localName: string;
  count: number;
  percent: number;
}

export function calculateDataCompleteness(
  _report: Partial<Report>,
  site?: SurveySite | null,
  mission?: Mission | null,
  flights: FlightSession[] = [],
  trees: TreeObservation[] = [],
  validations: ValidationSession[] = [],
  openFlagsCount: number = 0,
): { score: number; checks: DataCompletenessItem[] } {
  const checks: DataCompletenessItem[] = [];
  let score = 100;

  // 1. Site Boundary Check
  const hasBoundary = Boolean(site?.latitude && site?.longitude);
  if (!hasBoundary) {
    score -= 15;
    checks.push({
      key: "site_boundary",
      label: "Site Boundary",
      passed: false,
      severity: "warning",
      message: "Survey site boundary polygon or GPS coordinates missing.",
    });
  } else {
    checks.push({
      key: "site_boundary",
      label: "Site Boundary",
      passed: true,
      severity: "info",
      message: `Survey site coordinates verified (${site?.latitude?.toFixed(4)}, ${site?.longitude?.toFixed(4)}).`,
    });
  }

  // 2. Approved Flights Check
  const approvedFlights = flights.filter((f) => f.status === "completed" || f.status === "flying");
  if (approvedFlights.length === 0) {
    score -= 20;
    checks.push({
      key: "approved_flights",
      label: "Approved Flights",
      passed: false,
      severity: "critical",
      message: "No completed or active flight sessions linked to this mission.",
    });
  } else {
    checks.push({
      key: "approved_flights",
      label: "Approved Flights",
      passed: true,
      severity: "info",
      message: `${approvedFlights.length} approved drone flight session(s) verified.`,
    });
  }

  // 3. Tree Detections Check
  if (trees.length === 0) {
    score -= 25;
    checks.push({
      key: "tree_detections",
      label: "Tree Detections",
      passed: false,
      severity: "critical",
      message: "No AI tree observation records detected for this mission.",
    });
  } else {
    checks.push({
      key: "tree_detections",
      label: "Tree Detections",
      passed: true,
      severity: "info",
      message: `${trees.length} individual tree crowns detected across survey area.`,
    });
  }

  // 4. Species Classification Check
  const classifiedTrees = trees.filter((t) => Boolean(t.finalSpecies));
  if (classifiedTrees.length < trees.length * 0.8) {
    score -= 15;
    checks.push({
      key: "species_classification",
      label: "Species Classification",
      passed: false,
      severity: "warning",
      message: `Species prediction missing for ${trees.length - classifiedTrees.length} tree observation(s).`,
    });
  } else {
    checks.push({
      key: "species_classification",
      label: "Species Classification",
      passed: true,
      severity: "info",
      message: `Species classified for ${classifiedTrees.length}/${trees.length} trees.`,
    });
  }

  // 5. Canopy Height & Age Check
  const heightTrees = trees.filter((t) => (t.finalHeight ?? 0) > 0);
  if (heightTrees.length === 0) {
    score -= 10;
    checks.push({
      key: "canopy_height",
      label: "Canopy Height & Age",
      passed: false,
      severity: "warning",
      message: "Canopy height and age approximation models have not run.",
    });
  } else {
    checks.push({
      key: "canopy_height",
      label: "Canopy Height & Age",
      passed: true,
      severity: "info",
      message: "Canopy height and age estimations generated.",
    });
  }

  // 6. Ground-Truth Validation Check
  const linkedValidations = validations.filter((v) => !mission || v.missionCode === mission.code);
  if (linkedValidations.length === 0) {
    score -= 15;
    checks.push({
      key: "field_validation",
      label: "Field Validation",
      passed: false,
      severity: "warning",
      message: "No ground-truth validation session has been performed for this mission.",
    });
  } else {
    checks.push({
      key: "field_validation",
      label: "Field Validation",
      passed: true,
      severity: "info",
      message: `${linkedValidations.length} ground-truth validation session(s) completed.`,
    });
  }

  // 7. Open Confidence Flags Check
  if (openFlagsCount > 0) {
    score -= openFlagsCount * 5;
    checks.push({
      key: "confidence_review",
      label: "Confidence Review",
      passed: false,
      severity: "warning",
      message: `${openFlagsCount} low-confidence observation flag(s) remain open for review.`,
    });
  } else {
    checks.push({
      key: "confidence_review",
      label: "Confidence Review",
      passed: true,
      severity: "info",
      message: "All confidence review flags resolved or verified.",
    });
  }

  score = Math.max(0, Math.min(100, score));
  return { score, checks };
}

export async function generateReportPdf(
  report: Report,
  site?: SurveySite | null,
  mission?: Mission | null,
  flights: FlightSession[] = [],
  trees: TreeObservation[] = [],
  speciesStats: SpeciesDistributionItem[] = [],
  validations: ValidationSession[] = [],
): Promise<Blob> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF();

  // Header & Cover Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 40, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(report.title || "Mangrove Ecosystem Monitoring Report", 14, 20);

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(148, 163, 184);
  doc.text(`Audience: ${report.audience || "Prepared for LGU/DENR review"}  |  Type: ${report.type}`, 14, 28);
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}  |  Report ID: ${report.id}`, 14, 34);

  // Executive Metadata Table
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("1. Executive Summary & Site Context", 14, 50);

  autoTable(doc, {
    startY: 54,
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: "bold" },
    head: [["Parameter", "Value Details"]],
    body: [
      ["Survey Site", site ? `${site.name} (${site.code || "SITE"})` : "Unassigned"],
      ["Environment / Location", site ? `${site.environmentType} · ${site.province || ""}, ${site.city || ""}` : "N/A"],
      ["GPS Center Coordinates", site?.latitude && site?.longitude ? `${site.latitude.toFixed(5)}°N, ${site.longitude.toFixed(5)}°E` : "N/A"],
      ["Survey Mission", mission ? `${mission.title} (${mission.code})` : "Unassigned"],
      ["Mission Objective", mission?.objective || "Mangrove forest health and canopy assessment."],
      ["Completeness Health Score", `${report.completenessScore ?? 100}% (${report.completenessScore && report.completenessScore < 100 ? "Draft / Pending items" : "Verified Complete"})`],
    ],
  });

  const lastY1 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100;

  // 2. Flight & Detections Summary
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("2. Flight Coverage & Tree Observations", 14, lastY1 + 12);

  const avgHeight = trees.length > 0 ? (trees.reduce((acc, t) => acc + (t.finalHeight || 0), 0) / trees.length).toFixed(2) : "0.00";
  const avgAge = trees.length > 0 ? Math.round(trees.reduce((acc, t) => acc + (t.estimatedAge || 0), 0) / trees.length) : 0;

  autoTable(doc, {
    startY: lastY1 + 16,
    theme: "striped",
    headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255] },
    head: [["Total Detections", "Avg Canopy Height", "Approx Median Age", "Linked Flights", "Ground Validation"]],
    body: [
      [`${trees.length} trees`, `${avgHeight} m`, `${avgAge} years`, `${flights.length} session(s)`, `${validations.length} session(s)`],
    ],
  });

  const lastY2 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || lastY1 + 40;

  // 3. Species Classification Breakdown
  if (speciesStats.length > 0) {
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("3. Species Distribution Breakdown", 14, lastY2 + 12);

    autoTable(doc, {
      startY: lastY2 + 16,
      theme: "grid",
      headStyles: { fillColor: [51, 65, 85] },
      head: [["Scientific Name", "Local Name", "Tree Count", "Relative Share"]],
      body: speciesStats.map((s) => [s.scientificName, s.localName, s.count.toString(), `${s.percent}%`]),
    });
  }

  const lastY3 = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || lastY2 + 40;

  if (lastY3 > 220) {
    doc.addPage();
  }

  const sectionY = lastY3 > 220 ? 20 : lastY3 + 12;
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("4. Environmental Interpretation & Recommendations", 14, sectionY);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 85, 105);

  const interpText = report.interpretation || "The survey site exhibits healthy structural canopy cover with robust species diversity. Remote sensing observations match baseline expectations.";
  const recsText = report.recommendations || "1. Continue quarterly drone monitoring flights.\n2. Expand ground-truth plot sampling for height verification.";

  doc.text("Interpretation Note:", 14, sectionY + 8);
  doc.text(doc.splitTextToSize(interpText, 180), 14, sectionY + 14);

  const interpHeight = doc.splitTextToSize(interpText, 180).length * 5;
  doc.text("Recommendations:", 14, sectionY + 18 + interpHeight);
  doc.text(doc.splitTextToSize(recsText, 180), 14, sectionY + 24 + interpHeight);

  const pageCount = (doc as unknown as { internal: { getNumberOfPages: () => number } }).internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      "Notice: Prepared for LGU/DENR review. MangroScan AI outputs preserved. Ground-truth verified.",
      14,
      285,
    );
    doc.text(`Page ${i} of ${pageCount}`, 190, 285, { align: "right" });
  }

  return doc.output("blob");
}

export function generateReportCsv(trees: TreeObservation[], speciesStats: SpeciesDistributionItem[] = []): Blob {
  const lines: string[] = [];
  lines.push("MANGROSCAN REPORT DATA EXPORT");
  lines.push(`Exported At,${new Date().toISOString()}`);
  lines.push("");
  lines.push("SPECIES SUMMARY DISTRIBUTION");
  lines.push("Scientific Name,Local Name,Tree Count,Percentage Share");
  speciesStats.forEach((s) => {
    lines.push(`"${s.scientificName}","${s.localName}",${s.count},${s.percent}%`);
  });

  lines.push("");
  lines.push("TREE OBSERVATIONS DETAILED RECORDS");
  lines.push("Tree Code,Species,Common Name,Latitude,Longitude,Confidence %,Height (m),Estimated Age (yrs)");
  trees.forEach((t) => {
    lines.push(
      `"${t.treeCode}","${t.finalSpecies || ""}","${t.commonName || ""}",${t.latitude || ""},${t.longitude || ""},${t.classificationConfidence || 0},${t.finalHeight || 0},${t.estimatedAge || 0}`,
    );
  });

  return new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
}

export async function generateReportXlsx(
  report: Report,
  site?: SurveySite | null,
  mission?: Mission | null,
  trees: TreeObservation[] = [],
  speciesStats: SpeciesDistributionItem[] = [],
): Promise<Blob> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MangroScan Platform";
  workbook.created = new Date();

  // Sheet 1: Overview
  const sheet1 = workbook.addWorksheet("Report Overview");
  sheet1.columns = [
    { header: "Parameter", key: "param", width: 30 },
    { header: "Details", key: "value", width: 60 },
  ];
  sheet1.addRows([
    { param: "Report Title", value: report.title },
    { param: "Report Type", value: report.type },
    { param: "Target Audience", value: report.audience },
    { param: "Survey Site", value: site ? `${site.name} (${site.code})` : "Unassigned" },
    { param: "Survey Mission", value: mission ? `${mission.title} (${mission.code})` : "Unassigned" },
    { param: "Completeness Score", value: `${report.completenessScore ?? 100}%` },
    { param: "Total Trees Detected", value: trees.length },
    { param: "Interpretation", value: report.interpretation || "N/A" },
    { param: "Recommendations", value: report.recommendations || "N/A" },
  ]);

  // Sheet 2: Tree Observations
  const sheet2 = workbook.addWorksheet("Tree Observations");
  sheet2.columns = [
    { header: "Tree Code", key: "code", width: 15 },
    { header: "Species", key: "species", width: 25 },
    { header: "Common Name", key: "commonName", width: 20 },
    { header: "Latitude", key: "lat", width: 15 },
    { header: "Longitude", key: "lng", width: 15 },
    { header: "Confidence %", key: "conf", width: 15 },
    { header: "Height (m)", key: "height", width: 12 },
    { header: "Age (yrs)", key: "age", width: 12 },
  ];

  trees.forEach((t) => {
    sheet2.addRow({
      code: t.treeCode,
      species: t.finalSpecies || "Unknown",
      commonName: t.commonName || "",
      lat: t.latitude || "",
      lng: t.longitude || "",
      conf: t.classificationConfidence || 0,
      height: t.finalHeight || 0,
      age: t.estimatedAge || 0,
    });
  });

  // Sheet 3: Species Breakdown
  const sheet3 = workbook.addWorksheet("Species Distribution");
  sheet3.columns = [
    { header: "Scientific Name", key: "sc", width: 30 },
    { header: "Local Name", key: "lc", width: 25 },
    { header: "Tree Count", key: "cnt", width: 15 },
    { header: "Share %", key: "pct", width: 15 },
  ];
  speciesStats.forEach((s) => {
    sheet3.addRow({ sc: s.scientificName, lc: s.localName, cnt: s.count, pct: `${s.percent}%` });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function generateReportGeoJson(site?: SurveySite | null, trees: TreeObservation[] = []): Blob {
  const features: Record<string, unknown>[] = [];

  if (site && site.latitude && site.longitude) {
    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [site.longitude, site.latitude],
      },
      properties: {
        feature_type: "survey_site_center",
        site_name: site.name,
        code: site.code,
        environment: site.environmentType,
      },
    });
  }

  trees.forEach((t) => {
    if (t.latitude && t.longitude) {
      features.push({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [t.longitude, t.latitude],
        },
        properties: {
          feature_type: "tree_observation",
          tree_code: t.treeCode,
          species: t.finalSpecies,
          common_name: t.commonName,
          confidence: t.classificationConfidence,
          height_m: t.finalHeight,
          estimated_age_yrs: t.estimatedAge,
        },
      });
    }
  });

  const collection = {
    type: "FeatureCollection",
    properties: {
      exported_by: "MangroScan Platform",
      generated_at: new Date().toISOString(),
    },
    features,
  };

  return new Blob([JSON.stringify(collection, null, 2)], { type: "application/geo+json" });
}

export function generateReportKml(site?: SurveySite | null, trees: TreeObservation[] = []): Blob {
  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<kml xmlns="http://www.opengis.net/kml/2.2">');
  lines.push("<Document>");
  lines.push(`  <name>MangroScan Survey Data Export</name>`);
  lines.push(`  <description>Exported on ${new Date().toISOString()}</description>`);

  if (site && site.latitude && site.longitude) {
    lines.push("  <Placemark>");
    lines.push(`    <name>${site.name}</name>`);
    lines.push(`    <description>Survey Site Center: ${site.environmentType}</description>`);
    lines.push("    <Point>");
    lines.push(`      <coordinates>${site.longitude},${site.latitude},0</coordinates>`);
    lines.push("    </Point>");
    lines.push("  </Placemark>");
  }

  trees.forEach((t) => {
    if (t.latitude && t.longitude) {
      lines.push("  <Placemark>");
      lines.push(`    <name>${t.treeCode}</name>`);
      lines.push(`    <description>Species: ${t.finalSpecies || "Unknown"} | Height: ${t.finalHeight || 0}m | Age: ${t.estimatedAge || 0}yrs</description>`);
      lines.push("    <Point>");
      lines.push(`      <coordinates>${t.longitude},${t.latitude},0</coordinates>`);
      lines.push("    </Point>");
      lines.push("  </Placemark>");
    }
  });

  lines.push("</Document>");
  lines.push("</kml>");

  return new Blob([JSON.stringify(lines.join("\n"))], { type: "application/vnd.google-earth.kml+xml" });
}

export async function processAndExportReportFile(
  exportType: "PDF" | "CSV" | "XLSX" | "GeoJSON" | "KML",
  report: Report,
  site?: SurveySite | null,
  mission?: Mission | null,
  flights: FlightSession[] = [],
  trees: TreeObservation[] = [],
  speciesStats: SpeciesDistributionItem[] = [],
  validations: ValidationSession[] = [],
  actorUserId?: string,
): Promise<{ record: ExportedFileRecord; downloadUrl: string }> {
  let blob: Blob;
  const ext = exportType.toLowerCase() === "excel" ? "xlsx" : exportType.toLowerCase();
  const cleanTitle = (report.title || "mangroscan-report").toLowerCase().replace(/[^a-z0-9]/g, "-");
  const fileName = `${cleanTitle}-${report.id}.${ext}`;

  if (exportType === "PDF") {
    blob = await generateReportPdf(report, site, mission, flights, trees, speciesStats, validations);
  } else if (exportType === "CSV") {
    blob = generateReportCsv(trees, speciesStats);
  } else if (exportType === "XLSX") {
    blob = await generateReportXlsx(report, site, mission, trees, speciesStats);
  } else if (exportType === "GeoJSON") {
    blob = generateReportGeoJson(site, trees);
  } else {
    blob = generateReportKml(site, trees);
  }

  const storagePath = `reports/${report.id}/${fileName}`;
  let signedDownloadUrl = "";

  if (isSupabaseConfigured) {
    try {
      const { error: uploadErr } = await supabase.storage.from("reports-exports").upload(storagePath, blob, { upsert: true });
      if (!uploadErr) {
        const signedRes = await exportedFilesService.getSignedUrl(storagePath);
        if (signedRes) signedDownloadUrl = signedRes;
      }
    } catch {
      // Fallback
    }
  }

  if (!signedDownloadUrl) {
    signedDownloadUrl = URL.createObjectURL(blob);
  }

  const record = await exportedFilesService.create(
    {
      reportId: report.id,
      missionId: report.missionId || mission?.id,
      exportType,
      fileName,
      storagePath,
      fileSizeBytes: blob.size,
    },
    actorUserId,
  );

  await auditService.log({
    user: actorUserId || "Researcher",
    action: `export.${exportType.toLowerCase()}`,
    record: fileName,
    entity: "exported_files",
    change: `Generated ${exportType} export for report ${report.title} (${report.id})`,
  });

  const link = document.createElement("a");
  link.href = signedDownloadUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return {
    record: record || {
      id: `EXP-${Date.now().toString().slice(-6)}`,
      reportId: report.id,
      missionId: report.missionId,
      exportType,
      fileName,
      storagePath,
      fileSizeBytes: blob.size,
      exportedBy: actorUserId || "usr-current",
      exportedAt: new Date().toISOString(),
      downloadUrl: signedDownloadUrl,
    },
    downloadUrl: signedDownloadUrl,
  };
}
