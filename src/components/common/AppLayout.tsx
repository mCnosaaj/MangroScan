import type { HTMLAttributes, PropsWithChildren, ReactNode } from "react";

type BaseProps = PropsWithChildren<HTMLAttributes<HTMLElement>>;

export function AppCard({ children, className = "", ...props }: BaseProps) {
  return <article className={`app-card ${className}`} {...props}>{children}</article>;
}

export function AppSection({
  actions,
  children,
  className = "",
  description,
  title,
  ...props
}: BaseProps & { actions?: ReactNode; description?: string; title?: string }) {
  return <section className={`app-section ${className}`} {...props}>
    {title || description || actions ? <header className="app-section__header">
      <div>{title ? <h2>{title}</h2> : null}{description ? <p>{description}</p> : null}</div>
      {actions ? <div className="app-section__actions">{actions}</div> : null}
    </header> : null}
    <div className="app-section__body">{children}</div>
  </section>;
}
