import { useState, useRef, useEffect, type DragEvent, type ChangeEvent } from "react";
import { Camera, UploadCloud, Trash2, Loader2, CheckCircle2 } from "lucide-react";
import { resolveStorageUrl } from "../../utils/storage";

export interface AvatarUploadFieldProps {
  id?: string;
  value?: string | null;
  name?: string;
  previewUrl?: string | null;
  isRemoved?: boolean;
  onFileSelect?: (file: File | null) => void;
  onRemove?: () => void;
  onChange?: (filePath: string) => void;
  maxSizeMb?: number;
  disabled?: boolean;
  isSaving?: boolean;
  externalError?: string | null;
}

export function AvatarUploadField({
  id = "avatar-upload",
  value,
  name = "User",
  previewUrl,
  isRemoved = false,
  onFileSelect,
  onRemove,
  onChange,
  maxSizeMb = 5,
  disabled = false,
  isSaving = false,
  externalError,
}: AvatarUploadFieldProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stagedUrl, setStagedUrl] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clean up staged object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (stagedUrl) {
        URL.revokeObjectURL(stagedUrl);
      }
    };
  }, [stagedUrl]);

  // Reset internal staged preview only when explicitly removed
  useEffect(() => {
    if (isRemoved) {
      if (stagedUrl) {
        URL.revokeObjectURL(stagedUrl);
        setStagedUrl(null);
      }
    }
  }, [isRemoved, stagedUrl]);

  // Priority: isRemoved → explicit previewUrl string → stagedUrl → persisted value
  const activePreview = isRemoved
    ? null
    : previewUrl || stagedUrl || (value ? resolveStorageUrl(value) : null);

  // Reset image load error when preview target changes
  useEffect(() => {
    setImageLoadError(false);
  }, [activePreview]);

  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "U";

  const validateAndStageFile = async (file: File) => {
    setError(null);

    if (!file || file.size === 0) {
      setError("The selected file is empty.");
      return;
    }

    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    const fileType = file.type.toLowerCase();
    const fileExt = file.name.split(".").pop()?.toLowerCase();
    const validExts = ["jpg", "jpeg", "png", "webp"];

    if (!validTypes.includes(fileType) && (!fileExt || !validExts.includes(fileExt))) {
      setError("Invalid image format. Allowed formats: PNG, JPG, or WebP.");
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setError(`File size (${sizeMb}MB) exceeds the maximum allowed limit of ${maxSizeMb}MB.`);
      return;
    }

    // Verify file is a valid decodable image
    try {
      await new Promise<void>((resolve, reject) => {
        const img = new Image();
        const testUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(testUrl);
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(testUrl);
          reject(new Error("File appears to be corrupted or not a readable image."));
        };
        img.src = testUrl;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to read image file.");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    // Validation passed: create local preview and stage without sending API request
    if (stagedUrl) {
      URL.revokeObjectURL(stagedUrl);
    }
    const localUrl = URL.createObjectURL(file);
    setStagedUrl(localUrl);

    if (onFileSelect) {
      onFileSelect(file);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isSaving) {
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
    if (disabled || isSaving) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void validateAndStageFile(file);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void validateAndStageFile(file);
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (stagedUrl) {
      URL.revokeObjectURL(stagedUrl);
      setStagedUrl(null);
    }
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    onFileSelect?.(null);
    onRemove?.();
    onChange?.("");
  };

  const triggerSelect = () => {
    if (!disabled && !isSaving) {
      fileInputRef.current?.click();
    }
  };

  const displayedError = error || externalError;
  const isStaged = Boolean(stagedUrl || (previewUrl && previewUrl !== (value ? resolveStorageUrl(value) : null)));

  return (
    <div className="account-avatar-card">
      <input
        ref={fileInputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }}
        onChange={handleFileChange}
        disabled={disabled || isSaving}
      />

      <div
        className={`account-avatar-interactive ${isDragging ? "is-dragging" : ""} ${isSaving ? "is-uploading" : ""}`}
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
          {activePreview && !imageLoadError ? (
            <img
              src={activePreview}
              alt={`${name}'s avatar`}
              className="account-avatar-img"
              onError={() => setImageLoadError(true)}
            />
          ) : (
            <div className="account-avatar-fallback">
              <span>{initials}</span>
            </div>
          )}

          {/* Hover / Drag Overlay */}
          <div className="account-avatar-overlay">
            {isSaving ? (
              <div className="account-avatar-overlay__content">
                <Loader2 size={24} className="avatar-spin" />
                <span>Saving…</span>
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
            Drag and drop a new picture, or browse your files. Photo changes will be applied when saving your profile.
          </p>
          <span className="account-avatar-hint">
            PNG, JPG, or WebP · Up to {maxSizeMb}MB
          </span>

          {isStaged && !isRemoved && (
            <div>
              <span className="account-avatar-staged-badge">
                <CheckCircle2 size={13} />
                Photo staged (click Save Profile Changes to apply)
              </span>
            </div>
          )}

          {isRemoved && (
            <div>
              <span className="account-avatar-removed-badge">
                <Trash2 size={13} />
                Photo marked for removal
              </span>
            </div>
          )}
        </div>

        <div className="account-avatar-actions">
          <button
            type="button"
            className="button button--outline button--sm"
            onClick={triggerSelect}
            disabled={disabled || isSaving}
          >
            <Camera size={14} />
            <span>{activePreview ? "Choose Different" : "Upload New"}</span>
          </button>
          {activePreview ? (
            <button
              type="button"
              className="button button--ghost button--sm account-avatar-remove-btn"
              onClick={handleRemove}
              disabled={disabled || isSaving}
              title="Remove profile photo"
            >
              <Trash2 size={14} />
              <span>Remove</span>
            </button>
          ) : null}
        </div>

        {displayedError && (
          <p className="account-avatar-error" role="alert">
            {displayedError}
          </p>
        )}
      </div>
    </div>
  );
}

