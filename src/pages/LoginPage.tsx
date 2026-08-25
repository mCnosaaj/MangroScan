import { LogIn } from "lucide-react";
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-b from-emerald-50/80 via-slate-50 to-teal-50/70 px-4 py-8">
      {/* Decorative background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-emerald-200/25 blur-3xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-sky-200/25 blur-3xl"
      />

      <main
        aria-labelledby="login-heading"
        className="relative w-full max-w-md rounded-3xl border border-emerald-950/10 bg-white/95 p-6 shadow-[0_24px_70px_rgba(20,83,45,0.10)] backdrop-blur sm:p-8"
      >
        <header className="mb-8 text-center">
          {/* Wrapper keeps the logo centered even if BrandLogo sizing is inconsistent */}
          <div className="mb-6 flex w-full justify-center">
            <div className="flex h-10 w-full max-w-[320px] items-center justify-center">
              <BrandLogo className="mx-auto block h-auto max-h-20 max-w-full" />
            </div>
          </div>

          <p className="mb-1 text-sm font-medium text-emerald-700">
            Welcome back
          </p>

          <h1
            id="login-heading"
            className="text-xl font-bold tracking-tight text-slate-950 sm:text-[1.5rem]"
          >
            Sign in
          </h1>

          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-600">
            Access mission planning, drone monitoring, and mangrove
            analytics.
          </p>
        </header>

        {error ? (
          <div
            aria-live="polite"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700"
            role="alert"
          >
            {error}
          </div>
        ) : null}
        {successMessage ? <div className="success-message" role="status">{successMessage}</div> : null}

        <form className="space-y-5" onSubmit={submit}>
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-800">
              Email address
            </span>

            <input
              autoCapitalize="none"
              autoComplete="email"
              autoFocus
              className="
                block h-12 w-full rounded-xl border border-slate-300
                bg-white px-4 text-base text-slate-950 outline-none
                transition
                placeholder:text-slate-400
                hover:border-slate-400
                focus:border-emerald-600
                focus:ring-4
                focus:ring-emerald-100
                disabled:cursor-not-allowed
                disabled:bg-slate-100
                disabled:text-slate-500
                [&:-webkit-autofill]:shadow-[0_0_0_1000px_white_inset]
              "
              disabled={submitting}
              inputMode="email"
              name="email"
              placeholder="name@example.com"
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          {/* Styles the PasswordField descendants without changing its API */}
          <div
            className="
              [&_label]:block
              [&_label>span]:mb-2
              [&_label>span]:block
              [&_label>span]:text-sm
              [&_label>span]:font-semibold
              [&_label>span]:text-slate-800

              [&_input]:h-12
              [&_input]:w-full
              [&_input]:rounded-xl
              [&_input]:border
              [&_input]:border-slate-300
              [&_input]:bg-white
              [&_input]:px-4
              [&_input]:pr-12
              [&_input]:text-base
              [&_input]:text-slate-950
              [&_input]:outline-none
              [&_input]:transition
              [&_input]:placeholder:text-slate-400
              [&_input:hover]:border-slate-400
              [&_input:focus]:border-emerald-600
              [&_input:focus]:ring-4
              [&_input:focus]:ring-emerald-100

              [&_button]:rounded-lg
              [&_button]:text-slate-500
              [&_button:hover]:bg-slate-100
              [&_button:hover]:text-slate-700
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

          <div
            className="
              pt-1
              [&>button]:flex
              [&>button]:h-12
              [&>button]:w-full
              [&>button]:items-center
              [&>button]:justify-center
              [&>button]:gap-2
              [&>button]:rounded-xl
              [&>button]:shadow-[0_10px_24px_rgba(4,120,87,0.18)]
            "
          >
            <Button
              disabled={submitting}
              icon={
                <LogIn
                  aria-hidden="true"
                  size={18}
                />
              }
              type="submit"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </div>
        </form>

        <footer className="mt-7 border-t border-slate-200 pt-5 text-center">
          <p className="text-sm leading-6 text-slate-600">
            <Link className="font-semibold text-emerald-700 underline-offset-4 hover:underline" to="/forgot-password">Forgot your password?</Link>
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Need access? Ask a System Administrator for an account.
          </p>

          <p className="mt-2 text-xs leading-5 text-slate-500">
            Administrator?{" "}
            <Link
              className="font-semibold text-emerald-700 underline-offset-4 hover:underline"
              to="/admin/login"
            >
              Sign in here
            </Link>
          </p>
        </footer>
      </main>
    </div>
  );
}
