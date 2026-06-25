import { CloudSun, Droplets, Navigation, Wind } from "lucide-react";
import type { WeatherData } from "../../types";

interface WeatherCardProps {
  weather: WeatherData;
}

export function WeatherCard({ weather }: WeatherCardProps) {
  return (
    <article className="panel weather-card">
      <div className="panel__header">
        <div>
          <span className="eyebrow">Field weather</span>
          <h3>{weather.station}</h3>
        </div>
        <span className="panel__icon panel__icon--cyan">
          <CloudSun size={22} />
        </span>
      </div>
      <div className="weather-card__temperature">
        <strong>{weather.temperature}°</strong>
        <span>{weather.condition}</span>
      </div>
      <div className="metric-row">
        <span>
          <Wind size={15} /> Wind
        </span>
        <strong>{weather.windSpeed} km/h</strong>
      </div>
      <div className="metric-row">
        <span>
          <Droplets size={15} /> Humidity
        </span>
        <strong>{weather.humidity}%</strong>
      </div>
      <div className={`condition ${weather.isFlightSafe ? "condition--safe" : ""}`}>
        <Navigation size={15} />
        {weather.isFlightSafe ? "Optimal flight conditions" : "Flight hold advised"}
      </div>
    </article>
  );
}
