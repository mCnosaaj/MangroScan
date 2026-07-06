import { Download, FileArchive, Plus, useState, Button, PageHeader, StatusBadge, ReportFormModal, useApp, useAuth, downloadCsv, downloadGeoJson, downloadKml, downloadWorkbook, downloadMissionSummaryPdf, parseLatLng, toFeatureCollection, toKml, GeoPoint, canManageReports } from "./shared";

export function ReportsExportsPage() {
  const { showToast, treeObservations, reports, missions, surveySites, speciesReferences } = useApp();
  const { profile } = useAuth(); const canCreateReports = canManageReports(profile?.role);
  const formats = ["PDF","CSV","Excel","GeoJSON","KML","Map layers"]; const [creating,setCreating]=useState(false);

  const buildGeoPoints = (): GeoPoint[] => {
    const sitePoints: GeoPoint[] = surveySites
      .filter((s) => s.latitude != null && s.longitude != null)
      .map((s) => ({ id: s.id, label: s.name, description: s.environmentType, position: [s.latitude as number, s.longitude as number] }));
    const treePoints: GeoPoint[] = treeObservations.flatMap((t) => {
      const position: [number, number] | null =
        t.latitude != null && t.longitude != null ? [t.latitude, t.longitude] : parseLatLng(t.location);
      return position ? [{ id: t.id, label: t.treeCode, description: t.finalSpecies, position }] : [];
    });
    return [...sitePoints, ...treePoints];
  };

  const speciesStats = speciesReferences.map((s) => {
    const total = treeObservations.length || 1;
    const count = treeObservations.filter((t) => t.finalSpecies === s.scientificName).length;
    return { scientificName: s.scientificName, localName: s.localName, count, percent: Math.round((count / total) * 100) };
  });

  const exportFormat = (format: string) => {
    if (format === "CSV") {
      downloadCsv(
        "mangroscan-tree-observations.csv",
        ["tree_code", "species", "latitude", "longitude"],
        treeObservations.map((tree) => {
          const position = tree.latitude != null && tree.longitude != null ? [tree.latitude, tree.longitude] : parseLatLng(tree.location);
          return [tree.treeCode, tree.finalSpecies, position?.[0] ?? "", position?.[1] ?? ""];
        }),
      );
      showToast("CSV exported.");
    } else if (format === "GeoJSON" || format === "Map layers") {
      downloadGeoJson(format === "Map layers" ? "mangroscan-map-layers.geojson" : "mangroscan-tree-observations.geojson", toFeatureCollection(buildGeoPoints()));
      showToast(`${format} exported.`);
    } else if (format === "KML") {
      downloadKml("mangroscan-tree-observations.kml", toKml(buildGeoPoints()));
      showToast("KML exported.");
    } else if (format === "PDF") {
      downloadMissionSummaryPdf("mangroscan-summary.pdf", { missions, speciesStats }).then(() => showToast("PDF exported.")).catch(() => showToast("Could not generate PDF.", "error"));
    } else if (format === "Excel") {
      downloadWorkbook("mangroscan-export.xlsx", [
        { name: "Missions", columns: ["Code", "Title", "Site", "Status", "Coverage completed", "Coverage target"], rows: missions.map((m) => [m.code, m.title, m.siteName, m.status, m.coverageCompleted, m.coverageTarget]) },
        { name: "Tree Observations", columns: ["Tree code", "Species", "Common name", "Confidence", "Height (m)"], rows: treeObservations.map((t) => [t.treeCode, t.finalSpecies, t.commonName, t.classificationConfidence, t.finalHeight]) },
        { name: "Species", columns: ["Scientific name", "Local name", "Classified trees", "Share"], rows: speciesStats.map((s) => [s.scientificName, s.localName, s.count, `${s.percent}%`]) },
      ]).then(() => showToast("Excel workbook exported.")).catch(() => showToast("Could not generate Excel workbook.", "error"));
    }
  };
  return <div className="page"><PageHeader eyebrow="reports · exported_files" title="Reports & Export Center" description="Prepare LGU/DENR-ready monitoring, validation, mission, classification, and environmental assessment outputs." actions={canCreateReports ? <Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Generate Report</Button> : undefined} /><section className="export-formats">{formats.map((f) => <button key={f} onClick={() => exportFormat(f)}><FileArchive size={23} /><strong>{f}</strong><small>Export {f === "Map layers" ? "GeoJSON layers" : f}</small></button>)}</section><section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Report</th><th>Type</th><th>Mission</th><th>Audience / purpose</th><th>Status</th><th>Generated</th><th>Available exports</th></tr></thead><tbody>{reports.map((r) => <tr key={r.id}><td><strong>{r.title}</strong><small className="table-subtext">{r.id}</small></td><td>{r.type}</td><td>{r.missionCode}</td><td>{r.audience}</td><td><StatusBadge status={r.status} /></td><td>{r.generatedAt}</td><td>{r.formats.map((f) => <Button key={f} size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => exportFormat(f)}>{f}</Button>)}</td></tr>)}</tbody></table></div></section><ReportFormModal open={creating} onClose={()=>setCreating(false)}/></div>;
}
