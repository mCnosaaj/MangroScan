import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { speciesApi, type ReferencePhoto, type ReferenceSpecies } from "../../api/species";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { MarkdownContent } from "../../components/common/RichTextEditor";
import { SpeciesEditor } from "../../components/species/SpeciesEditor";
import { SpeciesPhotoEditor } from "../../components/species/SpeciesPhotoEditor";
import { useAuth } from "../../context/AuthContext";
import "../../styles/species-reference.css";

const readableError = (error: unknown) => error instanceof Error ? error.message : "The species reference could not be loaded.";

function Photo({ photo, lazy = false }: { photo: ReferencePhoto; lazy?: boolean }) {
  const placeholder = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(!lazy);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = placeholder.current;
    if (nearViewport || !element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: "180px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [nearViewport]);
  useEffect(() => {
    if (!nearViewport) return;
    const controller = new AbortController();
    let url: string | undefined;
    void speciesApi.photoBlob(photo.file_path, controller.signal).then((blob) => {
      if (!controller.signal.aborted) {
        url = URL.createObjectURL(blob);
        setSrc(url);
      }
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [nearViewport, photo.file_path, photo.sha256]);
  return src ? <img src={src} alt={photo.description} width={photo.width} height={photo.height} />
    : <div className="species-photo-placeholder" ref={placeholder}>{failed ? "Photograph unavailable" : "Loading photograph"}</div>;
}

function ReferenceLink({ url, children }: { url: string; children: string }) {
  return /^https?:\/\//i.test(url)
    ? <a href={url} target="_blank" rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>;
}

function PhotoCaption({ photo }: { photo: ReferencePhoto }) {
  return <figcaption>
    <strong>{photo.description}</strong>
    <span>{photo.structure.replaceAll("-", " ")} · {photo.attribution}</span>
    <span><ReferenceLink url={photo.source_url}>Source photograph</ReferenceLink>{" · "}
      <ReferenceLink url={photo.license_url}>{photo.license}</ReferenceLink></span>
  </figcaption>;
}

export function SpeciesReferencePage() {
  const { speciesId } = useParams();
  const location = useLocation();
  const { profile } = useAuth();
  const canManage = Boolean(profile?.permissions.includes("species.manage"));
  const base = location.pathname.startsWith("/research") ? "/research/species" : "/environment/species";
  return speciesId ? <SpeciesProfile key={speciesId} id={speciesId} base={base} canManage={canManage} /> : <SpeciesCatalog base={base} canManage={canManage} />;
}

function SpeciesCatalog({ base, canManage }: { base: string; canManage: boolean }) {
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [sort, setSort] = useState("asc");
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState<Awaited<ReturnType<typeof speciesApi.list>> | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setError("");
      void speciesApi.list({ search, status, sort, page }, controller.signal).then(setResponse)
        .catch((error: unknown) => { if (!controller.signal.aborted) setError(readableError(error)); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, retry, search, sort, status]);

  return <div className="page species-reference">
    <header className="species-header">
      <div><h1>Species Reference</h1><p>Find mangrove identification notes, reference photographs and growth models.</p></div>
      {canManage && <Button onClick={() => setAdding(true)}>Add species</Button>}
    </header>
    <div className="species-toolbar">
      <label>Search by name <input className="app-control" type="search" value={search}
        onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label>Status <select aria-label="Status" className="app-control" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
        <option value="active">Active</option><option value="archived">Archived</option><option value="all">All entries</option>
      </select></label>
      <label>Scientific name <select aria-label="Scientific name sort order" className="app-control" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
        <option value="asc">A to Z</option><option value="desc">Z to A</option>
      </select></label>
    </div>
    {error && <div role="alert"><p>{error}</p><Button variant="outline" onClick={() => setRetry(retry + 1)}>Retry</Button></div>}
    {!response && !error && <p role="status">Loading species</p>}
    {response && !error && <>
      <p role="status" className="species-count">{response.meta.total} {response.meta.total === 1 ? "entry" : "entries"}</p>
      {response.data.length === 0 && <p>No species match this search.</p>}
      <ul className="species-grid">
        {response.data.map((species) => <li key={species.species_id}>
          <Link to={`${base}/${species.species_id}`}>
            {species.cover_photo ? <Photo key={species.cover_photo.sha256} photo={species.cover_photo} lazy />
              : <div className="species-photo-placeholder">No reference photograph</div>}
            <div className="species-card-label">
              <h2><i>{species.scientific_name}</i></h2>
              <p>{[species.common_name, species.local_name].filter(Boolean).join(" · ")}</p>
              {!species.is_active && <span>Archived</span>}
            </div>
          </Link>
        </li>)}
      </ul>
      {response.meta.last_page > 1 && <nav className="species-pagination" aria-label="Species pages">
        <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {response.meta.page} of {response.meta.last_page}</span>
        <Button variant="outline" disabled={page >= response.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
      </nav>}
    </>}
    {adding && <SpeciesEditor onClose={() => setAdding(false)} onSave={(record) => navigate(`${base}/${record.species_id}`)} />}
  </div>;
}

function SpeciesProfile({ id, base, canManage }: { id: string; base: string; canManage: boolean }) {
  const navigate = useNavigate();
  const [species, setSpecies] = useState<ReferenceSpecies | null>(null);
  const [photos, setPhotos] = useState<ReferencePhoto[]>([]);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState<"archive" | "restore" | "delete" | null>(null);
  const [confirm, setConfirm] = useState("");
  const [operationError, setOperationError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoEditor, setPhotoEditor] = useState<ReferencePhoto | "new" | null>(null);
  const [removingPhoto, setRemovingPhoto] = useState<ReferencePhoto | null>(null);
  const [photoError, setPhotoError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void Promise.all([speciesApi.get(id, controller.signal), speciesApi.photos(id, controller.signal)])
        .then(([record, gallery]) => {
          if (!controller.signal.aborted) { setSpecies(record); setPhotos(gallery.data); setError(""); }
        }).catch((error: unknown) => { if (!controller.signal.aborted) setError(readableError(error)); });
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [id, retry]);

  async function applyAction() {
    setBusy(true);
    setOperationError("");
    try {
      if (action === "delete") {
        await speciesApi.delete(id, confirm);
        navigate(base);
      } else {
        setSpecies(await speciesApi.save({ is_active: action === "restore" }, id));
        setRetry((value) => value + 1);
        setAction(null);
      }
    } catch (failure) {
      setOperationError(readableError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function applyPhotoChange(operation: () => Promise<unknown>) {
    setBusy(true);
    setPhotoError("");
    try {
      await operation();
      setRemovingPhoto(null);
      setRetry((value) => value + 1);
    } catch (failure) {
      setPhotoError(readableError(failure));
    } finally {
      setBusy(false);
    }
  }

  return <div className="page species-reference">
    <Link className="species-back" to={base}>All species</Link>
    {error && <div role="alert"><p>{error}</p><Button variant="outline" onClick={() => setRetry(retry + 1)}>Retry</Button></div>}
    {!species && !error && <p role="status">Loading species profile</p>}
    {species && !error && <>
      <header className="species-header">
        <div><h1><i>{species.scientific_name}</i></h1>
          <p>{[species.common_name, species.local_name, !species.is_active && "Archived"].filter(Boolean).join(" · ")}</p></div>
        {canManage && <div className="species-actions">
          <Button onClick={() => setEditing(true)}>Edit species</Button>
          <Button variant="outline" onClick={() => { setOperationError(""); setAction(species.is_active ? "archive" : "restore"); }}>
            {species.is_active ? "Archive" : "Restore"}
          </Button>
          {!species.is_active && <Button variant="danger" onClick={() => { setConfirm(""); setOperationError(""); setAction("delete"); }}>Delete</Button>}
        </div>}
      </header>
      <div className="species-profile">
        <article className="species-botany" aria-label="Botanical information">
          {species.model_taxonomy && <p className="species-count">
            Bundled model reports {species.model_taxonomy.label} at {species.model_taxonomy.level} level.
          </p>}
          <MarkdownContent value={species.description} emptyText="No botanical notes have been recorded." />
          {species.typical_growth_rate_cm_per_year !== null &&
            <p>Recorded typical growth rate {species.typical_growth_rate_cm_per_year} cm/year</p>}
          <section aria-labelledby="growth-heading">
            <h2 id="growth-heading">Growth models</h2>
            {species.growth_models?.length ? species.growth_models.map((model) => <details key={model.growth_model_id}>
              <summary>{model.model_name}{!model.is_active && " (archived)"}</summary>
              <dl>
                <dt>Formula type</dt><dd>{model.formula_type.replaceAll("_", " ")}</dd>
                <dt>Expression</dt><dd><code>{model.formula_expression}</code></dd>
                <dt>Height domain</dt><dd>{model.min_height_meters ?? "Unspecified"} to {model.max_height_meters ?? "unspecified"} m</dd>
                <dt>Source</dt><dd><ReferenceLink url={model.source_reference}>{model.source_reference}</ReferenceLink></dd>
                {model.confidence_notes && <><dt>Assumptions and limitations</dt><dd>{model.confidence_notes}</dd></>}
              </dl>
            </details>) : <p>No associated growth models.</p>}
          </section>
        </article>
        <aside className="species-gallery" aria-labelledby="photos-heading">
          <div className="species-gallery-heading">
            <h2 id="photos-heading">Reference photographs</h2>
            {canManage && <Button variant="outline" size="sm" onClick={() => setPhotoEditor("new")}>Add photograph</Button>}
          </div>
          {photoError && !removingPhoto && <p role="alert">{photoError}</p>}
          {!photos.length && <p>No verified photographs are available for this entry.</p>}
          {[...photos].sort((left, right) => Number(right.photo_id === species.cover_photo?.photo_id) - Number(left.photo_id === species.cover_photo?.photo_id))
            .map((photo) => <figure key={photo.photo_id}><Photo key={photo.sha256} photo={photo} /><PhotoCaption photo={photo} />
              {canManage && <div className="species-actions species-photo-actions">
                <Button variant="outline" size="sm" onClick={() => setPhotoEditor(photo)} disabled={busy}>Edit photograph</Button>
                {species.cover_photo?.photo_id !== photo.photo_id &&
                  <Button variant="outline" size="sm" onClick={() => void applyPhotoChange(() => speciesApi.setCover(id, photo.photo_id))} disabled={busy}>Set as cover</Button>}
                <Button variant="ghost" size="sm" onClick={() => { setPhotoError(""); setRemovingPhoto(photo); }} disabled={busy}>Remove photograph</Button>
              </div>}
            </figure>)}
        </aside>
      </div>
      {editing && <SpeciesEditor species={species} onClose={() => setEditing(false)} onSave={(record) => {
        setSpecies(record); setRetry((value) => value + 1); setEditing(false);
      }} />}
      {photoEditor && <SpeciesPhotoEditor speciesId={id} photo={photoEditor === "new" ? undefined : photoEditor}
        onClose={() => setPhotoEditor(null)} onSave={() => { setPhotoEditor(null); setRetry((value) => value + 1); }} />}
      <Modal open={removingPhoto !== null} title="Remove reference photograph" eyebrow="Species Reference"
        description={removingPhoto?.description} onClose={() => { if (!busy) setRemovingPhoto(null); }}
        footer={<><Button variant="outline" disabled={busy} onClick={() => setRemovingPhoto(null)}>Cancel</Button>
          <Button variant="danger" loading={busy}
            onClick={() => { if (removingPhoto) void applyPhotoChange(() => speciesApi.deletePhoto(id, removingPhoto.photo_id)); }}>Remove photograph</Button></>}>
        {photoError && <p role="alert">{photoError}</p>}
      </Modal>
      <Modal open={action !== null} title={action === "archive" ? "Archive species" : action === "restore" ? "Restore species" : "Permanently delete species"}
        eyebrow="Species Reference" description={species.scientific_name} onClose={() => { if (!busy) setAction(null); }}
        footer={<><Button variant="outline" disabled={busy} onClick={() => setAction(null)}>Cancel</Button>
          <Button variant={action === "restore" ? "primary" : "danger"} loading={busy}
            disabled={action === "delete" && confirm !== species.scientific_name} onClick={() => void applyAction()}>
            {action === "archive" ? "Archive species" : action === "restore" ? "Restore species" : "Delete species"}
          </Button></>}>
        {action === "delete" && <label>Type the scientific name to confirm
          <input className="app-control" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        </label>}
        {operationError && <p role="alert">{operationError}</p>}
      </Modal>
    </>}
  </div>;
}
