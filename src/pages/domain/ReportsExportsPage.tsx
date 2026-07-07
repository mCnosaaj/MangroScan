import {
  Download,
  FileArchive,
  Plus,
  useState,
  Button,
  PageHeader,
  StatusBadge,
  ReportFormModal,
  useApp,
  useAuth,
  downloadCsv,
  downloadGeoJson,
  downloadKml,
  downloadWorkbook,
  downloadMissionSummaryPdf,
  parseLatLng,
  toFeatureCollection,
  toKml,
  GeoPoint,
  canManageReports,
} from "./shared";
import {
  exportAnnotationCsv,
  exportAnnotationGeoJson,
  exportCocoAnnotations,
  exportYoloAnnotations,
} from "../../utils/annotationExports";

export function ReportsExportsPage() {
  const {
    showToast,
    treeObservations,
    reports,
    missions,
    surveySites,
    speciesReferences,
    annotationProjects,
    annotationItems,
    annotationObjects,
    recordAnnotationExport,
  } = useApp();
  const { profile } = useAuth();
  const canCreateReports = canManageReports(profile?.role);
  const formats = ["PDF", "CSV", "Excel", "GeoJSON", "KML", "Map layers", "COCO", "YOLO", "Annotation CSV", "Annotation GeoJSON"];
  const [creating, setCreating] = useState(false);

  const buildGeoPoints = (): GeoPoint[] => {
    const sitePoints: GeoPoint[] = surveySites
      .filter((site) => site.latitude != null && site.longitude != null)
      .map((site) => ({ id: site.id, label: site.name, description: site.environmentType, position: [site.latitude as number, site.longitude as number] }));
    const treePoints: GeoPoint[] = treeObservations.flatMap((tree) => {
      const position: [number, number] | null =
        tree.latitude != null && tree.longitude != null ? [tree.latitude, tree.longitude] : parseLatLng(tree.location);
      return position ? [{ id: tree.id, label: tree.treeCode, description: tree.finalSpecies, position }] : [];
    });
    return [...sitePoints, ...treePoints];
  };

  const speciesStats = speciesReferences.map((species) => {
    const total = treeObservations.length || 1;
    const count = treeObservations.filter((tree) => tree.finalSpecies === species.scientificName).length;
    return { scientificName: species.scientificName, localName: species.localName, count, percent: Math.round((count / total) * 100) };
  });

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
  };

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
      downloadMissionSummaryPdf("mangroscan-summary.pdf", { missions, speciesStats })
        .then(() => showToast("PDF exported."))
        .catch(() => showToast("Could not generate PDF.", "error"));
    } else if (format === "Excel") {
      downloadWorkbook("mangroscan-export.xlsx", [
        { name: "Missions", columns: ["Code", "Title", "Site", "Status", "Coverage completed", "Coverage target"], rows: missions.map((mission) => [mission.code, mission.title, mission.siteName, mission.status, mission.coverageCompleted, mission.coverageTarget]) },
        { name: "Tree Observations", columns: ["Tree code", "Species", "Common name", "Confidence", "Height (m)"], rows: treeObservations.map((tree) => [tree.treeCode, tree.finalSpecies, tree.commonName, tree.classificationConfidence, tree.finalHeight]) },
        { name: "Species", columns: ["Scientific name", "Local name", "Classified trees", "Share"], rows: speciesStats.map((species) => [species.scientificName, species.localName, species.count, `${species.percent}%`]) },
        { name: "Annotations", columns: ["Project", "Item", "Label", "Review", "Confidence"], rows: annotationObjects.map((object) => {
          const item = annotationItems.find((candidate) => candidate.id === object.itemId);
          const project = annotationProjects.find((candidate) => candidate.id === item?.projectId);
          return [project?.code ?? "", item?.sourceImage ?? "", object.label, object.reviewStatus, object.confidence];
        }) },
      ]).then(() => showToast("Excel workbook exported.")).catch(() => showToast("Could not generate Excel workbook.", "error"));
    } else if (format === "COCO") {
      exportAnnotations("coco");
    } else if (format === "YOLO") {
      exportAnnotations("yolo");
    } else if (format === "Annotation CSV") {
      exportAnnotations("csv");
    } else if (format === "Annotation GeoJSON") {
      exportAnnotations("geojson");
    }
  };

  return (
    <div className="page">
      <PageHeader
        actions={canCreateReports ? <Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Generate Report</Button> : undefined}
        description="Prepare LGU/DENR-ready monitoring, validation, mission, classification, annotation, and environmental assessment outputs."
        eyebrow="reports - exported_files - annotation_exports"
        title="Reports & Export Center"
      />
      <section className="export-formats">
        {formats.map((format) => (
          <button key={format} onClick={() => exportFormat(format)}>
            <FileArchive size={23} />
            <strong>{format}</strong>
            <small>{format.includes("Annotation") || ["COCO", "YOLO"].includes(format) ? "Export training labels" : `Export ${format === "Map layers" ? "GeoJSON layers" : format}`}</small>
          </button>
        ))}
      </section>
      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead><tr><th>Report</th><th>Type</th><th>Mission</th><th>Audience / purpose</th><th>Status</th><th>Generated</th><th>Available exports</th></tr></thead>
            <tbody>{reports.map((report) => (
              <tr key={report.id}>
                <td><strong>{report.title}</strong><small className="table-subtext">{report.id}</small></td>
                <td>{report.type}</td>
                <td>{report.missionCode}</td>
                <td>{report.audience}</td>
                <td><StatusBadge status={report.status} /></td>
                <td>{report.generatedAt}</td>
                <td>{report.formats.map((format) => <Button key={format} size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => exportFormat(format)}>{format}</Button>)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <ReportFormModal open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
