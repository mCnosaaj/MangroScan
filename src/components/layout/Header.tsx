import {
  BatteryCharging,
  Bell,
  CheckCheck,
  Menu,
  Radio,
  Wifi,
} from "lucide-react";
import { useState } from "react";
import { useApp } from "../../context/AppContext";
import { Button } from "../common/Button";
import { SearchBar } from "./SearchBar";

interface HeaderProps {
  onMenuClick: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const { notifications, markNotificationsRead } = useApp();
  const [notificationOpen, setNotificationOpen] = useState(false);
  const unreadCount = notifications.filter((notification) => !notification.read).length;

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
        <div className="system-metrics">
          <span title="Command link">
            <Radio size={17} />
            Live
          </span>
          <span title="Network signal">
            <Wifi size={17} />
            RTK
          </span>
          <span title="Lead drone battery">
            <BatteryCharging size={17} />
            78%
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
          <div className="operator__avatar">AR</div>
          <div>
            <strong>Alex Reyes</strong>
            <small>Flight Commander</small>
          </div>
        </div>
      </div>
    </header>
  );
}
