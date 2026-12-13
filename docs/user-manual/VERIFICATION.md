# Workflow verification

**Edition baseline, 13 December 2026.** Web `f0c5cae`, Laravel `8c3bed6`, Expo `9ff1bc6`, AI and spatial service `bdfa77c`.

The running Web and Expo clients rendered application code. Local Laravel, PostgreSQL and the AI service were available. Fixture-backed tests exercised real browser controls with contract-shaped responses. The [workflow matrix](workflow-verification.csv) distinguishes these from live development and recorded output evidence.

| Status | Workflows | Evidence |
| --- | ---: | --- |
| Executed | 29 | Observed in development, application UI with training responses, or prior verified output as indicated per row |
| Source only | 20 | Checked in the UI and API implementation |
| Hardware unverified | 2 | Requires native device or field hardware |
| Blocked | 2 | Browser case did not reach completion |
| Unavailable | 1 | Mail delivery required the deployment service and an eligible account |

Browser cases covered role entry, administrator AI service view and RBAC readback, membership decisions, survey geometry, manual and autonomous flight plan persistence, specialist correction and completion, report editor readback and E57 inspection. The Web harnesses include `verify-role-ui-browser.mjs`, `verify-specialist-review-browser.mjs`, `verify-operator-workspace-browser.mjs`, `verify-spatial-workspace-browser.mjs` and the geometry, membership, planning and report tests.

The reference viewer loaded actual artifacts with 14 scans, 5,673,634 source points, 14 panoramas and 24 active segments. The selected record showed measurement evidence and unavailable scientific age. An authenticated loopback inference returned HTTP 200 and three model observations on an aerial crop. A separate figure shows a frame from the previously verified tracked video artifact. The live Web raw video preview played. The selected record lacked an annotated switch during capture.

Desktop Microsoft Word renders the DOCX and exports the PDF. The verifier checks chapter headings, Word navigation fields, sequential captions, image alternative text, figure assets, PDF bookmarks, A4 dimensions and readable page content. See [Progress](PROGRESS.md) for visual inspection and measured outputs.
