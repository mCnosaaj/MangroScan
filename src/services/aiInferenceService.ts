import type { AiCapability, AiInferenceResponse } from "./fastApiTypes";
import { generateUuid } from "../utils/uuid";

export interface RunAiInferenceInput {
  serviceId: string;
  missionId: string;
  flightSessionId: string;
  sourceMediaId?: string;
  capability: AiCapability;
  file: File;
}

export function createInferenceRequestId(): string {
  return generateUuid();
}

export async function runAiInference(
  _input: RunAiInferenceInput,
  _requestId = createInferenceRequestId(),
): Promise<AiInferenceResponse> {
  throw new Error("Direct browser-to-FastAPI inference is disabled. Upload media, finalize it, and queue JOB-02 through Laravel.");
}
