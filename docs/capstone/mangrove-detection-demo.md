# MangroScan FastAPI inference walkthrough

MangroScan uses the existing FastAPI backend for tree detection, direct species
classification, and combined scene analysis. Roboflow and PlantNet are not part
of the active application flow.

## Administrator setup

1. Deploy `supabase/functions/mangroscan-ai`.
2. Configure `MANGROSCAN_AI_CREDENTIAL_ENCRYPTION_KEY` as a Supabase Function
   secret. Never use a `VITE_` variable for the FastAPI key.
3. Open **AI Management → AI Services & Models**.
4. Register the FastAPI origin and `X-API-Key`.
5. Confirm the health response and discovered ONNX detector and PyTorch
   classifier.
6. Synchronize whenever the deployed model metadata changes.

The browser sends a credential to the Edge Function only during registration or
rotation. The function validates the service before encrypting the credential.
Subsequent browser responses contain only the masked state `Configured`.

## Running inference

1. Open Tree Detection or Species Classification under the Researcher or
   Environmental Specialist Analysis navigation.
2. Select a mission and an approved flight.
3. Choose detection, direct classification, or combined analysis and select the
   matching image/video media.
4. Submit the job and retain the displayed request ID for troubleshooting.

Direct classification expects one isolated or tightly cropped tree. Use combined
analysis for survey scenes containing multiple trees.

Every request creates a `processing_jobs` record, sends the same request ID as
`X-Request-ID`, records deployed model runs, persists image-space results, and
stores the annotated output reference. Bounding boxes are not converted into
invented geospatial coordinates.

## Failure tracing

FastAPI 401, 413, 415, 422, 503, and 504 responses are normalized into
user-facing messages. Administrators can locate the matching processing job and
audit records by request ID.
