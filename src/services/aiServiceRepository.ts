import { callAiEdgeJson } from "./fastApiClient";
import type {
  AiEnvironment,
  AiServiceConnection,
  AiServiceOverview,
  AiServiceProbe,
} from "./fastApiTypes";

export interface RegisterAiServiceInput {
  serviceName: string;
  baseUrl: string;
  apiKey: string;
  environment: AiEnvironment;
  enabled: boolean;
}

export const aiServiceRepository = {
  overview(): Promise<AiServiceOverview> {
    return callAiEdgeJson<AiServiceOverview>("overview");
  },

  register(input: RegisterAiServiceInput): Promise<{
    service: AiServiceConnection;
    health: AiServiceProbe["health"];
    models: unknown[];
  }> {
    return callAiEdgeJson("register", { ...input });
  },

  test(serviceId: string): Promise<AiServiceProbe> {
    return callAiEdgeJson("test", { serviceId });
  },

  synchronize(serviceId: string): Promise<AiServiceProbe> {
    return callAiEdgeJson("sync", { serviceId });
  },

  rotateCredential(serviceId: string, apiKey: string): Promise<{ ok: true; credentialState: "Configured" }> {
    return callAiEdgeJson("rotate", { serviceId, apiKey });
  },

  setEnabled(serviceId: string, enabled: boolean): Promise<{ ok: true; enabled: boolean }> {
    return callAiEdgeJson("toggle", { serviceId, enabled });
  },
};
