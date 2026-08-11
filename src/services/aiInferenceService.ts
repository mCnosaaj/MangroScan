import { callAiEdgeForm } from "./fastApiClient";
import type { AiCapability, AiInferenceResponse } from "./fastApiTypes";

export interface RunAiInferenceInput {
  serviceId: string;
  missionId: string;
  flightSessionId: string;
  sourceMediaId?: string;
  capability: AiCapability;
  file: File;
}

export function createInferenceRequestId(): string {
  return crypto.randomUUID();
}

export async function runAiInference(
  input: RunAiInferenceInput,
  requestId = createInferenceRequestId(),
): Promise<AiInferenceResponse> {
  const form = new FormData();
  form.append("service_id", input.serviceId);
  form.append("mission_id", input.missionId);
  form.append("flight_session_id", input.flightSessionId);
  form.append("capability", input.capability);
  if (input.sourceMediaId) form.append("source_media_id", input.sourceMediaId);
  form.append("file", input.file, input.file.name);
  return callAiEdgeForm<AiInferenceResponse>("infer", form, requestId);
}

