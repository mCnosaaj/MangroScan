import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

export function ProtectedRoute() {
  const { user, profile, loading, signOut } = useAuth();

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

  return <Outlet />;
}
