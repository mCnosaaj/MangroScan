import { useState, useRef, type DragEvent, type ChangeEvent } from "react";
import { Camera, UploadCloud, Trash2, Loader2 } from "lucide-react";
import { uploadService } from "../../services/uploadService";
import { resolveStorageUrl } from "../../utils/storage";

interface AvatarUploadFieldProps {
  id?: string;
  value?: string | null;
  name?: string;
  onChange: (filePath: string) => void;
  maxSizeMb?: number;
  disabled?: boolean;
}

export function AvatarUploadField({
  id = "avatar-upload",
  value,
  name = "User",
  onChange,
  maxSizeMb = 5,
  disabled = false,
}: AvatarUploadFieldProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewOverride, setPreviewOverride] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePreview = previewOverride || (value ? resolveStorageUrl(value) : null);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "U";

  const processFile = async (file: File) => {
    setError(null);

    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }

    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`File exceeds ${maxSizeMb}MB maximum limit.`);
      return;
    }

    const localUrl = URL.createObjectURL(file);
    setPreviewOverride(localUrl);
    setIsUploading(true);

    try {
      const result = await uploadService.uploadImage(file, "profile");
      onChange(result.file_path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload avatar photo.");
      setPreviewOverride(null);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isUploading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled || isUploading) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    setPreviewOverride(null);
    onChange("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const triggerSelect = () => {
    if (!disabled && !isUploading) {
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="account-avatar-card">
      <input
        ref={fileInputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
        onChange={handleFileChange}
        disabled={disabled || isUploading}
      />

      <div
        className={`account-avatar-interactive ${isDragging ? "is-dragging" : ""} ${isUploading ? "is-uploading" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={triggerSelect}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            triggerSelect();
          }
        }}
        aria-label="Upload profile photo"
      >
        <div className="account-avatar-circle">
          {activePreview ? (
            <img
              src={activePreview}
              alt={`${name}'s avatar`}
              className="account-avatar-img"
            />
          ) : (
            <div className="account-avatar-fallback">
              <span>{initials}</span>
            </div>
          )}

          {/* Hover / Drag Overlay */}
          <div className="account-avatar-overlay">
            {isUploading ? (
              <div className="account-avatar-overlay__content">
                <Loader2 size={24} className="avatar-spin" />
                <span>Uploading…</span>
              </div>
            ) : isDragging ? (
              <div className="account-avatar-overlay__content">
                <UploadCloud size={26} />
                <span>Drop photo</span>
              </div>
            ) : (
              <div className="account-avatar-overlay__content">
                <Camera size={24} />
                <span>Change</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="account-avatar-meta">
        <div className="account-avatar-meta__info">
          <strong className="account-avatar-title">Profile Photo</strong>
          <p className="account-avatar-desc">
            Drag and drop a new picture, or browse your files.
          </p>
          <span className="account-avatar-hint">
            PNG, JPG, or WebP · Up to {maxSizeMb}MB
          </span>
        </div>

        <div className="account-avatar-actions">
          <button
            type="button"
            className="button button--outline button--sm"
            onClick={triggerSelect}
            disabled={disabled || isUploading}
          >
            <Camera size={14} />
            <span>Upload New</span>
          </button>
          {activePreview ? (
            <button
              type="button"
              className="button button--ghost button--sm account-avatar-remove-btn"
              onClick={handleRemove}
              disabled={disabled || isUploading}
              title="Remove profile photo"
            >
              <Trash2 size={14} />
              <span>Remove</span>
            </button>
          ) : null}
        </div>

        {error && (
          <p className="account-avatar-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
