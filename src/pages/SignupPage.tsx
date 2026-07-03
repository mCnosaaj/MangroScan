import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { useAuth } from "../context/AuthContext";

export function SignupPage() {
  const { user, signUp } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate replace to="/" />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error: signUpError } = await signUp(email, password, name);
    setSubmitting(false);
    if (signUpError) setError(signUpError);
    else setSubmitted(true);
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">MangroScan</p>
        <h1>Create an account</h1>
        <p className="auth-subtitle">
          New accounts start with Viewer / Guest access until an administrator
          assigns a role.
        </p>
        {error ? <p className="auth-error">{error}</p> : null}
        {submitted ? (
          <p className="auth-error" style={{ background: "var(--primary-soft)", color: "var(--text)" }}>
            Check your email to confirm your account, then sign in.
          </p>
        ) : (
          <form onSubmit={submit}>
            <label className="field">
              <span>Full name</span>
              <input required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                autoComplete="email"
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                autoComplete="new-password"
                minLength={6}
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <Button disabled={submitting} icon={<UserPlus size={16} />} type="submit">
              {submitting ? "Creating account..." : "Create account"}
            </Button>
          </form>
        )}
        <p className="auth-card__footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
