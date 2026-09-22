import { apiTokenStore } from "../api/tokenStore";
import type { UserResource } from "../types";

export interface UploadResult {
  file_path: string;
  url: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export const uploadService = {
  /**
   * Upload an image to the backend and obtain the persistent relative file path
   * and resolved storage URL.
   */
  async uploadImage(file: File, type: "drone" | "profile" = "drone"): Promise<UploadResult> {
    const formData = new FormData();
    formData.append("image", file);
    formData.append("type", type);

    const token = apiTokenStore.getAccessToken();
    const baseUrl = (import.meta.env?.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
    const response = await fetch(`${baseUrl}/uploads/image`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const message =
        err?.error?.details?.image?.[0] ||
        err?.error?.message ||
        err?.message ||
        `Image upload failed with status ${response.status}`;
      throw new Error(message);
    }

    const payload = await response.json();
    return payload.data as UploadResult;
  },

  /**
   * Upload and immediately assign a user's avatar.
   */
  async uploadUserAvatar(userId: string, file: File): Promise<UserResource> {
    const formData = new FormData();
    formData.append("image", file);

    const token = apiTokenStore.getAccessToken();
    const baseUrl = (import.meta.env?.VITE_API_BASE_URL ?? "").trim().replace(/\/+$/, "");
    const response = await fetch(`${baseUrl}/users/${userId}/avatar`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const message =
        err?.error?.details?.image?.[0] ||
        err?.error?.message ||
        err?.message ||
        `Avatar upload failed with status ${response.status}`;
      throw new Error(message);
    }

    const payload = await response.json();
    return payload.data as UserResource;
  },
};
