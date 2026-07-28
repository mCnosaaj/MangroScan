import { Link, useParams } from "react-router-dom";
import { PageHeader } from "../../components/common/PageHeader";
import { SurveySiteMap } from "../../components/maps/DomainMaps";

export function SurveySiteWorkspacePage() {
  const { siteId = "" } = useParams();
  return <div className="page site-workspace-page">
    <PageHeader
      eyebrow="Survey management · Spatial workspace"
      title="Survey Site Map"
      description="Explore the site boundary, monitoring plots, detected trees, and ground-truth evidence using live PostGIS layers."
      actions={<div className="page-header__actions">
        <Link className="button button--outline" to={`/research/sites/${siteId}/boundaries`}>Manage Boundaries</Link>
        <Link className="button button--outline" to={`/research/sites/${siteId}/plots`}>Manage Plots</Link>
        <Link className="button button--primary" to={`/research/missions/new?site=${siteId}`}>Create Mission</Link>
      </div>}
    />
    <SurveySiteMap siteId={siteId}/>
    <section className="contextual-empty">
      <strong>Mission and flight layers are contextual</strong>
      <p>Select map features for their linked identifiers, then open the related mission to inspect coverage, flight routes, processing, and AI results.</p>
    </section>
  </div>;
}
