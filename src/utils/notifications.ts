import type { Notification } from "../types";

export type NotificationCategory = "approvals" | "uploads" | "processing" | "validation" | "general";

const FILE_NAME_PATTERN = /(?:[\w()[\]{} -]{8,}\.(?:jpe?g|png|tiff?|webp|mp4|mov|csv|zip|las|laz))(?!\w)/gi;

export function truncateFilename(value: string, maximum = 38): string {
  if (value.length <= maximum) return value;
  const extensionIndex = value.lastIndexOf(".");
  const extension = extensionIndex > 0 ? value.slice(extensionIndex) : "";
  const stemLength = Math.max(12, maximum - extension.length - 1);
  return `${value.slice(0, stemLength)}…${extension}`;
}

export function truncateFilenames(value: string): string {
  return value.replace(FILE_NAME_PATTERN, (filename) => truncateFilename(filename.trim()));
}

export function notificationSummary(notification: Notification, maximum = 170): string {
  const readable = truncateFilenames(notification.message.replace(/\s+/g, " ").trim());
  return readable.length <= maximum ? readable : `${readable.slice(0, maximum - 1).trimEnd()}…`;
}

export function notificationCategory(notification: Notification): NotificationCategory {
  const event = `${notification.eventType ?? ""} ${notification.title}`.toLowerCase();
  if (/approval|approved|rejected|changes_requested|submitted/.test(event)) return "approvals";
  if (/processing|inference|detection|classification|ai_/.test(event)) return "processing";
  if (/validation|ground_truth|validated/.test(event)) return "validation";
  if (/upload|media|asset|capture/.test(event)) return "uploads";
  return "general";
}

export function notificationActionLabel(notification: Notification): string {
  const category = notificationCategory(notification);
  const event = `${notification.eventType ?? ""} ${notification.title}`.toLowerCase();
  if (category === "processing" && /failed|error/.test(event)) return "Review processing job";
  if (category === "processing" && /complete|ready|success/.test(event)) return "Review results";
  if (category === "approvals" && /flight|sortie/.test(event)) return "Review flight";
  if (category === "approvals") return "Open mission";
  if (category === "validation") return "Review validation";
  if (category === "uploads") return "Review asset";
  return "Open details";
}

export function notificationContext(notification: Notification): string[] {
  const metadata = notification.metadata ?? {};
  const mission = metadata.mission_code ?? metadata.missionCode ?? metadata.mission_title;
  const flight = metadata.flight_code ?? metadata.flightCode ?? metadata.sortie_code;
  return [
    mission ? `Mission ${String(mission)}` : "",
    flight ? `Flight ${String(flight)}` : "",
  ].filter(Boolean);
}

export function hasTechnicalDetails(notification: Notification): boolean {
  return notification.type === "error"
    || Object.keys(notification.metadata ?? {}).length > 0
    || notificationSummary(notification) !== notification.message.replace(/\s+/g, " ").trim();
}

export function formatNotificationTimestamp(notification: Notification, locale?: string): string {
  const date = new Date(notification.createdAt ?? notification.time);
  if (Number.isNaN(date.getTime())) return notification.time;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
