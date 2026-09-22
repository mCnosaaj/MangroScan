import { useEffect, useState, type FormEvent } from "react";
import { Copy, Check, Link2, Plus, Trash2, ExternalLink, Calendar, Eye } from "lucide-react";
import { shareLinksService, type ShareLink } from "../../services/shareLinksService";
import { operationsApi, type MissionResource } from "../../api/operations";
import { Button } from "../../components/common/Button";
import { Modal } from "../../components/common/Modal";
import { PageHeader } from "../../components/common/PageHeader";
import { AppToolbar } from "../../components/common/AppToolbar";
import { StatusBadge } from "../../components/common/StatusBadge";
import { useApp } from "../../context/AppContext";

export function ShareLinksPage() {
  const { showToast } = useApp();
  const [links, setLinks] = useState<ShareLink[]>([]);
  const [missions, setMissions] = useState<MissionResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [formMissionId, setFormMissionId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formExpiryPreset, setFormExpiryPreset] = useState<"7d" | "30d" | "never">("30d");
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [linksData, missionsData] = await Promise.all([
        shareLinksService.list(),
        operationsApi.listMissions().catch(() => []),
      ]);
      setLinks(linksData);
      setMissions(missionsData);
      if (missionsData.length > 0 && !formMissionId) {
        setFormMissionId(missionsData[0].mission_id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyLink = async (link: ShareLink) => {
    const fullUrl = `${window.location.origin}/share/${link.token}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(link.share_link_id);
      showToast("Share link copied to clipboard!", "success");
      setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showToast(fullUrl, "info");
    }
  };

  const handleDeleteLink = async (linkId: string) => {
    try {
      await shareLinksService.delete(linkId);
      setLinks((prev) => prev.filter((l) => l.share_link_id !== linkId));
      showToast("Share link revoked.", "info");
    } catch {
      showToast("Could not revoke share link.", "error");
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!formMissionId) {
      showToast("Please select a mission.", "error");
      return;
    }
    setSubmitting(true);
    try {
      let expires_at: string | undefined;
      if (formExpiryPreset === "7d") {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        expires_at = d.toISOString();
      } else if (formExpiryPreset === "30d") {
        const d = new Date();
        d.setDate(d.getDate() + 30);
        expires_at = d.toISOString();
      }

      const created = await shareLinksService.create({
        mission_id: formMissionId,
        title: formTitle.trim() || undefined,
        description: formDescription.trim() || undefined,
        expires_at,
      });

      setLinks((prev) => [created, ...prev]);
      setCreating(false);
      setFormTitle("");
      setFormDescription("");
      showToast("Public share link created successfully!", "success");
    } catch {
      showToast("Failed to create share link.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="collaboration & dissemination"
        title="Public Share Links"
        description="Generate tokenized, secure access links to share survey mission results and GIS maps with external research partners and environmental authorities."
      />

      <AppToolbar
        actions={
          <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>
            Create Share Link
          </Button>
        }
      />

      <section className="panel table-panel">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mission</th>
                <th>Title / Scope</th>
                <th>Link Token</th>
                <th>Created By</th>
                <th>Access Count</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "30px" }}>
                    Loading share links…
                  </td>
                </tr>
              ) : links.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "var(--text-muted)" }}>
                    No public share links generated yet. Click <strong>Create Share Link</strong> to generate one.
                  </td>
                </tr>
              ) : (
                links.map((link) => {
                  const isExpired = link.expires_at ? new Date(link.expires_at) < new Date() : false;
                  return (
                    <tr key={link.share_link_id}>
                      <td>
                        <strong>{link.mission_name || "Survey Mission"}</strong>
                      </td>
                      <td>{link.title || link.description || "—"}</td>
                      <td>
                        <code
                          style={{
                            background: "var(--surface-muted)",
                            padding: "3px 7px",
                            borderRadius: "4px",
                            fontSize: "12px",
                          }}
                        >
                          {link.token.slice(0, 12)}…
                        </code>
                      </td>
                      <td>{link.creator_name || "Authorized Researcher"}</td>
                      <td>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <Eye size={13} style={{ color: "var(--text-muted)" }} />
                          {link.access_count}
                        </span>
                      </td>
                      <td>
                        {link.expires_at ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px" }}>
                            <Calendar size={13} style={{ color: "var(--text-muted)" }} />
                            {new Date(link.expires_at).toLocaleDateString()}
                          </span>
                        ) : (
                          <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>Never</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={isExpired ? "inactive" : link.is_active ? "active" : "inactive"} />
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <Button
                            size="sm"
                            variant="outline"
                            icon={copiedId === link.share_link_id ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                            onClick={() => handleCopyLink(link)}
                            title="Copy public URL"
                          >
                            {copiedId === link.share_link_id ? "Copied" : "Copy"}
                          </Button>
                          <a
                            href={`/share/${link.token}`}
                            target="_blank"
                            rel="noreferrer"
                            className="button button--ghost button--sm"
                            title="Open link in new tab"
                            style={{ display: "inline-flex", alignItems: "center", padding: "4px 8px" }}
                          >
                            <ExternalLink size={14} />
                          </a>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteLink(link.share_link_id)}
                            title="Revoke link"
                          >
                            <Trash2 size={14} color="#ef4444" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create Modal */}
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Create Public Share Link"
        description="Generate a secure, tokenized URL that grants read-only access to mission maps and summaries."
      >
        <form className="form-grid" onSubmit={handleCreate}>
          <label className="field field--wide">
            <span>Survey Mission</span>
            <select
              required
              value={formMissionId}
              onChange={(e) => setFormMissionId(e.target.value)}
            >
              <option value="" disabled>
                Select a mission…
              </option>
              {missions.map((m) => (
                <option key={m.mission_id} value={m.mission_id}>
                  {m.mission_title} ({m.mission_code})
                </option>
              ))}
            </select>
          </label>

          <label className="field field--wide">
            <span>Link Title (optional)</span>
            <input
              placeholder="e.g. DENR Region 7 Review Link"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />
          </label>

          <label className="field field--wide">
            <span>Context / Description</span>
            <textarea
              rows={2}
              placeholder="e.g. Read-only link for regional coastal resource assessment..."
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
            />
          </label>

          <label className="field field--wide">
            <span>Expiration Period</span>
            <select
              value={formExpiryPreset}
              onChange={(e) => setFormExpiryPreset(e.target.value as "7d" | "30d" | "never")}
            >
              <option value="7d">Expires in 7 days</option>
              <option value="30d">Expires in 30 days</option>
              <option value="never">No expiration</option>
            </select>
          </label>

          <div className="modal-actions field--wide">
            <Button type="button" variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button disabled={submitting} type="submit" icon={<Link2 size={16} />}>
              {submitting ? "Generating…" : "Generate Link"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
