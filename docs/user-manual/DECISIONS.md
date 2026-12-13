# Documentation decisions

- Use committed application code to define release behavior. Record data provenance separately for each figure.
- On Windows, use a supported Expo web runtime in an iPad-sized viewport if a native iPad or simulator is unavailable. Keep native permissions, device hardware and field telemetry checks distinct from browser observations.
- Keep demonstration geometry, role fixtures and research reference data explicitly distinguishable.
- Preserve raw files separately from cropped and annotated figures. Review capture privacy before committing assets.
- Use the Documents skill for editorial structure and render inspection, Playwright with Chrome for the real client captures, Pillow for numbered overlays and diagrams, python-docx for editable Word output, Word 16 for pagination and PDF export, and PyMuPDF for page verification and review sheets.
- Use PDF and Word delivery files for readers, separate guide files for training, and the tracked source and manifests for long-term maintenance. Keep original evidence under local workspace access controls.
