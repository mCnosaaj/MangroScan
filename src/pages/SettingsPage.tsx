import { Moon, Save, SlidersHorizontal, Sun } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "../components/common/Button";
import { PageHeader } from "../components/common/PageHeader";
import { useApp } from "../context/AppContext";
import type { DashboardSettings } from "../types";

export function SettingsPage() {
  const { settings, updateSettings } = useApp();
  const [draft, setDraft] = useState<DashboardSettings>(settings);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateSettings(draft);
  };

  return (
    <div className="page page--narrow">
      <PageHeader
        description="Personalize the dashboard appearance, map defaults, and operational widgets."
        eyebrow="System preferences"
        title="Settings"
      />
      <form className="settings-layout" onSubmit={handleSubmit}>
        <section className="panel settings-section">
          <div className="panel__header">
            <div>
              <span className="eyebrow">Appearance</span>
              <h3>Theme mode</h3>
            </div>
          </div>
          <div className="segmented-control">
            <button
              className={draft.theme === "light" ? "active" : ""}
              onClick={() => setDraft({ ...draft, theme: "light" })}
              type="button"
            >
              <Sun size={17} /> Light
            </button>
            <button
              className={draft.theme === "dark" ? "active" : ""}
              onClick={() => setDraft({ ...draft, theme: "dark" })}
              type="button"
            >
              <Moon size={17} /> Dark
            </button>
          </div>
          <label className="toggle-row">
            <span>
              <strong>Compact dashboard spacing</strong>
              <small>Show more information per screen.</small>
            </span>
            <input
              checked={draft.compactMode}
              onChange={(event) =>
                setDraft({ ...draft, compactMode: event.target.checked })
              }
              type="checkbox"
            />
          </label>
        </section>

        <section className="panel settings-section">
          <div className="panel__header">
            <div>
              <span className="eyebrow">Dashboard modules</span>
              <h3>Overview preferences</h3>
            </div>
            <SlidersHorizontal size={20} />
          </div>
          <label className="toggle-row">
            <span>
              <strong>Show weather telemetry</strong>
              <small>Display Delta-7 flight conditions.</small>
            </span>
            <input
              checked={draft.showWeather}
              onChange={(event) =>
                setDraft({ ...draft, showWeather: event.target.checked })
              }
              type="checkbox"
            />
          </label>
          <label className="toggle-row">
            <span>
              <strong>Show fleet health</strong>
              <small>Display battery and readiness status.</small>
            </span>
            <input
              checked={draft.showFleetHealth}
              onChange={(event) =>
                setDraft({ ...draft, showFleetHealth: event.target.checked })
              }
              type="checkbox"
            />
          </label>
          <label className="field">
            <span>Default map layer</span>
            <select
              onChange={(event) =>
                setDraft({
                  ...draft,
                  defaultMapLayer: event.target
                    .value as DashboardSettings["defaultMapLayer"],
                })
              }
              value={draft.defaultMapLayer}
            >
              <option>Satellite</option>
              <option>NDVI</option>
              <option>LiDAR</option>
              <option>Species</option>
            </select>
          </label>
          <label className="field">
            <span>Mock refresh interval</span>
            <select
              onChange={(event) =>
                setDraft({
                  ...draft,
                  refreshInterval: Number(event.target.value),
                })
              }
              value={draft.refreshInterval}
            >
              <option value={15}>15 seconds</option>
              <option value={30}>30 seconds</option>
              <option value={60}>1 minute</option>
              <option value={300}>5 minutes</option>
            </select>
          </label>
        </section>
        <div className="settings-actions">
          <Button icon={<Save size={17} />} type="submit">
            Save Settings
          </Button>
        </div>
      </form>
    </div>
  );
}
