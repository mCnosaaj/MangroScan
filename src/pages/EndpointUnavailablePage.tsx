import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FullPageState } from "../components/feedback/FullPageState";

export function EndpointUnavailablePage({ endpointIds, feature }: { endpointIds: string; feature: string }) {
  const navigate = useNavigate();
  return <FullPageState
    code="Under Construction"
    eyebrow={`API endpoints ${endpointIds}`}
    title={`${feature} is not available yet`}
    description="The approved Laravel endpoint is blocked or not implemented. MangroScan will not use Supabase, mock data, or an undocumented fallback for this workflow."
    primaryAction={<Button icon={<ArrowLeft size={16}/>} onClick={() => navigate(-1)}>Go back</Button>}
  />;
}
