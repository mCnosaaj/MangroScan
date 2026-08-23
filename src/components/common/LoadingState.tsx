import { LoaderCircle } from "lucide-react";

export function LoadingState({ label = "Loading records", rows = 3, compact = false }: {
  label?: string;
  rows?: number;
  compact?: boolean;
}) {
  return <div aria-live="polite" className={`loading-state${compact ? " loading-state--compact" : ""}`} role="status">
    <div className="loading-state__label"><LoaderCircle aria-hidden="true" size={16}/><span>{label}</span></div>
    <div aria-hidden="true" className="loading-state__skeleton">
      {Array.from({ length: rows }, (_, index) => <span key={index}/>) }
    </div>
  </div>;
}
