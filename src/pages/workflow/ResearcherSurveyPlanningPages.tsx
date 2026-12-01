import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Feature } from "geojson";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check, MapPinned, Plus } from "lucide-react";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import { GeometryEditorMap } from "../../components/maps/GeometryEditorMap";
import { surveyPlanningApi } from "../../api/surveyPlanning";
import { useApp } from "../../context/AppContext";
import {
  polygonFromCoordinates,
  researcherWorkflowService,
  type Coordinate,
  type MissionPlanningOptions,
} from "../../services/researcherWorkflowService";
import { queryClient } from "../../lib/queryClient";
import { queryKeys } from "../../lib/queryKeys";

const initialSite = {
  site_code: "",
  name: "",
  description: "",
  country: "Philippines",
  province: "Negros Oriental",
  city_municipality: "",
  barangay: "",
  area_hectares: "",
  environment_type: "estuarine",
  access_notes: "",
  status: "active" as const,
};

export function SurveySiteCreatePage() {
  const navigate = useNavigate();
  const { showToast } = useApp();
  const [form, setForm] = useState(initialSite);
  const [point, setPoint] = useState<Coordinate[]>([]);
  const [state, setState] = useState<{ saving: boolean; error: string }>({ saving: false, error: "" });
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!point[0]) {
      setState({ saving: false, error: "Select the site center on the map." });
      return;
    }
    setState({ saving: true, error: "" });
    try {
      const created = await researcherWorkflowService.createSite({
        ...form,
        area_hectares: form.area_hectares ? Number(form.area_hectares) : undefined,
        longitude: point[0][0],
        latitude: point[0][1],
      });
      showToast(`${created.name} was created successfully. Define its site boundary to continue.`, "success");
      navigate(`/research/sites/${created.site_id}/boundaries`, { replace: true });
    } catch (error) {
      setState({ saving: false, error: error instanceof Error ? error.message : "Survey site creation failed." });
    }
  };

  return <div className="page researcher-site-create">
    <PageHeader
      eyebrow="Survey Planning · Step 1"
      title="Register Survey Site"
      description="Create the authoritative site record, set its map center, then continue directly to boundary and monitoring-plot definition."
    />
    <form className="researcher-planning-layout" onSubmit={submit}>
      <section className="panel form-section">
        <div className="form-section-heading"><span><MapPinned size={18}/></span><div><strong>Site identity and access</strong><small>All records are scoped to your organization.</small></div></div>
        <div className="form-grid">
          <label className="field"><span>Site code <b>*</b></span><input aria-label="Site code" required value={form.site_code} onChange={(event) => set("site_code", event.target.value)}/></label>
          <label className="field"><span>Site name <b>*</b></span><input aria-label="Site name" required value={form.name} onChange={(event) => set("name", event.target.value)}/></label>
          <div className="field field--wide">
            <span>Description</span>
            <RichTextEditor
              ariaLabel="Site description"
              compact
              id="plan-site-description"
              maxLength={10_000}
              onChange={(value) => set("description", value)}
              placeholder="Geographic characteristics and site details…"
              value={form.description}
            />
          </div>
          <label className="field"><span>Province</span><input value={form.province} onChange={(event) => set("province", event.target.value)}/></label>
          <label className="field"><span>City / Municipality <b>*</b></span><input required value={form.city_municipality} onChange={(event) => set("city_municipality", event.target.value)}/></label>
          <label className="field"><span>Barangay</span><input value={form.barangay} onChange={(event) => set("barangay", event.target.value)}/></label>
          <label className="field"><span>Environment type</span><select value={form.environment_type} onChange={(event) => set("environment_type", event.target.value)}><option value="estuarine">Estuarine</option><option value="coastal">Coastal</option><option value="riverine">Riverine</option></select></label>
          <label className="field"><span>Estimated area (ha)</span><input min="0.0001" step="0.0001" type="number" value={form.area_hectares} onChange={(event) => set("area_hectares", event.target.value)}/></label>
          <div className="field field--wide">
            <span>Site access information</span>
            <RichTextEditor
              ariaLabel="Site access information"
              compact
              id="plan-site-access-notes"
              maxLength={10_000}
              onChange={(value) => set("access_notes", value)}
              placeholder="Landing permissions, high-tide windows, access paths…"
              value={form.access_notes}
            />
          </div>
        </div>
      </section>
      <GeometryEditorMap label="Set survey-site center" mode="point" onChange={setPoint} value={point}/>
      {state.error && <div className="enterprise-error" role="alert"><strong>Site could not be created</strong><p>{state.error}</p></div>}
      <div className="journey-footer">
        <Link className="button button--ghost" to="/research/sites">Cancel</Link>
        <Button disabled={state.saving || !point.length} icon={<Check size={16}/>} type="submit">{state.saving ? "Creating…" : "Create Site & Define Boundary"}</Button>
      </div>
    </form>
  </div>;
}

export function SiteGeometryManagementPage({ kind }: { kind: "boundary" | "plot" }) {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSiteId = params.siteId ?? searchParams.get("site") ?? "";
  const initialBoundaryId = searchParams.get("boundary") ?? "";
  const [options, setOptions] = useState<MissionPlanningOptions | null>(null);
  const [siteId, setSiteId] = useState(initialSiteId);
  const [selectedBoundaryId, setSelectedBoundaryId] = useState(initialBoundaryId);
  const [coordinates, setCoordinates] = useState<Coordinate[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [boundaryType, setBoundaryType] = useState<"main" | "restoration" | "exclusion">("main");
  const [description, setDescription] = useState("");
  const [editingBoundaryId, setEditingBoundaryId] = useState<string | null>(null);
  const [state, setState] = useState({ loading: true, saving: false, error: "", message: "" });

  const load = async (preferredSiteId?: string, forceRefresh = false) => {
    setState((current) => ({ ...current, loading: true, error: "" }));
    try {
      const activeSiteId = preferredSiteId || siteId;
      const data = await researcherWorkflowService.siteGeometryOptions(activeSiteId || undefined, forceRefresh);
      const matched = data.sites.find((candidate) => candidate.site_id === activeSiteId);
      const nextSite = matched?.site_id || data.sites[0]?.site_id || "";
      setOptions(data);
      setSiteId(nextSite);
      if (nextSite) setSearchParams({ site: nextSite }, { replace: true });
      setState((current) => ({ ...current, loading: false }));
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error instanceof Error ? error.message : "Planning data unavailable." }));
    }
  };

  useEffect(() => {
    setSiteId(initialSiteId);
    void load(initialSiteId, true);
    // The initial route is authoritative; subsequent reloads are explicit after writes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSiteId, kind]);

  const site = options?.sites.find((candidate) => candidate.site_id === siteId);
  useEffect(() => {
    if (kind !== "plot") return;
    const siteBoundaries = site?.boundaries ?? [];
    const nextBoundary = siteBoundaries.find((boundary) => boundary.boundary_id === selectedBoundaryId)
      ?? siteBoundaries.find((boundary) => boundary.boundary_type === "main")
      ?? siteBoundaries[0];
    const nextBoundaryId = nextBoundary?.boundary_id ?? "";
    if (nextBoundaryId !== selectedBoundaryId) setSelectedBoundaryId(nextBoundaryId);
  }, [kind, selectedBoundaryId, site]);
  const contextFeatures = useMemo<Feature[]>(() => {
    if (!site) return [];
    const features: Feature[] = [
      ...(site.boundaries ?? [])
        .filter((boundary) => Boolean(boundary?.geometry))
        .map((boundary) => ({ type: "Feature" as const, geometry: boundary.geometry, properties: {
          name: boundary.name,
          boundaryId: boundary.boundary_id,
          selected: kind === "plot" && boundary.boundary_id === selectedBoundaryId,
        } })),
      ...(site.plots ?? [])
        .filter((plot) => Boolean(plot?.geometry))
        .map((plot) => ({ type: "Feature" as const, geometry: plot.geometry, properties: { name: plot.name } })),
    ];
    if (site.center?.type === "Point") {
      features.push({ type: "Feature", geometry: site.center, properties: { name: `${site.name} center` } });
    }
    return features;
  }, [kind, selectedBoundaryId, site]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!siteId || coordinates.length < 3) {
      setState((current) => ({ ...current, error: kind === "plot" ? "Select a site, choose its boundary, and draw at least three plot vertices." : "Select a site and draw at least three boundary vertices." }));
      return;
    }
    if (kind === "plot" && !selectedBoundaryId) {
      setState((current) => ({ ...current, error: "The selected survey site has no boundary yet. Create a boundary before adding monitoring plots." }));
      return;
    }
    setState((current) => ({ ...current, saving: true, error: "", message: "" }));
    try {
      const geometry = polygonFromCoordinates(coordinates);
      if (kind === "boundary") {
        if (editingBoundaryId) {
          await surveyPlanningApi.updateBoundary(editingBoundaryId, {
            boundary_name: name || "Main survey boundary",
            boundary_type: boundaryType === "main" ? "survey_area" : boundaryType === "restoration" ? "restoration_area" : "no_fly_zone",
            boundary_geom: geometry,
            source: "manual",
          });
        } else {
          await researcherWorkflowService.createBoundary({
            site_id: siteId,
            name: name || "Main survey boundary",
            boundary_type: boundaryType,
            geometry,
            notes: description,
            source: "researcher_map",
          });
        }
      } else {
        await researcherWorkflowService.createPlot({
          site_id: siteId,
          plot_code: code,
          name: name || code,
          geometry,
          description,
        });
      }
      setCoordinates([]);
      setName("");
      setCode("");
      setDescription("");
      setEditingBoundaryId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["siteGeometryOptions"] }),
        queryClient.invalidateQueries({ queryKey: ["planningOptions"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.sites.all }),
      ]);
      await load(siteId, true);
      setState((current) => ({ ...current, saving: false, message: `${kind === "boundary" ? "Boundary" : "Monitoring plot"} saved through the MangroScan API.` }));
    } catch (error) {
      setState((current) => ({ ...current, saving: false, error: error instanceof Error ? error.message : "Geometry could not be saved." }));
    }
  };

  const records = kind === "boundary" ? site?.boundaries ?? [] : site?.plots ?? [];
  return <div className="page researcher-geometry-page">
    <PageHeader
      actions={<Link className="button button--outline" to={siteId ? `/research/missions/new?site=${siteId}` : "/research/missions/new"}>Continue to Mission</Link>}
      eyebrow="Survey Planning · PostGIS SRID 4326"
      title={kind === "boundary" ? "Site Boundaries" : "Monitoring Plots"}
      description={kind === "boundary"
        ? "Draw the authoritative survey, restoration, or exclusion polygon for a registered site."
        : "Define repeatable field-validation plots inside the selected survey site."}
    />
    <div className="planning-location-selectors">
    <label className="field planning-site-selector"><span>Survey site</span><select aria-label="Survey site" value={siteId} onChange={(event) => {
      setSiteId(event.target.value);
      setCoordinates([]);
      setSelectedBoundaryId("");
      setSearchParams({ site: event.target.value }, { replace: true });
    }}><option value="">Select survey site</option>{options?.sites.map((candidate) => <option key={candidate.site_id} value={candidate.site_id}>{candidate.site_code} · {candidate.name}</option>)}</select></label>
    {kind === "plot" ? <label className="field planning-boundary-selector"><span>Site boundary</span><select aria-label="Site boundary" disabled={!site?.boundaries?.length} value={selectedBoundaryId} onChange={(event) => {
      setSelectedBoundaryId(event.target.value);
      setCoordinates([]);
      setSearchParams({ site: siteId, boundary: event.target.value }, { replace: true });
    }}><option value="">{site?.boundaries?.length ? "Select site boundary" : "No boundaries available"}</option>{(site?.boundaries ?? []).map((boundary) => <option key={boundary.boundary_id} value={boundary.boundary_id}>{boundary.name} · {(boundary.boundary_type ?? "main").replaceAll("_", " ")}</option>)}</select><small>Plots should be drawn inside the highlighted boundary.</small></label> : null}
    </div>
    {state.loading && <section className="panel" role="status">Loading organization survey sites…</section>}
    {!state.loading && !options?.sites.length && <section className="contextual-empty"><strong>No survey sites are registered</strong><p>Create a site before defining spatial records.</p><Link className="button button--primary" to="/research/sites/new"><Plus size={16}/> Register Survey Site</Link></section>}
    {!state.loading && Boolean(options?.sites.length) && !site && <section className="contextual-empty"><strong>Select a survey site</strong><p>Choose a registered survey site from the dropdown above to inspect or draw its boundaries.</p></section>}
    {site && <div className="researcher-planning-layout">
      <form className="panel form-section" onSubmit={submit}>
        <div className="form-section-heading"><span><MapPinned size={18}/></span><div><strong>{kind === "boundary" ? "Boundary metadata" : "Monitoring-plot metadata"}</strong><small>{site.name} · {site.area_hectares ?? 0} ha</small></div></div>
        <div className="form-grid">
          {kind === "plot" && <label className="field"><span>Plot code <b>*</b></span><input aria-label="Plot code" required value={code} onChange={(event) => setCode(event.target.value)}/></label>}
          <label className={kind === "boundary" ? "field field--wide" : "field"}><span>Name <b>*</b></span><input aria-label={`${kind} name`} required value={name} onChange={(event) => setName(event.target.value)}/></label>
          <div className="field field--wide">
            <span>Scientific notes</span>
            <RichTextEditor
              ariaLabel="Scientific notes"
              compact
              id="spatial-scientific-notes"
              maxLength={10_000}
              onChange={setDescription}
              placeholder="Ecological objectives, plot vegetation characteristics, spatial notes…"
              value={description}
            />
          </div>
        </div>
        <Button disabled={state.saving || coordinates.length < 3} icon={<Check size={16}/>} type="submit">{state.saving ? "Saving…" : `Save ${kind === "boundary" ? "Boundary" : "Monitoring Plot"}`}</Button>
      </form>
      <GeometryEditorMap contextFeatures={contextFeatures} label={`Draw ${kind}`} mode="polygon" onChange={setCoordinates} value={coordinates}/>
    </div>}
    {state.error && <div className="enterprise-error" role="alert"><strong>Spatial write failed</strong><p>{state.error}</p></div>}
    {state.message && <div className="enterprise-success" role="status">{state.message}</div>}
    {site && <section className="panel table-panel">
      <div className="panel__header"><div><span className="section-kicker">Saved records</span><h2>{records.length} {kind === "boundary" ? "boundaries" : "monitoring plots"}</h2></div></div>
      <div className="table-scroll"><table><thead><tr><th>{kind === "boundary" ? "Boundary" : "Plot"}</th><th>Type / code</th><th>Measured area</th>{kind === "boundary" ? <th>Action</th> : null}</tr></thead><tbody>
        {records.map((record) => {
          const areaSqM = "area_square_meters" in record && record.area_square_meters != null
            ? Number(record.area_square_meters)
            : Number.NaN;
          const ring = record.geometry?.coordinates?.[0];
          return <tr key={kind === "boundary" ? ("boundary_id" in record ? record.boundary_id : record.name) : ("plot_id" in record ? record.plot_id : record.name)}>
            <td><strong>{record.name}</strong></td>
            <td>{"boundary_type" in record ? record.boundary_type : record.plot_code}</td>
            <td>{Number.isFinite(areaSqM) && areaSqM > 0 ? `${areaSqM.toFixed(2)} m²` : "Derived from polygon"}</td>
            {kind === "boundary" && "boundary_id" in record ? <td><Button size="sm" variant="outline" onClick={() => {
              setEditingBoundaryId(record.boundary_id);
              setName(record.name);
              setBoundaryType(record.boundary_type);
              setCoordinates(Array.isArray(ring) ? ring.slice(0, -1).map(([longitude, latitude]) => [longitude, latitude]) : []);
            }}>Edit geometry</Button></td> : null}
          </tr>;
        })}
      </tbody></table></div>
    </section>}
  </div>;
}
