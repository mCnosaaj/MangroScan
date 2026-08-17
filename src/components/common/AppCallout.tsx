import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";

export type CalloutTone = "info" | "success" | "warning" | "error";

export interface AppCalloutProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  children?: ReactNode;
  className?: string;
  description?: ReactNode;
  icon?: LucideIcon | ReactNode;
  title?: ReactNode;
  tone?: CalloutTone;
}

const DEFAULT_ICONS: Record<CalloutTone, LucideIcon> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
};

export function AppCallout({
  children,
  className = "",
  description,
  icon,
  title,
  tone = "info",
  ...props
}: AppCalloutProps) {
  const role = tone === "error" || tone === "warning" ? "alert" : "status";

  const renderIcon = () => {
    if (icon) {
      if (typeof icon === "function") {
        const IconComponent = icon as LucideIcon;
        return <IconComponent aria-hidden="true" className="app-callout__icon" size={18} />;
      }
      return <span aria-hidden="true" className="app-callout__icon">{icon}</span>;
    }
    const DefaultIcon = DEFAULT_ICONS[tone];
    return <DefaultIcon aria-hidden="true" className="app-callout__icon" size={18} />;
  };

  return (
    <div
      className={`app-callout app-callout--${tone} ${className}`}
      role={role}
      {...props}
    >
      <div className="app-callout__aside">{renderIcon()}</div>
      <div className="app-callout__content">
        {title ? <strong className="app-callout__title">{title}</strong> : null}
        {description ? <p className="app-callout__description">{description}</p> : null}
        {children}
      </div>
    </div>
  );
}
