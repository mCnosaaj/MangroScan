export type FastApiJson = Record<string, unknown>;

export interface FastApiRequestOptions {
  method?: string;
  body?: BodyInit;
  requestId?: string;
  timeoutMs?: number;
}

export async function fetchFastApi(
  baseUrl: string,
  path: string,
  apiKey: string,
  options: FastApiRequestOptions = {},
  fetcher: typeof fetch = fetch,
): Promise<{ response: Response; data: FastApiJson }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
  try {
    const response = await fetcher(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "X-API-Key": apiKey,
        ...(options.requestId ? { "X-Request-ID": options.requestId } : {}),
      },
      body: options.body,
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({
      success: false,
      request_id: options.requestId ?? "-",
      error: { code: "invalid_response", message: "AI service returned a non-JSON response" },
    })) as FastApiJson;
    return { response, data };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("AI service request timed out");
    }
    throw new Error("AI service could not be reached");
  } finally {
    clearTimeout(timer);
  }
}

export function fastApiErrorDetails(
  status: number,
  data: FastApiJson,
  requestId: string,
): { code: string; message: string; requestId: string } {
  const body = data.error && typeof data.error === "object" ? data.error as FastApiJson : {};
  const defaults: Record<number, string> = {
    401: "AI service authentication failed. Ask an administrator to verify the service credentials.",
    413: "The selected file exceeds the allowed upload size.",
    415: "The selected media format is unsupported.",
    422: "The media is empty, corrupt, or unreadable.",
    503: "The required AI model is unavailable.",
    504: "Analysis exceeded the inference deadline.",
  };
  return {
    code: typeof body.code === "string" ? body.code : `http_${status}`,
    message: defaults[status] ?? (typeof body.message === "string" ? body.message : `AI inference failed with HTTP ${status}`),
    requestId: typeof data.request_id === "string" ? data.request_id : requestId,
  };
}

export function resolveFastApiOutputUrl(baseUrl: string, value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const resolved = new URL(value, `${baseUrl}/`);
    return resolved.origin === new URL(baseUrl).origin ? resolved.href : null;
  } catch {
    return null;
  }
}
