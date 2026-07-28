import { ArrowLeft, LayoutDashboard } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FullPageState } from "../components/feedback/FullPageState";
import { useAuth } from "../context/AuthContext";
import { ROLE_LABEL } from "../lib/authz";

export function UnauthorizedPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const role = profile?.role ? (ROLE_LABEL[profile.role] ?? profile.role.replaceAll("_", " ")) : "current";
  return <FullPageState
    code="403"
    eyebrow="Access control"
    title="You do not have permission to view this page"
    description={`Your ${role} role does not include access to this workspace. No data has been changed.`}
    primaryAction={<Button icon={<LayoutDashboard size={16}/>} onClick={() => navigate("/")}>Return to dashboard</Button>}
    secondaryAction={<Button icon={<ArrowLeft size={16}/>} onClick={() => navigate(-1)} variant="outline">Go back</Button>}
  />;
}
