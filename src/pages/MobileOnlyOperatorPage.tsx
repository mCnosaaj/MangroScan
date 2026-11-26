import { LogOut, Smartphone } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FullPageState } from "../components/feedback/FullPageState";
import { useAuth } from "../context/AuthContext";

export function MobileOnlyOperatorPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  return (
    <FullPageState
      code="Mobile"
      eyebrow="Field Operations"
      title="Drone Operator Workspace Is Mobile-Only"
      description="Drone Operator accounts run flight checklists, telemetry sync, and field uploads through the MangroScan Mobile App. Sign out to switch to a Researcher, Environmental Specialist, or Administrator web account."
      primaryAction={
        <Button
          icon={<LogOut size={16} />}
          onClick={() => void signOut().then(() => navigate("/login", { replace: true }))}
        >
          Sign out
        </Button>
      }
      secondaryAction={
        <Button
          icon={<Smartphone size={16} />}
          onClick={() => navigate("/account/settings")}
          variant="outline"
        >
          Account settings
        </Button>
      }
    />
  );
}
