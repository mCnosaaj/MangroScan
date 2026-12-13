# 9. AI inference and scientific results

{{diagram:inference}}

## Process aerial photographs

1. Confirm that the file is an eligible aerial image, attached to the intended mission and flight. The media ingestion request supports JPEG, PNG, TIFF and WebP image types, subject to deployment limits.
2. Open **Captured Assets** and select the file. An authorized reviewer uses the quality controls to accept, reject or request a recapture.
3. With processing permission, choose the supported job type and model in the processing controls. Start the job and monitor its state.
4. Open the resulting record. Compare the original and annotated image when both are available. Inspect the boxes or masks, ranked predictions, model information and confidence. A confidence score expresses model support for a prediction. Validation establishes its field interpretation.

{{figure:ai-image-canopy}}

## Process aerial video

1. Upload the MP4 or QuickTime capture against the correct flight. Review the preview and quality status.
2. Start an eligible video job with the authorized account and monitor it until an output is available.
3. Open the annotated player. Use the frame or time information and tracked boxes to review the observations. Inspect the linked tree result for the model and evidence.

{{figure:ai-video}}

The tracked count is an estimate of distinct supported identities within one video. The service associates detections over time and reconciles eligible fragments. Frame detections, confirmed tracks and site-wide tree counts are different quantities. Long occlusions, separate flyovers, scene cuts, camera movement and overlapping crowns can still split or confuse tracks. Separate videos can contain the same tree. Genus-level predictions must retain genus-level precision. An unknown label is a valid outcome.

## Review a result and escalate

Open **Tree Detection & Counting**, **Species Classification** or **Confidence Review**. Select the correct mission and flight. Open an individual result and check the source, confidence and review status before using it. Refer conflicting evidence to the assigned Environmental Specialist. Preserve the original model prediction and attach the reason for a correction. Do not interpret the aircraft or site location as a tree coordinate when the inference lacks a defensible world transform.

### Processing problems

Check the file type, upload receipt, capture quality, role grant, configured model and job failure summary. If queuing remains pending, provide the job and media identifiers to the administrator. Keep the evidence links for later review.
