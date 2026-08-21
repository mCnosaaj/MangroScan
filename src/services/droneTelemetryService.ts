import type { DroneTelemetry } from "../types";

export const droneTelemetryService = {
  async list(): Promise<DroneTelemetry[]> { return []; },
  subscribe(
    _onUpsert: (telemetry: DroneTelemetry) => void,
    _onDelete: (droneId: string) => void,
  ): () => void {
    return () => undefined;
  },
};
