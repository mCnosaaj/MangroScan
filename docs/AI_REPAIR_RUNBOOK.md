# AI processing runbook

The supported runtime path is browser → Laravel API → private media storage/database → FastAPI. The browser never receives an AI credential or calls FastAPI directly.

Required Laravel environment:

- `QUEUE_CONNECTION=database` (or another asynchronous Laravel queue driver)
- `AI_SERVICE_INFERENCE_TIMEOUT_SECONDS=900` (adjust to the deployed model's maximum runtime)
- the existing private media disk configuration (`MEDIA_DISK`/filesystem credentials) and encrypted AI service credentials registered through the Laravel API
- each registered AI service must have a reachable `base_url`, a valid encrypted API key, and deployed model versions

Run the worker from `MangroScan-API`:

```text
php artisan queue:work --queue=ai,exports,reports,default --tries=1 --timeout=900
```

FastAPI must accept the existing multipart contract and return JSON from:

`/api/v1/detect/image`, `/api/v1/detect/video`, `/api/v1/classify/image`, `/api/v1/classify/video`, `/api/v1/analyze/image`, and `/api/v1/analyze/video`.

The response may include `detections`, `per_frame_statistics`, `prediction`, and an annotated-output reference. Confidence values must be decimals in the inclusive `0.0..1.0` range; invalid values are stored as unavailable and never promoted to a completed result. If no service is configured or reachable, the job fails with an actionable service-unavailable error; production data is never fabricated.
