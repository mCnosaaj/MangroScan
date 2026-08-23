import { Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  title = "No records match this view",
  description,
  action,
  icon: Icon = Inbox,
  compact = false,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  compact?: boolean;
}) {
  return <div className={`app-empty-state${compact ? " app-empty-state--compact" : ""}`}>
    <span className="app-empty-state__icon"><Icon aria-hidden="true" size={22}/></span>
    <strong>{title}</strong>
    {description ? <p>{description}</p> : null}
    {action ? <div className="app-empty-state__action">{action}</div> : null}
  </div>;
}
