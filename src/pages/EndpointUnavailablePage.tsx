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
    description={status === "Testing" ? "Backend testing is still in progress and the API manual does not authorize frontend calls yet. MangroScan will not use an undocumented fallback for this workflow." : "The backend service endpoint is currently unavailable. MangroScan will not use unverified mock data for this workflow."}
    primaryAction={<Button icon={<ArrowLeft size={16}/>} onClick={() => navigate(-1)}>Go back</Button>}
  />;
}
