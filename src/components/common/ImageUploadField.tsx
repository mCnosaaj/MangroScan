import { useState, useRef, type DragEvent, type ChangeEvent } from "react";
import { UploadCloud, X, Loader2 } from "lucide-react";
import { uploadService } from "../../services/uploadService";
import { resolveStorageUrl } from "../../utils/storage";

interface ImageUploadFieldProps {
  id?: string;
  label?: string;
  value?: string | null;
  onChange: (filePath: string) => void;
  uploadType?: "drone" | "profile";
  className?: string;
  maxSizeMb?: number;
  helperText?: string;
  aspectRatio?: "square" | "landscape";
}

export function ImageUploadField({
  id = "image-upload",
  label,
  value,
  onChange,
  uploadType = "drone",
  className = "",
  maxSizeMb = 10,
  helperText = "PNG, JPG, or WebP up to 10MB",
  aspectRatio = "landscape",
}: ImageUploadFieldProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewOverride, setPreviewOverride] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activePreview = !imageLoadError ? (previewOverride || (value ? resolveStorageUrl(value) : null)) : null;

  const processFile = async (file: File) => {
    setError(null);

    // Validate type
    const validTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      setError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }

    // Validate size
    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`File is too large. Maximum size is ${maxSizeMb}MB.`);
      return;
    }

    // Generate local preview immediately for great UX
    const localUrl = URL.createObjectURL(file);
    setPreviewOverride(localUrl);
    setIsUploading(true);

    try {
      const result = await uploadService.uploadImage(file, uploadType);
      onChange(result.file_path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload image.");
      setPreviewOverride(null);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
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
    fileInputRef.current?.click();
  };

  return (
    <div className={`image-upload-field ${className}`}>
      {label && (
        <label className="image-upload-field__label" htmlFor={id}>
          {label}
        </label>
      )}

      <div
        id={id}
        className={`image-upload-zone ${isDragging ? "is-dragging" : ""} ${activePreview ? "has-preview" : ""} ${aspectRatio === "square" ? "is-square" : ""}`}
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
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="image-upload-zone__input"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />

        {activePreview ? (
          <div className="image-upload-preview">
            <img
              src={activePreview}
              alt="Preview"
              className="image-upload-preview__img"
              onError={() => {
                setImageLoadError(true);
              }}
            />
            {isUploading && (
              <div className="image-upload-overlay" aria-live="polite">
                <Loader2 className="spinner" size={24} />
                <span>Uploading…</span>
              </div>
            )}
            <div className="image-upload-preview__actions">
              <button
                type="button"
                className="image-upload-preview__remove"
                onClick={handleRemove}
                title="Remove image"
                aria-label="Remove image"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        ) : (
          <div className="image-upload-prompt">
            {isUploading ? (
              <div className="image-upload-prompt__loading">
                <Loader2 className="spinner" size={24} />
                <span>Uploading image…</span>
              </div>
            ) : (
              <>
                <div className="image-upload-prompt__icon">
                  <UploadCloud size={24} />
                </div>
                <div className="image-upload-prompt__text">
                  <strong>Click or drag image here</strong>
                  <small>{helperText}</small>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {error && (
        <p className="image-upload-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
