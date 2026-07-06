import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export const SET_PASSWORD_PENDING_KEY = "mangroscan-set-password-pending";

// Captured at module load, before supabase-js consumes and cleans the URL
// hash. Invited (and password-recovery) users arrive with a session but no
// password of their own, so they are routed to /set-password after landing.
if (typeof window !== "undefined" && /type=(invite|recovery)/.test(window.location.hash)) {
  window.sessionStorage.setItem(SET_PASSWORD_PENDING_KEY, "1");
}

export function ProtectedRoute() {
  const { user, profile, loading, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-loading" role="status">
        <strong>Checking session</strong>
        <span>Preparing your MangroScan workspace.</span>
      </div>
    );
  }
  if (!user) return <Navigate replace to="/login" />;
  if (profile && profile.status !== "active") {
    return (
      <div className="auth-loading" role="alert">
        <strong>Account is {profile.status}</strong>
        <span>Ask a System Administrator to reactivate your MangroScan access.</span>
        <button className="button button--primary button--md" type="button" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  const needsPassword = window.sessionStorage.getItem(SET_PASSWORD_PENDING_KEY) === "1";
  if (needsPassword && location.pathname !== "/set-password") {
    return <Navigate replace to="/set-password" />;
  }

  return <Outlet />;
}
