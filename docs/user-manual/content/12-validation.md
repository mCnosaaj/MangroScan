# 12. Environmental Specialist Web application

## Review workload and incoming evidence

Open **Dashboard** for review workload, **Mission Approvals** for planned missions and **Analysis** for scientific results. Check mission scope, source files and model confidence before accepting an interpretation. Use quality review or confidence actions when questionable material needs recapture or more evidence.

{{figure:specialist-dashboard}}

## Create a validation session and choose evidence

1. Open **Ground-Truth Validation**. Use the create-session action when the mission is eligible. Select the mission, applicable site or plot, validation date and method.
2. Open the session workspace. Select an eligible observation from the review queue.
3. Read **Original model output** and inspect the source asset or linked spatial segment. Preserve the model history in the validation record.
4. Select a corresponding field record. Check field code, species, location and measurement context. If no matching record exists and you have the grant, create a ground-truth record from genuine field observations. Enter the location on the map and use the recorded field values and remarks.

{{figure:specialist-review}}

## Match, confirm or correct

1. Choose the decision that the field evidence supports. Confirm a valid match or correct the supported fields. Use the applicable false-positive or false-negative decision when a detected tree lacks field support or a field tree was missed.
2. Record the reason for the correction and verify the selected observation or field record before saving.
3. Reopen the saved match and review the original prediction, accepted values and difference metrics. A corrected value becomes review evidence while the original prediction stays in the history.
4. Recompute accuracy only when the evidence set is suitable. Inspect the metric name and sample size. A location or height difference describes a linked pair. A small or biased validation set cannot establish model-wide performance.
5. Complete the session after the required decisions are saved. Review completed status and use the results in reports where permitted.

{{figure:specialist-completed}}

{{diagram:validation}}

If the field-record dropdown is empty, verify the session and mission scope, then create or select the eligible ground-truth record. Preserve the link between each correction and its field evidence. Use Chapter 13 for botanical references during identification.
