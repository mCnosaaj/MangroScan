import { Activity, type LucideIcon } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string;
  detail?: string;
  icon?: LucideIcon;
  accent?: "green" | "cyan" | "gold" | "red";
  tone?: "green" | "cyan" | "gold" | "red";
  progress?: number;
}

export function StatCard({
  label,
  value,
  detail,
  icon: Icon = Activity,
  accent = "green",
  tone,
  progress,
}: StatCardProps) {
  return (
    <article className={`stat-card stat-card--${tone ?? accent}`}>
      <div className="stat-card__top">
        <span className="eyebrow">{label}</span>
        <span className="stat-card__icon">
          <Icon size={18} />
        </span>
      </div>
      <strong>{value}</strong>
      <p>{detail}</p>
      {progress !== undefined ? (
        <div className="progress" aria-label={`${label} ${progress}%`}>
          <span style={{ width: `${progress}%` }} />
        </div>
      ) : null}
    </article>
  );
}
