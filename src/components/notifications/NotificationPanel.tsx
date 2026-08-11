import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  ClipboardCheck,
  CloudUpload,
  Cpu,
  FileWarning,
  Inbox,
  RefreshCw,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Notification } from "../../types";
import {
  formatNotificationTimestamp,
  hasTechnicalDetails,
  notificationActionLabel,
  notificationCategory,
  notificationContext,
  notificationSummary,
  truncateFilenames,
  type NotificationCategory,
} from "../../utils/notifications";
import { Button } from "../common/Button";

type Filter = "all" | "unread" | Exclude<NotificationCategory, "general">;

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "approvals", label: "Approvals" },
  { id: "uploads", label: "Uploads" },
  { id: "processing", label: "Processing" },
  { id: "validation", label: "Validation" },
];

const categoryIcons: Record<NotificationCategory, LucideIcon> = {
  approvals: ShieldCheck,
  uploads: CloudUpload,
  processing: Cpu,
  validation: ClipboardCheck,
  general: Bell,
};

const toneIcons = {
  error: AlertCircle,
  info: Bell,
  success: CircleCheck,
  warning: FileWarning,
};

export function NotificationPanel({
  error,
  loading,
  notifications,
  onClose,
  onMarkAllRead,
  onMarkRead,
  onRetry,
}: {
  error: string;
  loading: boolean;
  notifications: Notification[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onRetry: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const visible = useMemo(() => notifications.filter((notification) => {
    if (filter === "all") return true;
    if (filter === "unread") return !notification.read;
    return notificationCategory(notification) === filter;
  }), [filter, notifications]);

  return (
    <section aria-label="Notifications" className="notification-panel" role="dialog">
      <header className="notification-panel__header">
        <div>
          <strong>Notifications</strong>
          <small>{unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}` : "You are all caught up"}</small>
        </div>
        <div className="notification-panel__header-actions">
          <Button
            aria-label="Mark all notifications read"
            disabled={!unreadCount || loading}
            icon={<CheckCheck size={17} />}
            onClick={onMarkAllRead}
            size="icon"
            title="Mark all as read"
            variant="ghost"
          />
          <Button
            aria-label="Close notifications"
            icon={<X size={18} />}
            onClick={onClose}
            size="icon"
            variant="ghost"
          />
        </div>
      </header>

      <nav aria-label="Filter notifications" className="notification-filters">
        {FILTERS.map((item) => (
          <button
            aria-pressed={filter === item.id}
            className={filter === item.id ? "active" : ""}
            key={item.id}
            onClick={() => setFilter(item.id)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </nav>

      {error ? (
        <div className="notification-state notification-state--error" role="alert">
          <AlertCircle aria-hidden="true" size={24} />
          <div><strong>Notifications are unavailable</strong><span>{error}</span></div>
          <Button icon={<RefreshCw size={15} />} onClick={onRetry} size="sm" variant="outline">Retry</Button>
        </div>
      ) : loading && !notifications.length ? (
        <div aria-label="Loading notifications" className="notification-skeleton-list" role="status">
          {[0, 1, 2].map((item) => <span key={item}><i /><b /><em /></span>)}
        </div>
      ) : visible.length ? (
        <div className="notification-list">
          {visible.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onClose={onClose}
              onMarkRead={onMarkRead}
            />
          ))}
        </div>
      ) : (
        <div className="notification-state">
          <Inbox aria-hidden="true" size={28} />
          <div>
            <strong>{filter === "all" ? "No notifications yet" : `No ${FILTERS.find((item) => item.id === filter)?.label.toLowerCase()} notifications`}</strong>
            <span>Operational updates will appear here as MangroScan workflows progress.</span>
          </div>
        </div>
      )}
    </section>
  );
}

function NotificationItem({
  notification,
  onClose,
  onMarkRead,
}: {
  notification: Notification;
  onClose: () => void;
  onMarkRead: (id: string) => void;
}) {
  const category = notificationCategory(notification);
  const CategoryIcon = categoryIcons[category];
  const ToneIcon = toneIcons[notification.type];
  const context = notificationContext(notification);

  return (
    <article
      aria-label={`${notification.read ? "Read" : "Unread"} notification: ${notification.title}`}
      className={`notification-item notification-item--${notification.type} ${notification.read ? "is-read" : "is-unread"}`}
    >
      <div className="notification-item__icon" aria-hidden="true">
        <CategoryIcon size={18} />
        <ToneIcon className="notification-item__tone" size={11} />
      </div>
      <div className="notification-item__content">
        <div className="notification-item__heading">
          <div>
            <strong title={notification.title}>{truncateFilenames(notification.title)}</strong>
            {!notification.read ? <span className="notification-item__unread">Unread</span> : null}
          </div>
          {!notification.read ? (
            <Button
              aria-label={`Mark ${notification.title} as read`}
              icon={<Check size={14} />}
              onClick={() => onMarkRead(notification.id)}
              size="icon"
              title="Mark as read"
              variant="ghost"
            />
          ) : null}
        </div>
        <p>{notificationSummary(notification)}</p>
        {context.length ? (
          <div className="notification-item__context">
            {context.map((item) => <span key={item}>{item}</span>)}
          </div>
        ) : null}
        <time dateTime={notification.createdAt}>{formatNotificationTimestamp(notification)}</time>

        {hasTechnicalDetails(notification) ? (
          <details className="notification-technical">
            <summary>Technical details</summary>
            <div>
              <p>{notification.message}</p>
              {Object.keys(notification.metadata ?? {}).length ? (
                <pre>{JSON.stringify(notification.metadata, null, 2)}</pre>
              ) : null}
            </div>
          </details>
        ) : null}

        <div className="notification-item__actions">
          {notification.route ? (
            <Link
              className="notification-action"
              onClick={() => {
                if (!notification.read) onMarkRead(notification.id);
                onClose();
              }}
              to={notification.route}
            >
              {notificationActionLabel(notification)}<ChevronRight aria-hidden="true" size={14} />
            </Link>
          ) : (
            <span className="notification-no-action">No action required</span>
          )}
        </div>
      </div>
    </article>
  );
}
