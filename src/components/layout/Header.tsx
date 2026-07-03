import {
  BatteryCharging,
  Bell,
  CheckCheck,
  LogOut,
  Menu,
  Radio,
  Wifi,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { Button } from "../common/Button";
import { SearchBar } from "./SearchBar";

interface HeaderProps {
  onMenuClick: () => void;
}

const TELEMETRY_STALE_AFTER_MS = 30_000;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Header({ onMenuClick }: HeaderProps) {
  const { drones, droneTelemetry, notifications, markNotificationsRead } = useApp();
  const { profile, signOut } = useAuth();
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(interval);
  }, []);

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
          aria-label="Open navigation"
          className="topbar__menu"
          icon={<Menu size={20} />}
          onClick={onMenuClick}
          size="icon"
          variant="ghost"
        />
        <SearchBar />
      </div>

      <div className="topbar__right">
        <div aria-label="Live drone telemetry" aria-live="polite" className="system-metrics">
          <span
            className={isLive ? "system-metrics__item--online" : "system-metrics__item--offline"}
            title={isLive ? `Receiving telemetry from ${deviceLabel}` : "No fresh device telemetry received"}
          >
            <Radio size={17} />
            {isLive ? "Live" : "Offline"}
          </span>
          <span title={isLive ? `${deviceLabel} positioning status` : "RTK status unavailable while offline"}>
            <Wifi size={17} />
            {rtkLabel}
          </span>
          <span
            className={isLive && latestTelemetry && latestTelemetry.battery <= 20 ? "system-metrics__item--warning" : undefined}
            title={isLive ? `${deviceLabel} battery` : "Battery unavailable while offline"}
          >
            <BatteryCharging size={17} />
            {batteryLabel}
          </span>
        </div>
        <div className="notification-control">
          <Button
            aria-expanded={notificationOpen}
            aria-label="Open notifications"
            icon={<Bell size={19} />}
            onClick={toggleNotifications}
            size="icon"
            variant="ghost"
          />
          {unreadCount ? <span className="notification-count">{unreadCount}</span> : null}
          {notificationOpen ? (
            <div className="notification-panel">
              <div className="notification-panel__header">
                <div>
                  <strong>Notifications</strong>
                  <small>{unreadCount} unread updates</small>
                </div>
                <Button
                  aria-label="Mark all notifications read"
                  icon={<CheckCheck size={16} />}
                  onClick={markNotificationsRead}
                  size="icon"
                  variant="ghost"
                />
              </div>
              <div className="notification-list">
                {notifications.map((notification) => (
                  <article
                    className={`${notification.read ? "" : "unread"} notification--${notification.type}`}
                    key={notification.id}
                  >
                    <span />
                    <div>
                      <strong>{notification.title}</strong>
                      <p>{notification.message}</p>
                      <small>{notification.time}</small>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className="operator">
          <div className="operator__avatar">{initials(profile?.name || "?")}</div>
          <div>
            <strong>{profile?.name || "Loading..."}</strong>
            <small>{profile?.role || ""}</small>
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
