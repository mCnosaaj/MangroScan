import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { hasAnyRole, type AppRole } from "../../lib/authz";

export function RoleRoute({ allowed }: { allowed: readonly AppRole[] }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (!profile || !hasAnyRole(profile.role, allowed)) {
    return <Navigate replace state={{ from: location.pathname }} to="/unauthorized" />;
  }

  return <Outlet />;
}
