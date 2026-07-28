import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { hasEveryPermission, type PermissionCode } from "../../lib/authz";

export function PermissionRoute({ required }: { required: readonly PermissionCode[] }) {
  const { profile, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!profile || !hasEveryPermission(profile.permissions, required)) {
    return <Navigate replace state={{ from: location.pathname }} to="/unauthorized" />;
  }
  return <Outlet />;
}
