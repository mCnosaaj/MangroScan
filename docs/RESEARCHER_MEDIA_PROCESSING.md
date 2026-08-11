# Researcher Media Processing

## Canonical data flow

Mobile uploads are not copied into a web-specific table. The canonical flow is:

```text
media-assets storage object
  -> media_assets
  -> processing_jobs
  -> model_runs
  -> tree_observations / species_classification_results
  -> ai_inference_results / tree_count_summaries
  -> ai-results storage object (when FastAPI returns annotated media)
```

The mobile client uploads to the private `media-assets` bucket and finalizes
the database record through `register_mobile_media_asset`. A successful mobile
sync leaves `media_assets.upload_status = uploaded` and
`processing_status = ready_for_processing`.

Researchers open **Analysis → Captured Assets**. The directory reads real
`media_assets` records through RLS and offers mission, site, media type,
processing state, uploader, flight, and capture-date filters. Detail pages use
short-lived signed URLs for the private source object.

## Processing contract

The browser sends only identifiers and the selected capability to:

```text
POST /functions/v1/mangroscan-ai?action=process-asset
```

The browser never receives or forwards the FastAPI key. The Edge Function:

1. Validates `media_assets.process`, mission access, flight approval, service
   availability, capability availability, upload state, file type, and size.
2. Rejects duplicate active jobs for the same source asset.
3. Creates a `queued` processing job before inference and changes it to
   `running` only when execution starts.
4. Downloads the private source object with the service role.
5. Calls the existing versioned FastAPI endpoint with server-only `X-API-Key`
   and a persisted `X-Request-ID`.
6. Creates only the detector and/or classifier model runs required by the
   selected capability.
7. Persists row-level inference results and applicable domain observations,
   classifications, and count summaries.
8. Copies annotated output into the private `ai-results` bucket.
9. Finalizes job and media state. Results below the 0.80 confidence threshold
   set the media to `needs_review`.

For video, the displayed value is **detections across processed frames**. It is
not presented as a unique tracked-tree count.

## Retry and failure behavior

Failed jobs are retained. Retry creates a new processing job with an incremented
`attempt_number` and `retry_of_job_id`; it never overwrites the original attempt.
The active-job partial unique index and server validation prevent double
submission. Every UI error includes safe text, while the request ID remains
available in job history for log correlation.

`result_persistence_status` distinguishes inference completion from durable
result persistence. If result or annotated-output persistence fails, the job is
failed rather than displaying a transient response as a successful result.

## Access control

- `media_assets.read`: Researcher, Environmental Specialist, System Administrator.
- `media_assets.process`: Researcher only.
- Drone Operators keep access to their own uploads and flights through the
  existing mobile permissions.
- Source media, jobs, model runs, result rows, and annotated outputs are limited
  to the user's organization and an accessible mission.
- Both storage buckets are private. Browser access uses expiring signed URLs.

The Edge Function still requires `processing_jobs.create`; `media_assets.process`
is an additional, narrower researcher authorization boundary.

## Deployment

Apply migrations, then deploy the existing Edge Function:

```powershell
supabase db push
supabase functions deploy mangroscan-ai
```

The FastAPI service must be reachable from the hosted Edge runtime. A developer
tunnel is suitable only while it is active and should use HTTPS. Microsoft Dev
Tunnels cap web-forwarded request bodies at 16 MB, so the Edge Function sends a
15-minute private `media-assets` URL to `/api/v1/source`; FastAPI validates and
streams the object instead of receiving the video body through the tunnel.
Register or update the service in **AI Management**, verify health and
synchronized models, then test with mobile media from a flight whose current
`review_status` is `approved` and execution status is `completed`.

## Verification checklist

- Researcher can browse only accessible mission assets.
- Environmental Specialist can view source evidence but cannot start processing.
- Drone Operator cannot open the researcher workspace.
- Unsupported or incomplete uploads cannot be processed.
- Image and video select the matching endpoint suffix.
- Combined analysis is recommended only when enabled.
- Classification requires the isolated-tree confirmation.
- Double-clicks or concurrent tabs create only one active job.
- Completed results survive reload and include job, run, request, mission,
  flight, and source-media provenance.
- Failed jobs remain visible and produce a new linked attempt when retried.
- Low-confidence results link into the existing confidence review workflow.
