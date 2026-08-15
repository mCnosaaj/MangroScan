import { RefreshCw, TriangleAlert } from "lucide-react";
import { usePlatform } from "../../context/PlatformContext";

export function ApiStatusBanner() {
  const { checking, error, refresh } = usePlatform();
  if (!error) return null;
  return <div className="api-status-banner" role="alert">
    <TriangleAlert aria-hidden="true" size={17} />
    <span>{error}</span>
    <button disabled={checking} onClick={() => void refresh()} type="button">
      <RefreshCw aria-hidden="true" size={15} /> {checking ? "Checking…" : "Retry"}
    </button>
  </div>;
}
