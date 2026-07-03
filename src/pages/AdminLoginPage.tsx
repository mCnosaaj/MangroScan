import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { useAuth } from "../context/AuthContext";
import { profilesService } from "../services/profilesService";
import { supabase } from "../services/supabaseClient";

export function AdminLoginPage() {
  const { signIn, signOut } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifiedAdmin, setVerifiedAdmin] = useState(false);

  if (verifiedAdmin) return <Navigate replace to="/" />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const { error: signInError } = await signIn(email, password);
    if (signInError) {
      setSubmitting(false);
      setError(signInError);
      return;
    }

    const { data } = await supabase.auth.getUser();
    const profile = data.user ? await profilesService.getById(data.user.id) : null;
    if (profile?.role !== "System Administrator") {
      await signOut();
      setSubmitting(false);
      setError("This account does not have administrator access.");
      return;
    }

    setSubmitting(false);
    setVerifiedAdmin(true);
  };

  return (
    <div className="auth-shell">
      <div className="auth-card auth-card--admin">
        <p className="eyebrow">MangroScan · Administrator Access</p>
        <h1>Administrator sign in</h1>
        <p className="auth-subtitle">Restricted to System Administrator accounts only.</p>
        {error ? <p className="auth-error">{error}</p> : null}
        <form onSubmit={submit}>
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
              autoComplete="current-password"
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <Button disabled={submitting} icon={<ShieldCheck size={16} />} type="submit">
            {submitting ? "Verifying..." : "Sign in as administrator"}
          </Button>
        </form>
        <p className="auth-card__footer">
          Not an administrator? <Link to="/login">Sign in here</Link>
        </p>
      </div>
    </div>
  );
}
