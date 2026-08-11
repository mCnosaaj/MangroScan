import {
  BatteryCharging,
  Bell,
  LogOut,
  Menu,
  Radio,
  Wifi,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

const TELEMETRY_STALE_AFTER_MS = 30_000;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Header({ navigationCollapsed, onNavigationToggle }: HeaderProps) {
  const {
    drones,
    droneTelemetry,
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
  const [now, setNow] = useState(() => Date.now());
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(interval);
  }, []);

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

  const latestTelemetry = droneTelemetry.reduce<(typeof droneTelemetry)[number] | undefined>(
    (latest, item) => !latest || Date.parse(item.lastSeenAt) > Date.parse(latest.lastSeenAt) ? item : latest,
    undefined,
  );
  const lastSeenAt = latestTelemetry ? Date.parse(latestTelemetry.lastSeenAt) : Number.NaN;
  const telemetryAge = now - lastSeenAt;
  const isLive = Boolean(
    latestTelemetry?.linkStatus === "online" &&
    Number.isFinite(lastSeenAt) &&
    telemetryAge >= -5_000 &&
    telemetryAge <= TELEMETRY_STALE_AFTER_MS,
  );
  const leadDrone = drones.find((drone) => drone.id === latestTelemetry?.droneId);
  const rtkLabel = !isLive
    ? "RTK --"
    : latestTelemetry?.rtkStatus === "fixed"
      ? "RTK Fixed"
      : latestTelemetry?.rtkStatus === "float"
        ? "RTK Float"
        : latestTelemetry?.rtkStatus === "single"
          ? "GPS"
          : "No RTK";
  const batteryLabel = isLive && latestTelemetry ? `${Math.round(latestTelemetry.battery)}%` : "--%";
  const deviceLabel = leadDrone ? `${leadDrone.name} (${leadDrone.id})` : latestTelemetry?.droneId ?? "No linked device";

  const toggleNotifications = () => {
    setNotificationOpen((current) => !current);
  };

  return (
    <header className="topbar">
      <div className="topbar__left">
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
        <div aria-label="Live drone telemetry" aria-live="polite" className="system-metrics">
        </div>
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
