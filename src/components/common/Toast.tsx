import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { Button } from "./Button";

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
};

export function Toast() {
  const { toast, closeToast } = useApp();
  if (!toast) return null;
  const Icon = icons[toast.type];

  return (
    <div
      aria-live={toast.type === "error" ? "assertive" : "polite"}
      className={`toast toast--${toast.type}`}
      role={toast.type === "error" ? "alert" : "status"}
    >
      <Icon size={19} />
      <span>{toast.message}</span>
      <Button
        aria-label="Dismiss message"
        icon={<X size={16} />}
        onClick={closeToast}
        size="icon"
        variant="ghost"
      />
    </div>
  );
}
