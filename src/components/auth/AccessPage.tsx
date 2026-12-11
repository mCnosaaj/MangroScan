import { useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrandLogo } from "../common/BrandLogo";
import "../../styles/access.css";

interface AccessPageProps {
  title: string;
  description?: string;
  children: ReactNode;
  mode?: "sign-in" | "application";
}

export function AccessPage({ title, description, children, mode = "application" }: AccessPageProps) {
  const headingId = useId();

  return (
    <div className={`access-page access-page--${mode}`}>
      {mode === "sign-in" && (
        <aside aria-label="Mangrove research and monitoring" className="access-landscape">
          <p>Field surveys and<br />mangrove research</p>
        </aside>
      )}
      <main aria-labelledby={headingId} className="access-content">
        <header className="access-header">
          <div className="access-brand-row">
            <BrandLogo className="access-logo" />
            {mode === "application" && <Link to="/login">Back to sign in</Link>}
          </div>
          <h1 id={headingId}>{title}</h1>
          {description && <p>{description}</p>}
        </header>
        {children}
      </main>
    </div>
  );
}
