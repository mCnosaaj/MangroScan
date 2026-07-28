import { ArrowLeft, LayoutDashboard } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FullPageState } from "../components/feedback/FullPageState";

export function NotFoundPage() {
  const navigate = useNavigate();
  return <FullPageState
    code="404"
    eyebrow="Navigation"
    title="Page not found"
    description="The requested MangroScan workspace does not exist or may have moved."
    primaryAction={<Button icon={<LayoutDashboard size={16}/>} onClick={() => navigate("/")}>Return to dashboard</Button>}
    secondaryAction={<Button icon={<ArrowLeft size={16}/>} onClick={() => navigate(-1)} variant="outline">Go back</Button>}
  />;
}
