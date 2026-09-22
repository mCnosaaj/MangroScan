import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Moon,
  ShieldCheck,
  Sliders,
  Sun,
  UserRound,
} from "lucide-react";
import { authApi } from "../../api/auth";
import { adminAccessApi } from "../../api/adminAccess";
import { ApiError } from "../../api/client";
import { Button } from "../../components/common/Button";
import { PageHeader } from "../../components/common/PageHeader";
import { PasswordField } from "../../components/auth/PasswordField";
import { ImageUploadField } from "../../components/common/ImageUploadField";
import { useAuth } from "../../context/AuthContext";
import { useApp } from "../../context/AppContext";
import { ROLE_LABEL } from "../../lib/authz";
import type { DashboardSettings, MapLayer } from "../../types";

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return Object.values(error.fieldErrors)[0]?.[0] ?? error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

const MAP_LAYERS: { id: MapLayer; label: string }[] = [
  { id: "Site boundary", label: "Site boundary" },
  { id: "Monitoring plots", label: "Monitoring plots" },
  { id: "Tree points", label: "Tree points" },
  { id: "Crown polygons", label: "Crown polygons" },
  { id: "Species distribution", label: "Species distribution" },
  { id: "Canopy height", label: "Canopy height" },
  { id: "Tree density", label: "Tree density" },
  { id: "Orthomosaic", label: "Orthomosaic" },
];

export function AccountSettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const { settings, updateSettings, showToast } = useApp();

  const isSettings = location.pathname.startsWith("/account/settings");
  const isSecurity = location.pathname === "/change-password" || location.pathname.startsWith("/account/security");
  const isAccount = !isSettings && !isSecurity;

  // Preferences draft
  const [prefDraft, setPrefDraft] = useState<DashboardSettings>(settings);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  // Avatar state
  const [userAvatar, setUserAvatar] = useState<string | null>(profile?.avatar ?? null);

  const handleAvatarChange = async (newPath: string) => {
    setUserAvatar(newPath);
    if (!profile?.id) return;
    try {
      const parts = (profile.name || "User").split(" ");
      const firstName = parts[0] || "User";
      const lastName = parts.slice(1).join(" ") || "Member";
      await adminAccessApi.updateUser(profile.id, {
        first_name: firstName,
        last_name: lastName,
        email: profile.email,
        avatar_path: newPath || null,
      });
      showToast("Profile photo updated successfully.", "success");
    } catch {
      showToast("Could not save profile photo.", "error");
    }
  };
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [submittingPassword, setSubmittingPassword] = useState(false);

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    setIsSavingPrefs(true);
    try {
      updateSettings(prefDraft);
      showToast("Personal display and dashboard preferences saved.", "success");
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmation) {
      setSecurityError("Passwords do not match.");
      return;
    }
    setSubmittingPassword(true);
    setSecurityError(null);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
        newPasswordConfirmation: confirmation,
      });
      await signOut();
      navigate("/login", {
        replace: true,
        state: { message: "Password changed successfully. Please sign in again." },
      });
    } catch (failure) {
      setSecurityError(errorMessage(failure, "The password could not be changed."));
      setSubmittingPassword(false);
    }
  };

  const roleLabel = profile?.role
    ? (ROLE_LABEL[profile.role] ?? profile.role.replaceAll("_", " "))
    : "Not assigned";

  return (
    <div className="page page--narrow account-settings-page">
      <PageHeader
        eyebrow="Personal settings"
        title="Account & System Preferences"
        description="Manage your MangroScan user profile, appearance theme, real-time telemetry display, and security credentials."
      />

      <div className="account-settings-layout">
        <nav aria-label="Account settings" className="account-settings-nav">
          <Link
            aria-current={isAccount ? "page" : undefined}
            className={isAccount ? "active" : undefined}
            to="/account"
          >
            <UserRound size={17} />
            <span>
              <strong>Profile & Identity</strong>
              <small>Account details & roles</small>
            </span>
          </Link>

          <Link
            aria-current={isSettings ? "page" : undefined}
            className={isSettings ? "active" : undefined}
            to="/account/settings"
          >
            <Sliders size={17} />
            <span>
              <strong>Display & Preferences</strong>
              <small>Theme, compact view & maps</small>
            </span>
          </Link>

          <Link
            aria-current={isSecurity ? "page" : undefined}
            className={isSecurity ? "active" : undefined}
            to="/change-password"
          >
            <ShieldCheck size={17} />
            <span>
              <strong>Security</strong>
              <small>Password & authentication</small>
            </span>
          </Link>
        </nav>

        {isAccount && (
          <section className="account-settings-content" aria-labelledby="account-profile-title">
            <header className="account-settings-content__header">
              <span className="account-settings-content__icon">
                <UserRound size={19} />
              </span>
              <div>
                <h2 id="account-profile-title">Identity Profile</h2>
                <p>This information is tied to your authenticated MangroScan organizational account.</p>
              </div>
            </header>

            <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "16px 4px", borderBottom: "1px solid var(--border)", marginBottom: 8 }}>
              <div style={{ flexShrink: 0 }}>
                <ImageUploadField
                  id="personal-avatar"
                  uploadType="profile"
                  value={userAvatar}
                  onChange={handleAvatarChange}
                  aspectRatio="square"
                  maxSizeMb={5}
                  helperText="Drag & drop avatar (PNG, JPG, or WebP up to 5MB)"
                />
              </div>
              <div>
                <strong style={{ display: "block", fontSize: 14 }}>Profile Photo</strong>
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                  Upload a photo or avatar for team identification on missions and field reports.
                </p>
              </div>
            </div>

            <dl className="account-profile-details">
              <div>
                <dt>Full name</dt>
                <dd>{profile?.name || "Unavailable"}</dd>
              </div>
              <div>
                <dt>Email address</dt>
                <dd>{profile?.email || "Unavailable"}</dd>
              </div>
              <div>
                <dt>Organization</dt>
                <dd>{profile?.organization || "Not assigned"}</dd>
              </div>
              <div>
                <dt>Assigned role</dt>
                <dd>{roleLabel}</dd>
              </div>
              <div>
                <dt>Account status</dt>
                <dd>
                  <span className={`account-status account-status--${profile?.status || "unknown"}`}>
                    {profile?.status || "Active"}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="account-profile-note">
              <Building2 size={17} />
              <p>
                Organization memberships and mission privileges are administered according to institutional security policy.
              </p>
            </div>
          </section>
        )}

        {isSettings && (
          <section className="account-settings-content" aria-labelledby="account-preferences-title">
            <header className="account-settings-content__header">
              <span className="account-settings-content__icon">
                <Sliders size={19} />
              </span>
              <div>
                <h2 id="account-preferences-title">Display & Application Preferences</h2>
                <p>Personalize UI themes, data density, map defaults, and analytical alert thresholds.</p>
              </div>
            </header>

            <form onSubmit={handleSavePreferences} style={{ display: "grid", gap: "20px", marginTop: "20px" }}>
              <div style={{ display: "grid", gap: "14px" }}>
                <h3 style={{ fontSize: "14px", fontWeight: 650, margin: "0 0 6px", color: "var(--text)" }}>
                  Appearance & Layout
                </h3>

                <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                  <label className="field" style={{ flex: 1, margin: 0 }}>
                    <span>Color Theme</span>
                    <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                      <button
                        type="button"
                        className={`button ${prefDraft.theme === "light" ? "button--primary" : "button--outline"}`}
                        onClick={() => setPrefDraft({ ...prefDraft, theme: "light" })}
                        style={{ flex: 1, justifyContent: "center" }}
                      >
                        <Sun size={15} /> Light Mode
                      </button>
                      <button
                        type="button"
                        className={`button ${prefDraft.theme === "dark" ? "button--primary" : "button--outline"}`}
                        onClick={() => setPrefDraft({ ...prefDraft, theme: "dark" })}
                        style={{ flex: 1, justifyContent: "center" }}
                      >
                        <Moon size={15} /> Dark Mode
                      </button>
                    </div>
                  </label>
                </div>

                <label className="toggle-row" style={{ marginTop: "6px" }}>
                  <span>
                    <strong>Compact Field View</strong>
                    <small>Optimizes padding and table row heights for field tablets and rugged laptops</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={prefDraft.compactMode}
                    onChange={(e) => setPrefDraft({ ...prefDraft, compactMode: e.target.checked })}
                  />
                </label>
              </div>

              <div style={{ borderTop: "1px solid var(--border)", paddingTop: "18px", display: "grid", gap: "14px" }}>
                <h3 style={{ fontSize: "14px", fontWeight: 650, margin: "0 0 6px", color: "var(--text)" }}>
                  Map & Telemetry Defaults
                </h3>

                <label className="field" style={{ margin: 0 }}>
                  <span>Default GIS Layer</span>
                  <select
                    value={prefDraft.defaultMapLayer}
                    onChange={(e) => setPrefDraft({ ...prefDraft, defaultMapLayer: e.target.value as MapLayer })}
                  >
                    {MAP_LAYERS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                  <label className="toggle-row">
                    <span>
                      <strong>Show Fleet Health</strong>
                      <small>Telemetry metrics in dashboard</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={prefDraft.showFleetHealth}
                      onChange={(e) => setPrefDraft({ ...prefDraft, showFleetHealth: e.target.checked })}
                    />
                  </label>

                  <label className="toggle-row">
                    <span>
                      <strong>Show Weather Widget</strong>
                      <small>Microclimate flight weather bar</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={prefDraft.showWeather}
                      onChange={(e) => setPrefDraft({ ...prefDraft, showWeather: e.target.checked })}
                    />
                  </label>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                  <label className="field" style={{ margin: 0 }}>
                    <span>Live Refresh Interval (seconds)</span>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      step={5}
                      value={prefDraft.refreshInterval}
                      onChange={(e) => setPrefDraft({ ...prefDraft, refreshInterval: Number(e.target.value) })}
                    />
                  </label>

                  <label className="field" style={{ margin: 0 }}>
                    <span>Species Confidence Threshold</span>
                    <input
                      type="number"
                      min={0.1}
                      max={0.99}
                      step={0.05}
                      value={prefDraft.confidenceThreshold}
                      onChange={(e) => setPrefDraft({ ...prefDraft, confidenceThreshold: Number(e.target.value) })}
                    />
                  </label>
                </div>

                <label className="toggle-row">
                  <span>
                    <strong>Enable In-App Notifications</strong>
                    <small>Receive flight dispatch alerts and processing job completions</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={prefDraft.notificationsEnabled}
                    onChange={(e) => setPrefDraft({ ...prefDraft, notificationsEnabled: e.target.checked })}
                  />
                </label>
              </div>

              <div className="account-settings-actions">
                <Button disabled={isSavingPrefs} icon={<CheckCircle2 size={16} />} type="submit">
                  {isSavingPrefs ? "Saving..." : "Save Preferences"}
                </Button>
              </div>
            </form>
          </section>
        )}

        {isSecurity && (
          <section className="account-settings-content" aria-labelledby="account-security-title">
            <header className="account-settings-content__header">
              <span className="account-settings-content__icon">
                <ShieldCheck size={19} />
              </span>
              <div>
                <h2 id="account-security-title">Security & Password</h2>
                <p>Update your credentials to maintain strict operational security.</p>
              </div>
            </header>

            <div className="account-security-notice">
              <KeyRound size={17} />
              <p>Changing your password will revoke current sessions. You will be prompted to re-authenticate.</p>
            </div>

            {securityError && (
              <p className="auth-error" role="alert" style={{ marginTop: "12px" }}>
                {securityError}
              </p>
            )}

            <form className="account-security-form" onSubmit={handlePasswordSubmit}>
              <PasswordField
                autoComplete="current-password"
                label="Current password"
                value={currentPassword}
                onChange={setCurrentPassword}
              />
              <PasswordField
                autoComplete="new-password"
                label="New password"
                minLength={12}
                value={newPassword}
                onChange={setNewPassword}
              />
              <PasswordField
                autoComplete="new-password"
                label="Confirm new password"
                minLength={12}
                value={confirmation}
                onChange={setConfirmation}
              />
              <div className="account-settings-actions">
                <Button disabled={submittingPassword} icon={<KeyRound size={16} />} type="submit">
                  {submittingPassword ? "Changing…" : "Change password"}
                </Button>
              </div>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
