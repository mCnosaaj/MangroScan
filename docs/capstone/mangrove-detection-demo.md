# Mangrove Detection Demo

A live, in-app object-detection demo for drone imagery, wired to a Roboflow model.
It lives on the **AI Processing** page as the *Live Mangrove Detection (Beta)* panel.

This is a **proof-of-concept of the pipeline**, not accurate results. It runs against
the public `mangrove-dataset/2` model (~20% mAP), so treat detections as a
demonstration that the integration works end-to-end. Accuracy is the next phase,
once we annotate our own Avicennia marina / Rhizophora apiculata / Sonneratia alba
data and train a model.

## Run it locally (no deploy — use this for the defense)

1. In `.env.local`, set:
   ```
   Configure `ROBOFLOW_API_KEY` as a Supabase Edge Function secret.
   VITE_ROBOFLOW_MODEL=mangrove-dataset/2
   ```
   Detection runs through the authenticated Supabase Edge Function —
   no Supabase function needed.
2. `npm run dev`
3. Sign in → open **AI Processing** → *Live Mangrove Detection* → choose a drone
   image → **Run detection**. Boxes and per-class counts render over the image.

> Security: with the browser path, the key ships in the client bundle. Use a
> throwaway/demo key and **regenerate it in Roboflow after the defense**. For
> anything shared or public, use the Edge Function path below instead.

## Production path (key stays server-side)

1. Do not create a browser-exposed Roboflow key in `.env.local`.
2. Set the secret and deploy the function:
   ```
   supabase secrets set ROBOFLOW_API_KEY=<your Roboflow private API key>
   supabase secrets set ROBOFLOW_MODEL=mangrove-dataset/2   # optional
   supabase functions deploy roboflow-detect
   ```
3. The app calls `functions/v1/roboflow-detect` with the signed-in user's token;
   the key never reaches the browser.

## Swapping in your own trained model

Once you annotate and train in Roboflow, change the model id (workspace project /
version), e.g. `VITE_ROBOFLOW_MODEL=mangroscan-species/3` (local) or
`supabase secrets set ROBOFLOW_MODEL=mangroscan-species/3` (production). No code
change needed.

## Tuning

- `VITE_ROBOFLOW_CONFIDENCE` / `ROBOFLOW_CONFIDENCE` — min confidence % (default 20;
  low on purpose because the demo model is weak).
- `VITE_ROBOFLOW_OVERLAP` / `ROBOFLOW_OVERLAP` — max box overlap % before NMS merges
  them (default 50).

## Files

- `supabase/functions/roboflow-detect/index.ts` — Edge Function (production path).
- `src/services/detectionService.ts` — client service; picks browser vs Edge path.
- `src/components/ai/MangroveDetectionPanel.tsx` — the UI panel.
