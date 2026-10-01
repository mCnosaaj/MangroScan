import { useState, useEffect, type FormEvent } from "react";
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
import { AvatarUploadField } from "../../components/common/AvatarUploadField";
import { useAuth } from "../../context/AuthContext";
import { useApp } from "../../context/AppContext";
import { uploadService } from "../../services/uploadService";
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
  const { profile, user, signOut, refreshProfile } = useAuth();
  const { settings, updateSettings, showToast } = useApp();

  const isSettings = location.pathname.startsWith("/account/settings");
  const isSecurity = location.pathname === "/change-password" || location.pathname.startsWith("/account/security");
  const isAccount = !isSettings && !isSecurity;

  // Preferences draft
  const [prefDraft, setPrefDraft] = useState<DashboardSettings>(settings);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  useEffect(() => {
    setPrefDraft(settings);
  }, [settings]);

  const handleThemeChange = (newTheme: "light" | "dark") => {
    setPrefDraft((prev) => ({ ...prev, theme: newTheme }));
    document.documentElement.dataset.theme = newTheme;
    updateSettings({ ...settings, theme: newTheme });
  };

  // Identity profile form state
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [positionTitle, setPositionTitle] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  // Track which user_id we have seeded the form for, to re-seed on user change
  const [seededForUserId, setSeededForUserId] = useState<string | null>(null);

  // Helper to derive field values from the current auth context
  const deriveFieldsFromContext = () => ({
    first: (user?.first_name ?? "").trim(),
    middle: (user?.middle_name ?? "").trim(),
    last: (user?.last_name ?? "").trim(),
    position: (user?.position_title ?? "").trim(),
  });

  // Seed form fields from auth context whenever the signed-in user changes identity
  useEffect(() => {
    const uid = user?.user_id ?? null;
    if (uid && uid !== seededForUserId) {
      const vals = deriveFieldsFromContext();
      setFirstName(vals.first);
      setMiddleName(vals.middle);
      setLastName(vals.last);
      setPositionTitle(vals.position);
      setSeededForUserId(uid);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.user_id]);

  // Clean up object URL preview on unmount
  useEffect(() => {
    return () => {
      if (avatarPreview) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const handleAvatarSelect = (file: File | null) => {
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    if (file) {
      const url = URL.createObjectURL(file);
      setAvatarFile(file);
      setAvatarPreview(url);
      setRemoveAvatar(false);
    } else {
      setAvatarFile(null);
      setAvatarPreview(null);
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.avatar;
      return next;
    });
  };

  const handleAvatarRemove = () => {
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(null);
    setAvatarPreview(null);
    setRemoveAvatar(true);
  };

  const handleDiscardProfile = () => {
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    const vals = deriveFieldsFromContext();
    setFirstName(vals.first);
    setMiddleName(vals.middle);
    setLastName(vals.last);
    setPositionTitle(vals.position);
    setAvatarFile(null);
    setAvatarPreview(null);
    setRemoveAvatar(false);
    setFieldErrors({});
  };

  const currentFirst = (user?.first_name || (profile?.name ? profile.name.trim().split(/\s+/)[0] : "") || "").trim();
  const currentMiddle = (user?.middle_name || "").trim();
  const currentLast = (user?.last_name || (profile?.name && profile.name.trim().split(/\s+/).length > 1 ? profile.name.trim().split(/\s+/).slice(1).join(" ") : "") || "").trim();
  const currentPosition = (user?.position_title || "").trim();

  const isNameChanged =
    firstName.trim() !== currentFirst ||
    middleName.trim() !== currentMiddle ||
    lastName.trim() !== currentLast ||
    positionTitle.trim() !== currentPosition;

  const isAvatarChanged = avatarFile !== null || removeAvatar;
  const isProfileDirty = isNameChanged || isAvatarChanged;

  const validateProfileForm = (): boolean => {
    const errors: Record<string, string> = {};

    const trimmedFirst = firstName.trim();
    if (!trimmedFirst) {
      errors.firstName = "First name is required.";
    } else if (trimmedFirst.length < 2) {
      errors.firstName = "First name must be at least 2 characters.";
    } else if (trimmedFirst.length > 100) {
      errors.firstName = "First name cannot exceed 100 characters.";
    } else if (!/^[\p{L}\s.'-]+$/u.test(trimmedFirst)) {
      errors.firstName = "First name contains invalid characters.";
    }

    const trimmedLast = lastName.trim();
    if (!trimmedLast) {
      errors.lastName = "Last name is required.";
    } else if (trimmedLast.length < 2) {
      errors.lastName = "Last name must be at least 2 characters.";
    } else if (trimmedLast.length > 100) {
      errors.lastName = "Last name cannot exceed 100 characters.";
    } else if (!/^[\p{L}\s.'-]+$/u.test(trimmedLast)) {
      errors.lastName = "Last name contains invalid characters.";
    }

    const trimmedMiddle = middleName.trim();
    if (trimmedMiddle && trimmedMiddle.length > 100) {
      errors.middleName = "Middle name cannot exceed 100 characters.";
    } else if (trimmedMiddle && !/^[\p{L}\s.'-]+$/u.test(trimmedMiddle)) {
      errors.middleName = "Middle name contains invalid characters.";
    }

    const trimmedPosition = positionTitle.trim();
    if (trimmedPosition && trimmedPosition.length > 100) {
      errors.positionTitle = "Position title cannot exceed 100 characters.";
    }

    if (avatarFile) {
      const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
      if (!validTypes.includes(avatarFile.type.toLowerCase())) {
        errors.avatar = "Avatar must be a PNG, JPG, or WebP image.";
      } else if (avatarFile.size > 5 * 1024 * 1024) {
        errors.avatar = "Avatar file size cannot exceed 5MB.";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;

    if (!validateProfileForm()) {
      showToast("Please correct the errors in the profile form before saving.", "error");
      return;
    }

    setIsSavingProfile(true);
    try {
      let resolvedAvatarPath: string | null | undefined = undefined;

      // Only perform the API upload request when the user actually saves the profile
      if (avatarFile) {
        const uploadResult = await uploadService.uploadImage(avatarFile, "profile");
        resolvedAvatarPath = uploadResult.file_path;
      } else if (removeAvatar) {
        resolvedAvatarPath = null;
      }

      await adminAccessApi.updateUser(profile.id, {
        first_name: firstName.trim(),
        middle_name: middleName.trim() || null,
        last_name: lastName.trim(),
        position_title: positionTitle.trim() || null,
        email: profile.email,
        ...(resolvedAvatarPath !== undefined ? { avatar_path: resolvedAvatarPath } : {}),
      });

      await refreshProfile();

      // After refreshProfile() updates the user/profile context, re-seed form fields
      // so the header name and form inputs both reflect the saved values immediately.
      // We need to read from the API response directly here since the context
      // update via refreshProfile() is async - the form will sync when user changes.
      setFirstName(firstName.trim());
      setMiddleName(middleName.trim());
      setLastName(lastName.trim());
      setPositionTitle(positionTitle.trim());

      if (avatarPreview) {
        URL.revokeObjectURL(avatarPreview);
      }
      setAvatarFile(null);
      setAvatarPreview(null);
      setRemoveAvatar(false);
      setFieldErrors({});
      showToast("Profile details updated successfully.", "success");
    } catch (err) {
      const msg = errorMessage(err, "Failed to save profile changes.");
      showToast(msg, "error");
    } finally {
      setIsSavingProfile(false);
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
                <p>Manage your personal profile details and authenticated account information.</p>
              </div>
            </header>

            <form onSubmit={handleSaveProfile} noValidate className="account-profile-form">
              <div style={{ marginBottom: "24px" }}>
                <AvatarUploadField
                  id="personal-avatar"
                  name={`${firstName} ${lastName}`.trim() || profile?.name || "User"}
                  value={profile?.avatar}
                  previewUrl={removeAvatar ? null : avatarPreview}
                  isRemoved={removeAvatar}
                  isSaving={isSavingProfile}
                  onFileSelect={handleAvatarSelect}
                  onRemove={handleAvatarRemove}
                  maxSizeMb={5}
                  disabled={isSavingProfile}
                  externalError={fieldErrors.avatar}
                />
              </div>

              {/* Editable Profile Fields */}
              <div className="account-form-grid">
                <label className="field">
                  <span>
                    First Name <span className="field-required">*</span>
                  </span>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      if (fieldErrors.firstName) {
                        setFieldErrors((prev) => ({ ...prev, firstName: "" }));
                      }
                    }}
                    placeholder="Enter first name"
                    disabled={isSavingProfile}
                    required
                  />
                  {fieldErrors.firstName && (
                    <span className="app-field__error">{fieldErrors.firstName}</span>
                  )}
                </label>

                <label className="field">
                  <span>
                    Middle Name <small style={{ color: "var(--text-muted)" }}>(Optional)</small>
                  </span>
                  <input
                    type="text"
                    value={middleName}
                    onChange={(e) => {
                      setMiddleName(e.target.value);
                      if (fieldErrors.middleName) {
                        setFieldErrors((prev) => ({ ...prev, middleName: "" }));
                      }
                    }}
                    placeholder="Enter middle name"
                    disabled={isSavingProfile}
                  />
                  {fieldErrors.middleName && (
                    <span className="app-field__error">{fieldErrors.middleName}</span>
                  )}
                </label>

                <label className="field">
                  <span>
                    Last Name <span className="field-required">*</span>
                  </span>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (fieldErrors.lastName) {
                        setFieldErrors((prev) => ({ ...prev, lastName: "" }));
                      }
                    }}
                    placeholder="Enter last name"
                    disabled={isSavingProfile}
                    required
                  />
                  {fieldErrors.lastName && (
                    <span className="app-field__error">{fieldErrors.lastName}</span>
                  )}
                </label>

                <label className="field">
                  <span>
                    Position / Role Title <small style={{ color: "var(--text-muted)" }}>(Optional)</small>
                  </span>
                  <input
                    type="text"
                    value={positionTitle}
                    onChange={(e) => {
                      setPositionTitle(e.target.value);
                      if (fieldErrors.positionTitle) {
                        setFieldErrors((prev) => ({ ...prev, positionTitle: "" }));
                      }
                    }}
                    placeholder="e.g. Senior Remote Sensing Specialist"
                    disabled={isSavingProfile}
                  />
                  {fieldErrors.positionTitle && (
                    <span className="app-field__error">{fieldErrors.positionTitle}</span>
                  )}
                </label>
              </div>

              {/* Read-Only Institutional Metadata */}
              <div className="account-meta-section">
                <h3 className="account-meta-title">Institutional Account Details</h3>
                <dl className="account-profile-details">
                  <div>
                    <dt>Email address</dt>
                    <dd className="account-readonly-field">
                      <span>{profile?.email || "Unavailable"}</span>
                      <small className="account-readonly-badge">SSO Protected</small>
                    </dd>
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
              </div>

              <div className="account-profile-note">
                <Building2 size={17} />
                <p>
                  Institutional affiliations, email identities, and operational security clearances are administered by your organization's IT security controller.
                </p>
              </div>

              {/* Form Action Controls */}
              <div
                className="account-settings-actions"
                style={{
                  gap: "12px",
                  display: "flex",
                  justifyContent: "flex-end",
                  alignItems: "center",
                }}
              >
                {isProfileDirty && (
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={handleDiscardProfile}
                    disabled={isSavingProfile}
                  >
                    Discard Changes
                  </button>
                )}
                <Button
                  disabled={!isProfileDirty || isSavingProfile}
                  icon={<CheckCircle2 size={16} />}
                  type="submit"
                >
                  {isSavingProfile ? "Saving Profile…" : "Save Profile Changes"}
                </Button>
              </div>
            </form>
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
                        onClick={() => handleThemeChange("light")}
                        style={{ flex: 1, justifyContent: "center" }}
                      >
                        <Sun size={15} /> Light Mode
                      </button>
                      <button
                        type="button"
                        className={`button ${prefDraft.theme === "dark" ? "button--primary" : "button--outline"}`}
                        onClick={() => handleThemeChange("dark")}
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
