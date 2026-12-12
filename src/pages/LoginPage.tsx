import { LogIn } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";

import { PasswordField } from "../components/auth/PasswordField";
import { BrandLogo } from "../components/common/BrandLogo";
import { Button } from "../components/common/Button";
import { useAuth } from "../context/AuthContext";
import { resolveDefaultRoute } from "../lib/defaultRoute";

export function LoginPage() {
  const { user, profile, signIn } = useAuth();
  const location = useLocation();
  const successMessage = (location.state as { message?: string } | null)?.message;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user && profile) {
    const redirectTo =
      (location.state as { from?: string } | null)?.from
      ?? resolveDefaultRoute(profile.role, profile.permissions);
    return <Navigate replace to={redirectTo} />;
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const { error: signInError } = await signIn(email.trim(), password);
      if (signInError) setError(signInError);
    } catch {
      setError("Unable to sign in. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-container">
        <section className="auth-hero-showcase" aria-label="MangroScan Coastal Ecological Monitoring Platform">
          <h1 className="auth-hero-title">
            Mangrove Ecological Monitoring &amp; <span>Spatial Intelligence</span>
          </h1>

          <p className="auth-hero-desc">
            Coordinate field survey missions, UAV and terrestrial E57 LiDAR captures, AI mangrove detection, species verification, and scientifically grounded tree biometrics.
          </p>

          <dl className="auth-hero-capabilities">
            <div>
              <dt>Survey &amp; Fleet Operations</dt>
              <dd>Site boundaries, mission planning, pre-flight checklists, and captured dataset tracking.</dd>
            </div>
            <div>
              <dt>Spatial &amp; LiDAR Processing</dt>
              <dd>Interactive E57 point clouds, panoramic scenes, tree segmentation, height, and trunk diameter.</dd>
            </div>
            <div>
              <dt>Research Validation</dt>
              <dd>Environmental specialist ground-truth verification, species identification, and audit trails.</dd>
            </div>
          </dl>
        </section>

        <main aria-labelledby="login-heading" className="auth-card">
          <header className="mb-6 text-center">
            <div className="mb-5 flex w-full justify-center">
              <div className="flex h-12 w-full max-w-[260px] items-center justify-center">
                <BrandLogo className="mx-auto block h-auto max-h-14 max-w-full" />
              </div>
            </div>

            <h2 id="login-heading" className="text-2xl font-bold tracking-tight text-[var(--text)]">
              Sign in to Portal
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
              Access your organization's survey missions, spatial datasets, and ecological research records.
            </p>
          </header>

          {error ? (
            <div
              aria-live="polite"
              className="mb-5 rounded-lg border border-[var(--error-border)] bg-[var(--error-soft)] px-4 py-3 text-sm font-medium leading-5 text-[var(--error-text)]"
              role="alert"
            >
              {error}
            </div>
          ) : null}

          {successMessage ? (
            <div className="success-message" role="status">
              {successMessage}
            </div>
          ) : null}

          <form className="space-y-4" onSubmit={submit}>
            <label className="field">
              <span>Email address</span>
              <input
                autoCapitalize="none"
                autoComplete="email"
                autoFocus
                disabled={submitting}
                inputMode="email"
                name="email"
                placeholder="researcher@mangroscan.test"
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>

            <PasswordField disabled={submitting} value={password} onChange={setPassword} />

            <div className="pt-1">
              <Button
                disabled={submitting}
                icon={<LogIn aria-hidden="true" size={17} />}
                loading={submitting}
                type="submit"
                style={{ width: "100%", height: "46px", borderRadius: "10px", fontSize: "0.9375rem", fontWeight: 600 }}
              >
                {submitting ? "Signing in…" : "Sign in"}
              </Button>
            </div>
          </form>

          <footer className="mt-6 border-t border-[var(--border)] pt-4 text-center">
            <p className="text-sm leading-6 text-[var(--text-muted)]">
              <Link className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline" to="/forgot-password">
                Forgot your password?
              </Link>
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
              Need an account?{" "}
              <Link className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline" to="/register-user">
                Join an organization
              </Link>
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
              New department or institution?{" "}
              <Link className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline" to="/register">
                Register your organization
              </Link>
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
              Administrator?{" "}
              <Link className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline" to="/admin/login">
                Administrator sign-in
              </Link>
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
