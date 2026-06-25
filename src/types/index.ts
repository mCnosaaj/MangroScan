export type MissionStatus =
  | "Active"
  | "Scheduled"
  | "Completed"
  | "Maintenance";

export interface Mission {
  id: string;
  name: string;
  location: string;
  description: string;
  pilot: string;
  droneId: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  status: MissionStatus;
  progress: number;
  priority: "Low" | "Medium" | "High";
  objective: string;
}

export type DroneStatus =
  | "In Flight"
  | "Standby"
  | "Charging"
  | "Maintenance"
  | "Grounded";

export interface Drone {
  id: string;
  model: string;
  serialNumber: string;
  status: DroneStatus;
  battery: number;
  signal: number;
  health: number;
  lastSync: string;
  flightHours: number;
  sensor: string;
}

export interface WeatherData {
  station: string;
  temperature: number;
  windSpeed: number;
  humidity: number;
  precipitation: number;
  condition: string;
  isFlightSafe: boolean;
}

export interface FleetHealth {
  averageBattery: number;
  signalStrength: number;
  operational: number;
  total: number;
  maintenanceRequired: number;
}

export interface SpeciesData {
  id: string;
  scientificName: string;
  commonName: string;
  distribution: number;
  treeCount: number;
  averageHeight: number;
  confidence: number;
  health: "Optimal" | "Watch" | "Stressed";
  color: string;
  description: string;
}

export interface BiomassRecord {
  id: string;
  sector: string;
  species: string;
  biomassDensity: number;
  carbonEstimate: number;
  medianAge: number;
  canopyDensity: number;
  meanHeight: number;
  surveyedAt: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  time: string;
  type: "info" | "success" | "warning" | "error";
  read: boolean;
}

export interface WbsTask {
  id: string;
  task: string;
  owner: string;
  phase: "Foundation" | "Operations" | "AI Results" | "Validation" | "Reporting";
  status: "Not Started" | "In Progress" | "Review" | "Completed";
  progress: number;
  complexity: "Low" | "Medium" | "High";
}

export interface DashboardSettings {
  theme: "light" | "dark";
  compactMode: boolean;
  showWeather: boolean;
  showFleetHealth: boolean;
  defaultMapLayer: MapLayer;
  refreshInterval: number;
}

export type MapLayer = "Satellite" | "NDVI" | "LiDAR" | "Species";
