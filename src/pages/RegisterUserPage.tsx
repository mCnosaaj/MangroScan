import { ArrowLeft, CheckCircle2, UserPlus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { authApi, type RegistrationOptions } from "../api/auth";
import { ApiError } from "../api/client";
import { PasswordField } from "../components/auth/PasswordField";
import { BrandLogo } from "../components/common/BrandLogo";
import { Button } from "../components/common/Button";

const FALLBACK_DEPARTMENTS = [
  "Coastal Resource Management",
  "Marine Ecology & Forestry",
  "Drone Operations & Photogrammetry",
  "GIS & Spatial Analytics",
  "Environmental Compliance & Monitoring",
  "Information Systems & Administration",
];

function extractErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const firstFieldError = Object.values(err.fieldErrors)[0]?.[0];
    return firstFieldError ?? err.message;
  }
  return err instanceof Error ? err.message : "Could not submit your registration.";
}

export function RegisterUserPage() {
  const [options, setOptions] = useState<RegistrationOptions | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [organizationId, setOrganizationId] = useState("");
  const [departmentChoice, setDepartmentChoice] = useState("");
  const [customDepartment, setCustomDepartment] = useState("");
  const [roleCode, setRoleCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [positionTitle, setPositionTitle] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  useEffect(() => {
    setLoadingOptions(true);
    void authApi.getRegistrationOptions()
      .then((data) => {
        setOptions(data);
        if (data.organizations.length === 1) {
          setOrganizationId(data.organizations[0].organization_id);
        }
      })
      .catch(() => {
        setError("Could not load available organizations and roles. Ensure the API is running.");
      })
      .finally(() => setLoadingOptions(false));
  }, []);

  const departments = options?.departments?.length ? options.departments : FALLBACK_DEPARTMENTS;
  const resolvedDepartment = departmentChoice === "__custom__" ? customDepartment.trim() : departmentChoice.trim();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!organizationId || !resolvedDepartment || !roleCode) {
      setError("Organization, department, and role are all required.");
      return;
    }
    if (password !== passwordConfirmation) {
      setError("Password confirmation does not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.registerUser({
        organization_id: organizationId,
        first_name: firstName.trim(),
        middle_name: middleName.trim() || undefined,
        last_name: lastName.trim(),
        username: username.trim(),
        email: email.trim(),
        department: resolvedDepartment,
        role_code: roleCode,
        position_title: positionTitle.trim() || undefined,
        password,
        password_confirmation: passwordConfirmation,
      });
      setSubmittedEmail(res.email);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedEmail) {
    return (
      <div className="auth-shell">
        <main className="auth-card" style={{ maxWidth: 520, margin: "2rem auto" }}>
          <div className="mb-5 flex w-full justify-center">
            <div className="flex h-12 w-full max-w-[260px] items-center justify-center">
              <BrandLogo className="mx-auto block h-auto max-h-14 max-w-full" />
            </div>
          </div>
          <div style={{ textAlign: "center", padding: "0.75rem 0 1.25rem" }}>
            <CheckCircle2 size={42} style={{ color: "var(--green)", margin: "0 auto 0.75rem" }} />
            <h1 className="text-2xl font-bold text-[var(--text)]">Registration Submitted</h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Your account request for <strong>{submittedEmail}</strong> has been sent to your System Administrator for approval.
              You will be able to sign in as soon as your role and department assignment are approved.
            </p>
          </div>
          <div className="pt-2">
            <Link className="btn btn--primary" style={{ display: "inline-flex", width: "100%", justifyContent: "center" }} to="/login">
              <ArrowLeft size={16} /> Back to Sign In
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <main className="auth-card" style={{ maxWidth: 680, margin: "1.5rem auto" }}>
        <header className="mb-5 text-center">
          <div className="mb-4 flex w-full justify-center">
            <div className="flex h-12 w-full max-w-[260px] items-center justify-center">
              <BrandLogo className="mx-auto block h-auto max-h-14 max-w-full" />
            </div>
          </div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--green)]">
            Team Member Onboarding
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">
            Register an Account
          </h1>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-muted)]">
            Select your organization, department, and operational role. A System Administrator must approve your request before activation.
          </p>
        </header>

        {error ? (
          <div
            aria-live="polite"
            className="mb-4 rounded-xl border border-[var(--error-border)] bg-[var(--error-soft)] px-4 py-3 text-sm font-medium text-[var(--error-text)]"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        <form className="form-grid" onSubmit={submit}>
          <label className="field">
            <span>First name <b>*</b></span>
            <input disabled={submitting} required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </label>
          <label className="field">
            <span>Middle name</span>
            <input disabled={submitting} value={middleName} onChange={(e) => setMiddleName(e.target.value)} />
          </label>
          <label className="field">
            <span>Last name <b>*</b></span>
            <input disabled={submitting} required value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </label>
          <label className="field">
            <span>Username <b>*</b></span>
            <input
              autoCapitalize="none"
              disabled={submitting}
              minLength={3}
              pattern="[A-Za-z0-9._-]+"
              placeholder="e.g. juan.delacruz"
              required
              title="Letters, numbers, dots, underscores, and hyphens only"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="field field--wide">
            <span>Email address <b>*</b></span>
            <input
              autoCapitalize="none"
              disabled={submitting}
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Organization <b>*</b></span>
            <select
              disabled={loadingOptions || submitting}
              required
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
            >
              <option value="">{loadingOptions ? "Loading organizations..." : "Select organization"}</option>
              {(options?.organizations ?? []).map((org) => (
                <option key={org.organization_id} value={org.organization_id}>
                  {org.organization_name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Department <b>*</b></span>
            <select
              disabled={loadingOptions || submitting}
              required
              value={departmentChoice}
              onChange={(e) => setDepartmentChoice(e.target.value)}
            >
              <option value="">Select department</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
              <option value="__custom__">Other department…</option>
            </select>
          </label>
          {departmentChoice === "__custom__" ? (
            <label className="field field--wide">
              <span>Specify department <b>*</b></span>
              <input
                disabled={submitting}
                maxLength={120}
                placeholder="Enter your department or division name"
                required
                value={customDepartment}
                onChange={(e) => setCustomDepartment(e.target.value)}
              />
            </label>
          ) : null}
          <label className="field">
            <span>Requested role <b>*</b></span>
            <select
              disabled={loadingOptions || submitting}
              required
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value)}
            >
              <option value="">Select role</option>
              {(options?.roles ?? []).map((role) => (
                <option key={role.role_code} value={role.role_code}>
                  {role.role_name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Position title</span>
            <input
              disabled={submitting}
              placeholder="e.g. Field Drone Pilot"
              value={positionTitle}
              onChange={(e) => setPositionTitle(e.target.value)}
            />
          </label>

          <div className="field">
            <PasswordField
              label="Password *"
              value={password}
              onChange={setPassword}
            />
          </div>
          <div className="field">
            <PasswordField
              label="Confirm password *"
              value={passwordConfirmation}
              onChange={setPasswordConfirmation}
            />
          </div>
          <p className="field--wide text-xs text-[var(--text-muted)]" style={{ marginTop: "-0.35rem" }}>
            Password policy: minimum 8 characters with uppercase, lowercase, a number, and a symbol.
          </p>

          <div className="field--wide flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link className="text-sm font-medium text-[var(--primary)] hover:underline" to="/login">
              <ArrowLeft size={14} style={{ display: "inline", verticalAlign: "text-bottom" }} /> Back to sign in
            </Link>
            <Button disabled={loadingOptions} icon={<UserPlus size={16} />} loading={submitting} type="submit">
              Submit registration
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
