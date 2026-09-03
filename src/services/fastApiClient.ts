export class FastApiIntegrationError extends Error {
  readonly code: string;
  readonly requestId?: string;
  readonly status: number;

  constructor(message: string, options: { code?: string; requestId?: string; status?: number } = {}) {
    super(message);
    this.name = "FastApiIntegrationError";
    this.code = options.code ?? "integration_error";
    this.requestId = options.requestId;
    this.status = options.status ?? 500;
  }
}

const serverPath = (action: string) => action.startsWith("/") ? action : `/${action}`;

export async function callAiEdgeJson<T>(
  action: string,
  payload: Record<string, unknown> = {},
  requestId?: string,
): Promise<T> {
  try {
    return await apiClient.request<T>(serverPath(action), { method: "POST", body: payload, requestId });
  } catch (error) {
    if (error instanceof ApiError) throw new FastApiIntegrationError(error.message, { code: error.code, requestId: error.requestId ?? requestId, status: error.status });
    throw error;
  }
}

export async function callAiEdgeForm<T>(
  action: string,
  body: FormData,
  requestId: string,
): Promise<T> {
  try {
    return await apiClient.request<T>(serverPath(action), { method: "POST", rawBody: body, requestId });
  } catch (error) {
    if (error instanceof ApiError) throw new FastApiIntegrationError(error.message, { code: error.code, requestId: error.requestId ?? requestId, status: error.status });
    throw error;
  }
}
import { apiClient, ApiError } from "../api/client";
