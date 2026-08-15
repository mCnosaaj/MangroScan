import { Bell, KeyRound, LogOut, Menu } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common/Button";
import { ROLE_LABEL } from "../../lib/authz";
import { SearchBar } from "./SearchBar";
import { NotificationPanel } from "../notifications/NotificationPanel";

interface HeaderProps {
  navigationCollapsed: boolean;
  onNavigationToggle: () => void;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Header({ navigationCollapsed, onNavigationToggle }: HeaderProps) {
  const navigate = useNavigate();
  const {
    markNotificationRead,
    markNotificationsRead,
    notifications,
    notificationsError,
    notificationsLoading,
    refreshNotifications,
  } = useApp();
  const { profile, signOut } = useAuth();
  const [notificationOpen, setNotificationOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement | null>(null);
  const notificationTriggerRef = useRef<HTMLButtonElement | null>(null);
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  useEffect(() => {
    if (!notificationOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotificationOpen(false);
        notificationTriggerRef.current?.focus();
      }
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !notificationRef.current?.contains(event.target)) {
        setNotificationOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [notificationOpen]);

  const toggleNotifications = () => {
    setNotificationOpen((current) => !current);
  };

  return (
    <header className="topbar">
      <div className="topbar__left">
        <Button
          aria-label="Change password"
          icon={<KeyRound size={17} />}
          onClick={() => navigate("/change-password")}
          size="icon"
          variant="ghost"
        />
        <Button
          aria-label={navigationCollapsed ? "Expand navigation" : "Collapse navigation"}
          className="topbar__menu"
          icon={<Menu size={20} />}
          onClick={onNavigationToggle}
          title={navigationCollapsed ? "Expand navigation" : "Collapse navigation"}
          size="icon"
          variant="ghost"
        />
        <SearchBar />
      </div>

      <div className="topbar__right">
        <div className="notification-control" ref={notificationRef}>
          <Button
            aria-controls="notification-panel"
            aria-expanded={notificationOpen}
            aria-label={notificationOpen
              ? "Close notifications"
              : `Open notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            icon={<Bell size={19} />}
            onClick={toggleNotifications}
            ref={notificationTriggerRef}
            size="icon"
            variant="ghost"
          />
          {unreadCount ? <span aria-hidden="true" className="notification-count">{unreadCount}</span> : null}
          {notificationOpen ? (
            <div id="notification-panel">
              <NotificationPanel
                error={notificationsError}
                loading={notificationsLoading}
                notifications={notifications}
                onClose={() => setNotificationOpen(false)}
                onMarkAllRead={markNotificationsRead}
                onMarkRead={markNotificationRead}
                onRetry={() => void refreshNotifications()}
              />
            </div>
          ) : null}
        </div>
        <div className="operator">
          <div className="operator__avatar">{initials(profile?.name || "?")}</div>
          <div>
            <strong>{profile?.name || "Loading..."}</strong>
            <small>{profile?.role ? (ROLE_LABEL[profile.role] ?? profile.role.replaceAll("_", " ")) : ""}</small>
          </div>
        </div>
        <Button
          aria-label="Sign out"
          icon={<LogOut size={17} />}
          onClick={signOut}
          size="icon"
          variant="ghost"
        />
      </div>
    </header>
  );
}
