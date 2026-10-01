import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Modal } from "./Modal";
import { Button } from "./Button";

export interface ConfirmDeleteModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  title?: string;
  itemName?: string;
  itemType?: string;
  warningMessage?: string;
  message?: string;
  loading?: boolean;
}

export function ConfirmDeleteModal({
  open,
  onClose,
  onConfirm,
  title = "Confirm Deletion",
  itemName,
  itemType = "item",
  warningMessage,
  message,
  loading: externalLoading,
}: ConfirmDeleteModalProps) {
  const [internalLoading, setInternalLoading] = useState(false);
  const loading = externalLoading ?? internalLoading;
  const effectiveWarning = message || warningMessage || "This action will soft-delete the record and archive it from all active operations.";
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setInternalLoading(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete item.");
    } finally {
      setInternalLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title}
      eyebrow="Soft delete confirmation"
      size="sm"
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, width: "100%" }}>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            style={{ backgroundColor: "var(--danger, #dc2626)", borderColor: "var(--danger, #dc2626)" }}
            onClick={() => void handleConfirm()}
            disabled={loading}
            icon={loading ? <Loader2 size={16} className="avatar-spin" /> : <Trash2 size={16} />}
          >
            {loading ? "Deleting…" : `Delete ${itemType}`}
          </Button>
        </div>
      }
    >
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start", padding: "8px 0" }}>
        <div
          style={{
            flexShrink: 0,
            width: 40,
            height: 40,
            borderRadius: "50%",
            backgroundColor: "rgba(220, 38, 38, 0.12)",
            color: "var(--danger, #dc2626)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <AlertTriangle size={22} />
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: "0 0 8px 0", fontSize: 14, color: "var(--text, #1f2937)", lineHeight: 1.5 }}>
            Are you sure you want to remove {itemName ? <strong>"{itemName}"</strong> : `this ${itemType}`}?
          </p>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted, #6b7280)", lineHeight: 1.4 }}>
            {effectiveWarning}
          </p>
          {error && (
            <div
              style={{
                marginTop: 12,
                padding: "8px 12px",
                borderRadius: 6,
                backgroundColor: "rgba(220, 38, 38, 0.08)",
                border: "1px solid rgba(220, 38, 38, 0.2)",
                color: "var(--danger, #dc2626)",
                fontSize: 13,
              }}
              role="alert"
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
