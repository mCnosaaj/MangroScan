import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { surveyPlanningApi, type SiteResource } from "../../api/surveyPlanning";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { RichTextEditor } from "../../components/common/RichTextEditor";
import { SurveySiteMap } from "../../components/maps/DomainMaps";
import { queryClient } from "../../lib/queryClient";
import { queryKeys, STALE_TIME } from "../../lib/queryKeys";

export function SurveySiteWorkspacePage() {
  const { siteId = "" } = useParams();
  const [site, setSite] = useState<SiteResource | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    queryClient.fetchQuery({
      queryKey: queryKeys.sites.detail(siteId),
      queryFn: () => surveyPlanningApi.getSite(siteId, { include: "boundaries,plots" }),
      staleTime: STALE_TIME.STATIC,
    })
      .then((detail) => setSite(detail.site))
      .catch((failure) => setError(failure instanceof Error ? failure.message : "Site unavailable."));
  }, [siteId]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!site) return;
    setSaving(true); setError("");
    try {
      const updated = await surveyPlanningApi.updateSite(site.site_id, {
        site_name: site.site_name,
        site_code: site.site_code,
        description: site.description ?? undefined,
        province: site.province,
        city_municipality: site.city_municipality,
        barangay: site.barangay ?? undefined,
        center_point: site.center_point ?? undefined,
        area_hectares: site.area_hectares ?? undefined,
        environment_type: site.environment_type,
        access_notes: site.access_notes ?? undefined,
      });
      setSite(updated);
      await queryClient.invalidateQueries({ queryKey: queryKeys.sites.all });
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Site update failed."); }
    finally { setSaving(false); }
  };
  const set = (key: keyof SiteResource, value: string | number) => setSite((current) => current ? { ...current, [key]: value } : current);
  return <div className="page site-workspace-page">
    <PageHeader
      eyebrow="Survey management · Spatial workspace"
      title={site?.site_name ?? "Survey Site Map"}
      description="Explore and maintain the site center, boundary, and monitoring plots using API-backed SRID 4326 GeoJSON."
      actions={<div className="page-header__actions">
        <Link className="button button--outline" to={`/research/sites/${siteId}/boundaries`}>Manage Boundaries</Link>
        <Link className="button button--outline" to={`/research/sites/${siteId}/plots`}>Manage Plots</Link>
        <Link className="button button--primary" to={`/research/missions/new?site=${siteId}`}>Create Mission</Link>
      </div>}
    />
    <SurveySiteMap siteId={siteId}/>
    {error ? <p className="error-message" role="alert">{error}</p> : null}
    {site ? <section className="panel"><div className="panel__header"><div><span className="eyebrow">SITE-04</span><h2>Site metadata</h2></div></div>
      <form className="form-grid" onSubmit={save}>
        <label className="field"><span>Site code</span><input required value={site.site_code} onChange={(event)=>set("site_code",event.target.value)}/></label>
        <label className="field"><span>Site name</span><input required value={site.site_name} onChange={(event)=>set("site_name",event.target.value)}/></label>
        <label className="field"><span>Province</span><input required value={site.province} onChange={(event)=>set("province",event.target.value)}/></label>
        <label className="field"><span>City / Municipality</span><input required value={site.city_municipality} onChange={(event)=>set("city_municipality",event.target.value)}/></label>
        <label className="field"><span>Barangay</span><input value={site.barangay??""} onChange={(event)=>set("barangay",event.target.value)}/></label>
        <label className="field"><span>Environment</span><select value={site.environment_type} onChange={(event)=>set("environment_type",event.target.value)}><option value="coastal">Coastal</option><option value="riverine">Riverine</option><option value="estuarine">Estuarine</option></select></label>
        <label className="field"><span>Area (ha)</span><input min="0" step="0.0001" type="number" value={site.area_hectares??""} onChange={(event)=>set("area_hectares",Number(event.target.value))}/></label>
        <div className="field field--wide">
          <span>Description</span>
          <RichTextEditor
            ariaLabel="Site description"
            compact
            id="site-description"
            maxLength={10_000}
            onChange={(value) => set("description", value)}
            placeholder="Geographic features, conservation status, baseline characteristics…"
            value={site.description ?? ""}
          />
        </div>
        <div className="field field--wide">
          <span>Access notes</span>
          <RichTextEditor
            ariaLabel="Access notes"
            compact
            id="site-access-notes"
            maxLength={10_000}
            onChange={(value) => set("access_notes", value)}
            placeholder="Permits, tide windows, trail access, and staging points…"
            value={site.access_notes ?? ""}
          />
        </div>
        <div className="modal-actions field--wide"><Button disabled={saving} type="submit">{saving?"Saving…":"Save site metadata"}</Button></div>
      </form>
    </section> : null}
  </div>;
}
