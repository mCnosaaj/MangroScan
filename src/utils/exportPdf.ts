import type { Mission } from "../types";
import { formatDateTime, nowIso } from "./date";

interface SpeciesStat {
  scientificName: string;
  localName: string;
  count: number;
  percent: number;
}

interface DocWithAutoTable {
  lastAutoTable: { finalY: number };
}

export function downloadMissionSummaryPdf(
  filename: string,
  data: { missions: Mission[]; speciesStats: SpeciesStat[] },
): Promise<void> {
  return buildMissionSummaryPdf(filename, data);
}

async function buildMissionSummaryPdf(
  filename: string,
  data: { missions: Mission[]; speciesStats: SpeciesStat[] },
): Promise<void> {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableModule.default;
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("MangroScan Monitoring Summary", 14, 18);
  doc.setFontSize(9);
  doc.text(`Generated ${formatDateTime(nowIso())}`, 14, 24);

  autoTable(doc, {
    startY: 30,
    head: [["Mission", "Site", "Status", "Coverage (ha)"]],
    body: data.missions.map((m) => [m.code, m.siteName, m.status.replaceAll("_", " "), `${m.coverageCompleted}/${m.coverageTarget}`]),
  });

  const afterMissions = (doc as unknown as DocWithAutoTable).lastAutoTable.finalY + 10;
  autoTable(doc, {
    startY: afterMissions,
    head: [["Species", "Local name", "Classified trees", "Share"]],
    body: data.speciesStats.map((s) => [s.scientificName, s.localName, s.count.toString(), `${s.percent}%`]),
  });

  const afterSpecies = (doc as unknown as DocWithAutoTable).lastAutoTable.finalY + 10;
  doc.setFontSize(8);
  doc.text(
    "Species classifications are AI-assisted predictions from the registered MangroScan FastAPI service and require confidence review and field validation.",
    14,
    afterSpecies,
    { maxWidth: 180 },
  );

  doc.save(filename);
}
