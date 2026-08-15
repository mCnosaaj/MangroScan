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

const disabled = (): never => {
  throw new FastApiIntegrationError(
    "Direct browser-to-FastAPI calls are disabled. Use the Laravel AI endpoints.",
    { code: "direct_inference_disabled", status: 409 },
  );
};

export async function callAiEdgeJson<T>(
  _action: string,
  _payload: Record<string, unknown> = {},
  _requestId?: string,
): Promise<T> {
  return disabled();
}

export async function callAiEdgeForm<T>(
  _action: string,
  _body: FormData,
  _requestId: string,
): Promise<T> {
  return disabled();
}
