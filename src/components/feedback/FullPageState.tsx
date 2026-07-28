import type { ReactNode } from "react";

interface FullPageStateProps {
  code?: string;
  eyebrow: string;
  title: string;
  description: string;
  primaryAction: ReactNode;
  secondaryAction?: ReactNode;
}

export function FullPageState({
  code, eyebrow, title, description, primaryAction, secondaryAction,
}: FullPageStateProps) {
  return <main className="full-page-state">
    <section className="full-page-state__card">
      <div className="full-page-state__mark" aria-hidden="true">
        <span/><span/><span/>
      </div>
      <span className="eyebrow">{eyebrow}</span>
      {code && <strong className="full-page-state__code">{code}</strong>}
      <h1>{title}</h1>
      <p>{description}</p>
      <div className="full-page-state__actions">{primaryAction}{secondaryAction}</div>
    </section>
  </main>;
}
