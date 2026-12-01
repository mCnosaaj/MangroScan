export type ApiQueryPrimitive = string | number | boolean;
export type ApiQueryValue = ApiQueryPrimitive | ApiQueryPrimitive[] | null | undefined;
export type ApiQuery = Record<string, ApiQueryValue>;
export type ApiFieldErrors = Record<string, string[]>;

export interface LaravelErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
    request_id?: string;
  } | string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  readonly requestId?: string;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      details?: Record<string, unknown>;
      requestId?: string;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: options.cause });
    this.name = "ApiError";
    this.status = options.status ?? 0;
    this.code = options.code ?? "API_ERROR";
    this.details = options.details ?? {};
    this.requestId = options.requestId;
  }

  get fieldErrors(): ApiFieldErrors {
    return Object.fromEntries(
      Object.entries(this.details)
        .filter((entry): entry is [string, string[]] => (
          Array.isArray(entry[1]) && entry[1].every((message) => typeof message === "string")
        )),
    );
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  auth?: boolean;
  query?: ApiQuery;
  body?: unknown;
  rawBody?: BodyInit;
  headers?: HeadersInit;
  requestId?: string;
  idempotencyKey?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ApiClientConfiguration {
  baseUrl: string;
  getAccessToken?: () => string | null;
  clearAccessToken?: () => void;
  fetchImplementation?: typeof fetch;
  defaultTimeoutMs?: number;
  createRequestId?: () => string;
  onUnauthorized?: (error: ApiError) => void;
}

export interface ApiClient {
  readonly baseUrl: string;
  request<T>(path: string, options?: ApiRequestOptions): Promise<T>;
  setUnauthorizedHandler(handler?: (error: ApiError) => void): void;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: "The request is invalid.",
  401: "Your session is missing, expired, or no longer valid.",
  403: "You are not authorized to perform this action.",
  404: "The requested resource is unavailable.",
  409: "The request conflicts with the resource's current state.",
  422: "The request contains invalid fields.",
  429: "Too many requests. Please try again shortly.",
  500: "The server could not complete the request.",
  502: "A required backend service is unavailable.",
  503: "The service is temporarily unavailable.",
};

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

function requestUrl(baseUrl: string, path: string, query?: ApiQuery): string {
  const normalizedPath = path.trim().replace(/^\/+/, "");
  const url = `${baseUrl}/${normalizedPath}`;
  if (!query) return url;

  const parameters = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === "") continue;
    const values = Array.isArray(value) ? value : [value];
    values.forEach((item) => parameters.append(key, String(item)));
  }
  const queryString = parameters.toString();
  return queryString ? `${url}?${queryString}` : url;
}

interface InFlightGetEntry {
  promise: Promise<unknown>;
  subscribers: number;
}

const inFlightRequests = new Map<string, number>();
const inFlightGetPromises = new Map<string, InFlightGetEntry>();
const requestHistory: Array<{ url: string; timestamp: number }> = [];

function awaitWithCallerSignal<T>(
  sharedPromise: Promise<T>,
  signal: AbortSignal | undefined,
  requestId: string,
): Promise<T> {
  if (!signal) return sharedPromise;
  if (signal.aborted) {
    return Promise.reject(new ApiError("The API request was cancelled.", {
      status: 0,
      code: "REQUEST_ABORTED",
      requestId,
    }));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new ApiError("The API request was cancelled.", {
      status: 0,
      code: "REQUEST_ABORTED",
      requestId,
    }));
    signal.addEventListener("abort", onAbort, { once: true });
    sharedPromise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

export function trackInFlightRequest(url: string): void {
  const current = inFlightRequests.get(url) ?? 0;
  if (current > 0) {
    console.warn(`[Perf Dev Warning] Duplicate concurrent GET detected (${current + 1} in-flight): ${url}`);
  }
  inFlightRequests.set(url, current + 1);
  requestHistory.push({ url, timestamp: Date.now() });
}

export function releaseInFlightRequest(url: string): void {
  const current = inFlightRequests.get(url) ?? 1;
  if (current <= 1) inFlightRequests.delete(url);
  else inFlightRequests.set(url, current - 1);
}

export function getActiveInFlightRequests(): Map<string, number> {
  return new Map(inFlightRequests);
}

export function getRequestHistory(): Array<{ url: string; timestamp: number }> {
  return [...requestHistory];
}

function defaultRequestId(): string {
  const cryptoObj = globalThis.crypto;
  if (typeof cryptoObj?.randomUUID === "function") return cryptoObj.randomUUID();
  if (typeof cryptoObj?.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `web-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function validateIdempotencyKey(value: string | undefined): void {
  if (value === undefined) return;
  if (!value.trim() || value.length > 100) {
    throw new ApiError("The idempotency key must contain 1 to 100 characters.", {
      status: 400,
      code: "INVALID_IDEMPOTENCY_KEY",
    });
  }
}

async function parseResponse(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (contentType.includes("json") || contentType.includes("geo+json")) {
    try {
      return JSON.parse(text) as unknown;
    } catch (cause) {
      throw new ApiError("The API returned malformed JSON.", {
        status: response.status,
        code: "INVALID_API_RESPONSE",
        requestId: response.headers.get("x-request-id") ?? undefined,
        cause,
      });
    }
  }
  return text;
}

function errorFromResponse(response: Response, payload: unknown): ApiError {
  const envelope = payload && typeof payload === "object"
    ? payload as LaravelErrorEnvelope
    : null;
  const nested = envelope?.error && typeof envelope.error === "object"
    ? envelope.error
    : null;
  const message = nested?.message
    ?? (typeof envelope?.error === "string" ? envelope.error : undefined)
    ?? (typeof payload === "string" && payload.trim() ? payload : undefined)
    ?? STATUS_MESSAGES[response.status]
    ?? `The API request failed with HTTP ${response.status}.`;
  const requestId = nested?.request_id
    ?? response.headers.get("x-request-id")
    ?? undefined;

  return new ApiError(message, {
    status: response.status,
    code: nested?.code ?? `HTTP_${response.status}`,
    details: nested?.details ?? {},
    requestId,
  });
}

export function createApiClient(configuration: ApiClientConfiguration): ApiClient {
  const baseUrl = normalizeBaseUrl(configuration.baseUrl);
  const fetchImplementation = configuration.fetchImplementation ?? globalThis.fetch;
  const defaultTimeoutMs = configuration.defaultTimeoutMs ?? 30_000;
  const createRequestId = configuration.createRequestId ?? defaultRequestId;
  let unauthorizedHandler = configuration.onUnauthorized;

  return {
    baseUrl,
    setUnauthorizedHandler(handler) {
      unauthorizedHandler = handler;
    },
    async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
      if (!baseUrl) {
        throw new ApiError("The MangroScan API is not configured. Set VITE_API_BASE_URL.", {
          status: 0,
          code: "API_NOT_CONFIGURED",
        });
      }
      if (typeof fetchImplementation !== "function") {
        throw new ApiError("This browser cannot send API requests.", {
          status: 0,
          code: "FETCH_UNAVAILABLE",
        });
      }
      if (options.body !== undefined && options.rawBody !== undefined) {
        throw new ApiError("Use either a JSON body or a raw body, not both.", {
          status: 0,
          code: "AMBIGUOUS_REQUEST_BODY",
        });
      }

      validateIdempotencyKey(options.idempotencyKey);
      const requiresAuthentication = options.auth !== false;
      const token = requiresAuthentication ? configuration.getAccessToken?.() ?? null : null;
      if (requiresAuthentication && !token) {
        const error = new ApiError(STATUS_MESSAGES[401], {
          status: 401,
          code: "AUTHENTICATION_REQUIRED",
        });
        unauthorizedHandler?.(error);
        throw error;
      }

      const requestId = options.requestId ?? createRequestId();
      const headers = new Headers(options.headers);
      if (!headers.has("Accept")) headers.set("Accept", "application/json");
      if (!headers.has("X-Request-ID")) headers.set("X-Request-ID", requestId);
      if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
      if (options.idempotencyKey) headers.set("Idempotency-Key", options.idempotencyKey);

      let body: BodyInit | undefined;
      if (options.body !== undefined) {
        if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
        body = JSON.stringify(options.body);
      } else if (options.rawBody !== undefined) {
        body = options.rawBody;
      }

      if (options.signal?.aborted) {
        throw new ApiError("The API request was cancelled.", {
          status: 0,
          code: "REQUEST_ABORTED",
          requestId,
        });
      }

      const fullUrl = requestUrl(baseUrl, path, options.query);
      const isGet = (options.method ?? "GET").toUpperCase() === "GET";
      const dedupeKey = isGet ? `${fullUrl}::${token ?? "anon"}` : "";

      if (isGet) {
        const existingEntry = inFlightGetPromises.get(dedupeKey);
        if (existingEntry) {
          existingEntry.subscribers += 1;
          return awaitWithCallerSignal(existingEntry.promise as Promise<T>, options.signal, requestId);
        }
      }

      const controller = new AbortController();
      let timedOut = false;
      const timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
      const timeout = timeoutMs > 0
        ? globalThis.setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : undefined;

      let getEntry: InFlightGetEntry | undefined;
      const abortFromCaller = () => {
        if (!isGet || !getEntry || getEntry.subscribers <= 1) {
          controller.abort(options.signal?.reason);
        }
      };
      options.signal?.addEventListener("abort", abortFromCaller, { once: true });

      if (import.meta.env?.DEV && isGet) {
        trackInFlightRequest(fullUrl);
      }

      const executeRequest = async (): Promise<T> => {
        try {
          const response = await fetchImplementation(
            fullUrl,
            {
              method: options.method ?? "GET",
              headers,
              body,
              signal: controller.signal,
            },
          );
          const payload = await parseResponse(response);
          if (response.ok) return payload as T;

          const error = errorFromResponse(response, payload);
          if (response.status === 401) {
            configuration.clearAccessToken?.();
            unauthorizedHandler?.(error);
          }
          throw error;
        } catch (cause) {
          if (cause instanceof ApiError) throw cause;
          if (controller.signal.aborted) {
            throw new ApiError(
              timedOut ? "The API request timed out." : "The API request was cancelled.",
              {
                status: 0,
                code: timedOut ? "REQUEST_TIMEOUT" : "REQUEST_ABORTED",
                requestId,
                cause,
              },
            );
          }
          throw new ApiError("Could not reach the MangroScan API.", {
            status: 0,
            code: "NETWORK_ERROR",
            requestId,
            cause,
          });
        } finally {
          if (isGet) {
            inFlightGetPromises.delete(dedupeKey);
          }
          if (import.meta.env?.DEV && isGet) {
            releaseInFlightRequest(fullUrl);
          }
          if (timeout !== undefined) globalThis.clearTimeout(timeout);
          options.signal?.removeEventListener("abort", abortFromCaller);
        }
      };

      const requestPromise = executeRequest();
      if (isGet) {
        getEntry = { promise: requestPromise, subscribers: 1 };
        inFlightGetPromises.set(dedupeKey, getEntry);
        return awaitWithCallerSignal(requestPromise, options.signal, requestId);
      }
      return requestPromise;
    },
  };
}
