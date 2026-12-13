# Manual handover

## Maintain the release

1. Start from the four revisions in [Verification](VERIFICATION.md). Review changed routes, Laravel policies and controllers, Expo route groups and scientific data contracts.
2. Edit the relevant chapter in `content/` or role sheet in `guides/`. A figure reference resolves to a manifest identity, numbered caption and marker explanations.
3. Regenerate the route inventory. Update the action-level workflow record with the observed result and verification status. Identify whether a fresh capture uses training responses or authorised data.
4. Keep exact originals under `screenshots/original/`. For new artwork, change the crop bounds and marker positions in `scripts/prepare-assets.py` and derive the cropped and annotated files. Capture a new original for changed release screens.
5. Build using [README.md](README.md). Check the output and inspect all rendered pages for placement and privacy.

## Recapture

- Start the authorized local Laravel configuration with the existing data and services. This edition used Web port 5240, Laravel development port 8874 and Expo Web port 5241. Set `MANGROSCAN_MANUAL_CAPTURE_DIR` to the `entry-field` subfolder of a private capture directory and run `node docs/user-manual/scripts/capture-entry-and-field.mjs` from the Web root. This script includes the training Expo responses.
- Use the browser harnesses noted in [Verification](VERIFICATION.md) and the manifest source filenames for training roles, maps, planning, validation, reporting and the reference spatial artifacts. The three role dashboards were saved after their successful sign-in assertions in the role browser harness.
- For live local development views, use authorised identities. `capture-result-detail.mjs` accepts a transient local session file through `MANGROSCAN_MANUAL_SESSION`. Its optional annotated-video mode requires an eligible development record. Revoke temporary sessions and remove token files after capture.
- `prepare-assets.py --captures PATH --species PATH` imports sources by the manifest naming convention. Update capture dates and metadata for newly acquired images. Keep the exact original separate from the crop and overlay.

Originals can include details outside the reviewed figure crop. Retain them in the institution's controlled workspace. Git tracks the source and verification records.
