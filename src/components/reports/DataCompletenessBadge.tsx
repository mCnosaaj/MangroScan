import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { DataCompletenessItem } from "../../types";

interface DataCompletenessBadgeProps {
  score?: number;
  checks?: DataCompletenessItem[];
  showDetails?: boolean;
}

export function DataCompletenessBadge({ score = 100, checks = [], showDetails = false }: DataCompletenessBadgeProps) {
  const isHealthy = score >= 90;
  const isWarning = score >= 60 && score < 90;

  const badgeColorClass = isHealthy
    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
    : isWarning
      ? "bg-amber-50 text-amber-800 border-amber-300"
      : "bg-rose-50 text-rose-800 border-rose-300";

  return (
    <div className="flex flex-col gap-2">
      <div className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-xs font-medium ${badgeColorClass}`}>
        {isHealthy ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        ) : (
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
        )}
        <span>Data Completeness: <strong>{score}%</strong></span>
      </div>

      {showDetails && checks.length > 0 && (
        <div className="space-y-2 mt-2 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
          <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-sky-600" />
            Data Quality & Completeness Audit
          </div>
          {checks.map((check) => (
            <div key={check.key} className="flex items-start gap-2 text-slate-600">
              {check.passed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              ) : check.severity === "critical" ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <strong className={check.passed ? "text-slate-800" : "text-amber-800"}>{check.label}:</strong>{" "}
                {check.message}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
