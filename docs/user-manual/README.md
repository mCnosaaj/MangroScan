# MangroScan User and Operations Manual

This directory contains 16 editable chapters, five supplementary guides, figure and diagram definitions, verification records and Word build scripts. The Web repository owns the manual. Laravel, Expo and the AI service are independently versioned.

- [Coverage and chapter index](COVERAGE.md)
- [Workflow verification](VERIFICATION.md)
- [Known limitations](known-limitations.md)
- [Capture and authoring decisions](DECISIONS.md)
- [Handover](HANDOVER.md)
- [Progress and release record](PROGRESS.md)

## Regenerate the edition

Run from the Web repository root in Windows PowerShell with Python 3.11 or later and installed desktop Word. Place the supplied originals under the paths in the screenshot manifest. For recapture, use the handover.

```powershell
python -m pip install -r docs/user-manual/scripts/requirements.txt
python docs/user-manual/scripts/inventory.py
python docs/user-manual/scripts/prepare-assets.py
python docs/user-manual/scripts/generate-diagrams.py
python docs/user-manual/scripts/generate-manual.py
& docs/user-manual/scripts/render-word.ps1
python docs/user-manual/scripts/verify-manual.py
python docs/user-manual/scripts/generate-guides.py
Get-ChildItem docs/user-manual/output/MangroScan_*_Guide.docx,docs/user-manual/output/MangroScan_*_Start.docx |
    ForEach-Object { & docs/user-manual/scripts/render-word.ps1 -Document $_.FullName }
```

The Word export refreshes the editable contents, figure and table fields and adds PDF heading bookmarks. After editing Word content, use **References → Update Table → Update entire table**. The verifier writes contact sheets, page images and measured counts to `rendered/final/`. Review the pages after changes.
