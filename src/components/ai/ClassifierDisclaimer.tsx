import { AlertTriangle } from "lucide-react";

export function ClassifierDisclaimer() {
  return (
    <section className="notice notice--warning">
      <AlertTriangle size={20} />
      <div>
        <strong>AI predictions require scientific review</strong>
        <p>
          Species predictions come from the registered MangroScan FastAPI classifier.
          Preserve the original prediction and verify uncertain results against roots,
          leaves, flowers, fruit, bark, habitat, and field ground truth.
        </p>
      </div>
    </section>
  );
}
