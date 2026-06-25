import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="not-found">
      <span className="eyebrow">404 · Unknown sector</span>
      <h1>This dashboard route was not found.</h1>
      <Button icon={<ArrowLeft size={17} />} onClick={() => navigate("/")}>
        Return to Map Explorer
      </Button>
    </div>
  );
}
