import { AlertTriangle } from "lucide-react";

export function ClassifierDisclaimer() {
  return (
    <section className="notice notice--warning">
      <AlertTriangle size={20} />
      <div>
        <strong>Interim classifier</strong>
        <p>
          Species results currently come from the general-purpose Pl@ntNet plant
          identification API, not a model trained specifically on mangrove
          species. Treat results as a starting point until MangroScan's own
          trained classifier is available.
        </p>
      </div>
    </section>
  );
}
