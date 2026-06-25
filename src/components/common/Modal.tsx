import { X } from "lucide-react";
import { useEffect, type PropsWithChildren } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";

interface ModalProps extends PropsWithChildren {
  open: boolean;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg";
  onClose: () => void;
}

export function Modal({
  open,
  title,
  description,
  size = "md",
  onClose,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [onClose, open]);

  if (!open) return null;

  return createPortal(
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        aria-describedby={description ? "modal-description" : undefined}
        aria-labelledby="modal-title"
        aria-modal="true"
        className={`modal modal--${size}`}
        role="dialog"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal__header">
          <div>
            <p className="eyebrow">MANGROSCAN operations</p>
            <h2 id="modal-title">{title}</h2>
            {description ? (
              <p className="modal__description" id="modal-description">
                {description}
              </p>
            ) : null}
          </div>
          <Button
            aria-label="Close dialog"
            icon={<X size={19} />}
            onClick={onClose}
            size="icon"
            variant="ghost"
          />
        </header>
        <div className="modal__content">{children}</div>
      </section>
    </div>,
    document.body,
  );
}
