import assert from "node:assert/strict";
import { ApiError, createApiClient } from "../src/api/clientCore.ts";
import { createApiTokenStore } from "../src/api/tokenStore.ts";

function jsonResponse(body, options = {}) {
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers: {
      "content-type": "application/json",
      "x-request-id": options.requestId ?? "server-request-id",
    },
  });
}

{
  let capturedUrl = "";
  let capturedInit;
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1/",
    createRequestId: () => "client-request-id",
    fetchImplementation: async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return jsonResponse({ data: [{ site_id: "site-1" }], meta: { page: 1 } });
    },
  });

  const result = await client.request("/sites", {
    auth: false,
    query: { status: "active", page: 1, ignored: null, tags: ["a", "b"] },
  });
  assert.deepEqual(result, { data: [{ site_id: "site-1" }], meta: { page: 1 } });
  assert.equal(capturedUrl, "https://api.example.test/api/v1/sites?status=active&page=1&tags=a&tags=b");
  const headers = new Headers(capturedInit.headers);
  assert.equal(headers.get("accept"), "application/json");
  assert.equal(headers.get("x-request-id"), "client-request-id");
  assert.equal(headers.has("authorization"), false);
  assert.equal(headers.has("content-type"), false);
}

{
  let capturedInit;
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getAccessToken: () => "test-token",
    fetchImplementation: async (_url, init) => {
      capturedInit = init;
      return jsonResponse({ data: { processing_job_id: "job-1", job_status: "queued" } }, { status: 202 });
    },
  });
  await client.request("processing-jobs", {
    method: "POST",
    body: { mission_id: "mission-1", media_ids: ["media-1"] },
    idempotencyKey: "job-request-1",
  });
  const headers = new Headers(capturedInit.headers);
  assert.equal(headers.get("authorization"), "Bearer test-token");
  assert.equal(headers.get("content-type"), "application/json");
  assert.equal(headers.get("idempotency-key"), "job-request-1");
  assert.equal(capturedInit.body, JSON.stringify({ mission_id: "mission-1", media_ids: ["media-1"] }));
}

{
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getAccessToken: () => "test-token",
    fetchImplementation: async () => new Response(null, { status: 204 }),
  });
  assert.equal(await client.request("auth/logout", { method: "POST" }), null);
}

{
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getAccessToken: () => "test-token",
    fetchImplementation: async () => jsonResponse({
      error: {
        code: "VALIDATION_FAILED",
        message: "The request contains invalid fields.",
        details: { email: ["The email field is required."], general: "invalid" },
        request_id: "validation-request-id",
      },
    }, { status: 422 }),
  });
  await assert.rejects(
    () => client.request("users", { method: "POST", body: {} }),
    (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 422);
      assert.equal(error.code, "VALIDATION_FAILED");
      assert.equal(error.requestId, "validation-request-id");
      assert.deepEqual(error.fieldErrors, { email: ["The email field is required."] });
      return true;
    },
  );
}

{
  let cleared = 0;
  let handled = 0;
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getAccessToken: () => "expired-token",
    clearAccessToken: () => { cleared += 1; },
    onUnauthorized: () => { handled += 1; },
    fetchImplementation: async () => jsonResponse({ error: { code: "UNAUTHENTICATED", message: "Token expired." } }, { status: 401 }),
  });
  await assert.rejects(() => client.request("auth/me"), ApiError);
  assert.equal(cleared, 1);
  assert.equal(handled, 1);
}

{
  let called = false;
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getAccessToken: () => null,
    fetchImplementation: async () => {
      called = true;
      return jsonResponse({});
    },
  });
  await assert.rejects(
    () => client.request("auth/me"),
    (error) => error instanceof ApiError && error.code === "AUTHENTICATION_REQUIRED",
  );
  assert.equal(called, false);
}

{
  const client = createApiClient({
    baseUrl: "https://api.example.test/api/v1",
    getAccessToken: () => "test-token",
    defaultTimeoutMs: 5,
    fetchImplementation: async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }),
  });
  await assert.rejects(
    () => client.request("slow"),
    (error) => error instanceof ApiError && error.code === "REQUEST_TIMEOUT",
  );
}

{
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  let now = Date.parse("2026-08-16T00:00:00Z");
  const store = createApiTokenStore({ storage, now: () => now });
  store.setSession({ accessToken: " token ", expiresAt: "2026-08-16T01:00:00Z" });
  assert.equal(store.getAccessToken(), "token");
  now = Date.parse("2026-08-16T01:00:01Z");
  assert.equal(store.getAccessToken(), null);
  assert.equal(values.size, 0);
}

console.log("Laravel API client verification passed.");
