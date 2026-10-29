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
            Next-generation UAV photogrammetry, real-time YOLOv8 tree crown detection,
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
                <Cpu size={20} style={{ color: "#38bdf8" }} /> YOLOv8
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

            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Welcome back
            </p>

            <h2
              id="login-heading"
              className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Sign in to Portal
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Access aerial surveys, drone telemetry, and computer vision analytics.
            </p>
          </header>

          {error ? (
            <div
              aria-live="polite"
              className="mb-5 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm leading-5 text-red-700 dark:border-red-900/50 dark:bg-red-950/60 dark:text-red-300"
              role="alert"
            >
              {error}
            </div>
          ) : null}
          {successMessage ? <div className="success-message" role="status">{successMessage}</div> : null}

          <form className="space-y-4" onSubmit={submit}>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-200">
                Email address
              </span>

              <input
                autoCapitalize="none"
                autoComplete="email"
                autoFocus
                className="
                  block h-12 w-full rounded-xl border border-slate-300/90
                  bg-white/80 px-4 text-base text-slate-950 outline-none
                  transition backdrop-blur-sm
                  placeholder:text-slate-400
                  hover:border-slate-400
                  focus:border-emerald-600
                  focus:ring-4
                  focus:ring-emerald-500/20
                  disabled:cursor-not-allowed
                  disabled:bg-slate-100
                  disabled:text-slate-500
                  dark:border-white/15 dark:bg-black/30 dark:text-white
                  dark:placeholder:text-slate-500
                "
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

            <div
              className="
                [&_label]:block
                [&_label>span]:mb-2
                [&_label>span]:block
                [&_label>span]:text-sm
                [&_label>span]:font-semibold
                [&_label>span]:text-slate-800
                dark:[&_label>span]:text-slate-200

                [&_input]:h-12
                [&_input]:w-full
                [&_input]:rounded-xl
                [&_input]:border
                [&_input]:border-slate-300/90
                [&_input]:bg-white/80
                [&_input]:px-4
                [&_input]:pr-12
                [&_input]:text-base
                [&_input]:text-slate-950
                [&_input]:outline-none
                [&_input]:transition
                [&_input]:backdrop-blur-sm
                [&_input]:placeholder:text-slate-400
                [&_input:hover]:border-slate-400
                [&_input:focus]:border-emerald-600
                [&_input:focus]:ring-4
                [&_input:focus]:ring-emerald-500/20
                dark:[&_input]:border-white/15
                dark:[&_input]:bg-black/30
                dark:[&_input]:text-white
                dark:[&_input]:placeholder:text-slate-500

                [&_button]:rounded-lg
                [&_button]:text-slate-500
                [&_button:hover]:bg-slate-100
                [&_button:hover]:text-slate-700
                dark:[&_button]:text-slate-400
                dark:[&_button:hover]:bg-white/10
                dark:[&_button:hover]:text-white
                [&_button:focus-visible]:outline-none
                [&_button:focus-visible]:ring-2
                [&_button:focus-visible]:ring-emerald-500
              "
            >
              <PasswordField
                value={password}
                onChange={setPassword}
              />
            </div>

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

          <footer className="mt-6 border-t border-slate-200/80 pt-4 text-center dark:border-white/10">
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              <Link className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400" to="/forgot-password">
                Forgot your password?
              </Link>
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
              Administrator?{" "}
              <Link
                className="font-semibold text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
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
