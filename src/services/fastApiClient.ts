import { isSupabaseConfigured, supabase, supabaseConfigError } from "./supabaseClient";

interface ErrorEnvelope {
  error?: { code?: string; message?: string } | string;
  request_id?: string;
}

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

function edgeUrl(action: string): string {
  const baseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  return `${baseUrl}/functions/v1/mangroscan-ai?action=${encodeURIComponent(action)}`;
}

async function authorizationHeaders(requestId?: string): Promise<Record<string, string>> {
  if (!isSupabaseConfigured) {
    throw new FastApiIntegrationError(supabaseConfigError ?? "Supabase is not configured.", {
      code: "supabase_not_configured",
      status: 503,
    });
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new FastApiIntegrationError("Sign in again before using AI services.", {
      code: "unauthorized",
      status: 401,
    });
  }
  const publishableKey = (
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    ?? import.meta.env.VITE_SUPABASE_ANON_KEY
    ?? ""
  ).trim();
  return {
    apikey: publishableKey,
    authorization: `Bearer ${session.access_token}`,
    ...(requestId ? { "x-request-id": requestId } : {}),
  };
}

async function normalizeResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null) as (T & ErrorEnvelope) | null;
  if (response.ok && data) return data;
  const envelope = data as ErrorEnvelope | null;
  const nested = envelope?.error && typeof envelope.error === "object" ? envelope.error : null;
  const message = nested?.message
    ?? (typeof envelope?.error === "string" ? envelope.error : null)
    ?? `AI integration request failed with HTTP ${response.status}.`;
  throw new FastApiIntegrationError(message, {
    code: nested?.code ?? `http_${response.status}`,
    requestId: envelope?.request_id,
    status: response.status,
  });
}

export async function callAiEdgeJson<T>(
  action: string,
  payload: Record<string, unknown> = {},
  requestId?: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(edgeUrl(action), {
      method: "POST",
      headers: {
        ...await authorizationHeaders(requestId),
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error instanceof FastApiIntegrationError) throw error;
    throw new FastApiIntegrationError("Could not reach the MangroScan AI integration service.", {
      code: "edge_unavailable",
      status: 502,
    });
  }
  return normalizeResponse<T>(response);
}

export async function callAiEdgeForm<T>(
  action: string,
  body: FormData,
  requestId: string,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(edgeUrl(action), {
      method: "POST",
      headers: await authorizationHeaders(requestId),
      body,
    });
  } catch (error) {
    if (error instanceof FastApiIntegrationError) throw error;
    throw new FastApiIntegrationError("The media could not be sent to the AI integration service.", {
      code: "upload_failed",
      requestId,
      status: 502,
    });
  }
  return normalizeResponse<T>(response);
}
