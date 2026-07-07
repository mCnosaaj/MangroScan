import { AlertTriangle } from "lucide-react";

export function ClassifierDisclaimer() {
  return (
    <section className="notice notice--warning">
      <AlertTriangle size={20} />
      <div>
        <strong>Manual species identification</strong>
        <p>
          MangroScan is not training or using a reliable species AI model here.
          Treat species labels as human-reviewed records that should be checked
          against roots, leaves, flowers, fruit, bark, habitat, and field truth.
        </p>
      </div>
    </section>
  );
}
