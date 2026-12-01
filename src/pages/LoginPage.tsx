import { Cpu, Layers, LogIn, Trees } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";

import { PasswordField } from "../components/auth/PasswordField";
import { Button } from "../components/common/Button";
import { BrandLogo } from "../components/common/BrandLogo";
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
      const { error: signInError } = await signIn(
        email.trim(),
        password,
      );

      if (signInError) {
        setError(signInError);
      }
    } catch {
      setError(
        "Unable to sign in. Check your connection and try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-container">
        {/* Left Hero Branding Showcase */}
        <section className="auth-hero-showcase" aria-label="MangroScan Aerial Monitoring Platform">
          <div className="auth-hero-pill">
            <span className="auth-hero-pill__pulse" />
            <span>Autonomous Drone Remote Sensing &amp; AI</span>
          </div>

          <h1 className="auth-hero-title">
            Intelligent Mangrove Monitoring &amp; <span>Aerial Analytics</span>
          </h1>

          <p className="auth-hero-desc">
            Next-generation UAV photogrammetry, real-time YOLO26 instance segmentation,
            and canopy health synthesis for coastal wetland conservation.
          </p>

          <div className="auth-hero-metrics">
            <div className="auth-hero-metric-card">
              <span className="auth-hero-metric-card__value">
                <Trees size={20} style={{ color: "#34d399" }} /> 13,000+
              </span>
              <span className="auth-hero-metric-card__label">Canopy crowns mapped &amp; georeferenced</span>
            </div>

            <div className="auth-hero-metric-card">
              <span className="auth-hero-metric-card__value">
                <Cpu size={20} style={{ color: "#38bdf8" }} /> YOLO26-Seg
              </span>
              <span className="auth-hero-metric-card__label">Deep learning tree detection worker</span>
            </div>

            <div className="auth-hero-metric-card">
              <span className="auth-hero-metric-card__value">
                <Layers size={20} style={{ color: "#fbbf24" }} /> Sub-meter
              </span>
              <span className="auth-hero-metric-card__label">RTK companion telemetry positioning</span>
            </div>
          </div>
        </section>

        {/* Right Glassmorphic Login Card */}
        <main
          aria-labelledby="login-heading"
          className="auth-card"
        >
          <header className="mb-6 text-center">
            {/* Centered Brand Logo */}
            <div className="mb-5 flex w-full justify-center">
              <div className="flex h-12 w-full max-w-[280px] items-center justify-center">
                <BrandLogo className="mx-auto block h-auto max-h-16 max-w-full" />
              </div>
            </div>

            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--green)]">
              Welcome back
            </p>

            <h2
              id="login-heading"
              className="text-2xl font-bold tracking-tight text-[var(--text)]"
            >
              Sign in to Portal
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-muted)]">
              Access aerial surveys, drone telemetry, and computer vision analytics.
            </p>
          </header>

          {error ? (
            <div
              aria-live="polite"
              className="mb-5 rounded-xl border border-[var(--error-border)] bg-[var(--error-soft)] px-4 py-3 text-sm font-medium leading-5 text-[var(--error-text)]"
              role="alert"
            >
              {error}
            </div>
          ) : null}
          {successMessage ? <div className="success-message" role="status">{successMessage}</div> : null}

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

            <PasswordField
              value={password}
              onChange={setPassword}
            />

            <div className="pt-2">
              <Button
                disabled={submitting}
                icon={
                  <LogIn
                    aria-hidden="true"
                    size={18}
                  />
                }
                type="submit"
                style={{ width: "100%", height: "48px", borderRadius: "0.75rem", fontSize: "0.95rem", fontWeight: 600 }}
              >
                {submitting ? "Signing in..." : "Sign in to Dashboard"}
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
              <Link
                className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                to="/register-user"
              >
                Register as a team member
              </Link>
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
              New department or organization?{" "}
              <Link
                className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                to="/register"
              >
                Register your organization
              </Link>
            </p>
            <p className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
              Administrator?{" "}
              <Link
                className="font-semibold text-[var(--primary)] underline-offset-4 hover:underline"
                to="/admin/login"
              >
                Sign in here
              </Link>
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
