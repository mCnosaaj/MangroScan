import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FullPageState } from "../components/feedback/FullPageState";

export function EndpointUnavailablePage({ endpointIds, feature, status = "Under Construction" }: { endpointIds: string; feature: string; status?: "Under Construction" | "Testing" }) {
  const navigate = useNavigate();
  return <FullPageState
    code={status}
    eyebrow={`API endpoints ${endpointIds}`}
    title={`${feature} is not available yet`}
    description={status === "Testing" ? "Backend testing is still in progress and the API manual does not authorize frontend calls yet. MangroScan will not use an undocumented fallback for this workflow." : "The approved Laravel endpoint is blocked or not implemented. MangroScan will not use Supabase, mock data, or an undocumented fallback for this workflow."}
    primaryAction={<Button icon={<ArrowLeft size={16}/>} onClick={() => navigate(-1)}>Go back</Button>}
  />;
}
