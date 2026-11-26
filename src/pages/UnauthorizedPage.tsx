import { ArrowLeft, LayoutDashboard, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FullPageState } from "../components/feedback/FullPageState";
import { useAuth } from "../context/AuthContext";
import { APP_ROLE, ROLE_LABEL } from "../lib/authz";

export function UnauthorizedPage() {
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const isOperator = profile?.role === APP_ROLE.droneOperator;
  const role = profile?.role ? (ROLE_LABEL[profile.role] ?? profile.role.replaceAll("_", " ")) : "current";
  return <FullPageState
    code="403"
    eyebrow="Access control"
    title="You do not have permission to view this page"
    description={
      isOperator
        ? "Drone Operator workflows run in the MangroScan Mobile App. This web workspace requires Researcher, Environmental Specialist, or Administrator access."
        : `Your ${role} role does not include access to this workspace. No data has been changed.`
    }
    primaryAction={
      isOperator
        ? <Button icon={<LogOut size={16} />} onClick={() => void signOut().then(() => navigate("/login", { replace: true }))}>Sign out</Button>
        : <Button icon={<LayoutDashboard size={16}/>} onClick={() => navigate("/")}>Return to dashboard</Button>
    }
    secondaryAction={<Button icon={<ArrowLeft size={16}/>} onClick={() => navigate(-1)} variant="outline">Go back</Button>}
  />;
}
