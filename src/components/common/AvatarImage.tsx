import { useState, useEffect } from "react";
import { User } from "lucide-react";
import { resolveStorageUrl } from "../../utils/storage";

export interface AvatarImageProps {
  src?: string | null;
  name?: string;
  size?: number;
  className?: string;
  alt?: string;
}

function getInitials(name?: string): string {
  if (!name || !name.trim()) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function AvatarImage({
  src,
  name = "User",
  size = 36,
  className = "",
  alt,
}: AvatarImageProps) {
  const [hasError, setHasError] = useState(false);
  const resolvedUrl = src ? resolveStorageUrl(src) : "";

  // Reset error when src changes
  useEffect(() => {
    setHasError(false);
  }, [src]);

  const initials = getInitials(name);
  const showImage = Boolean(resolvedUrl && !hasError);

  return (
    <div
      className={`avatar-image-container ${className}`}
      style={{
        width: size,
        height: size,
        minWidth: size,
        minHeight: size,
        borderRadius: "50%",
        overflow: "hidden",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "var(--surface-muted, #f3f4f6)",
        color: "var(--text-muted, #4b5563)",
        fontWeight: 600,
        fontSize: Math.max(11, Math.round(size * 0.38)),
        userSelect: "none",
        border: "1px solid var(--border-subtle, rgba(0,0,0,0.08))",
        position: "relative",
      }}
    >
      {showImage ? (
        <img
          src={resolvedUrl}
          alt={alt ?? `${name}'s profile photo`}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
          }}
          onError={() => setHasError(true)}
        />
      ) : initials !== "?" ? (
        <span aria-hidden="true" style={{ letterSpacing: "-0.02em" }}>
          {initials}
        </span>
      ) : (
        <User size={Math.round(size * 0.55)} aria-hidden="true" />
      )}
    </div>
  );
}
