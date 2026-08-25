# Long-form editor contract audit

Date: 2026-08-25

Authority: `docs/FRONTEND_API_MANUAL.md` and the Laravel
`docs/RICH_TEXT_PERSISTENCE.md` contract finalized on 2026-08-25.

## Decision

RPT-02 and RPT-04 now explicitly define `summary`, `interpretation`,
`limitations`, and `recommendations` as UTF-8 Markdown source stored in the
existing PostgreSQL `TEXT` columns. These four fields use the shared
`RichTextEditor`; all other audited fields remain plain text or structured JSON.

The editor serializes Markdown, never HTML or editor-specific JSON. Read-only
report content uses `react-markdown` with raw HTML disabled, an explicit element
allowlist, `rehype-sanitize`, and URL filtering limited to `http`, `https`, and
`mailto`. Existing plain text is valid Markdown and therefore remains compatible.

## Audited fields

| Page / form | Field(s) | Current component | Laravel contract | Storage format / limit | Decision |
| --- | --- | --- | --- | --- | --- |
| Survey-site create/edit | `description`, `access_notes` | Textarea / `AppTextarea` | SITE-02, SITE-04 string fields | Plain text; no format discriminator | Retain plaintext |
| Boundary and plot planning | `description` | Textarea | BOUND-02, PLOT-02 string field | Plain text; no format discriminator | Retain plaintext |
| Mission creation | `mission_objective` | Textarea | MSN-02 required string | Plain text; no format discriminator | Retain plaintext |
| Mission approval | `notes` | Textarea | MSN-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Flight create/complete | `notes` | Textarea | FLT-02, FLT-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Flight checklist | `remarks` | Textarea where editable | CHK-01 optional string | Plain text; no format discriminator | Retain plaintext |
| Media quality review | `notes` | Textarea where editable | MEDIA-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Validation session and evidence | `notes`, completion notes, review/resolution notes | Textarea / `AppTextarea` | VAL-02, GT-01, MATCH-01, VAL-05, CONF-02 string fields | Plain text; no format discriminator | Retain plaintext |
| Report draft/edit | `summary`, `interpretation`, `limitations`, `recommendations` | `RichTextEditor` / `MarkdownContent` | RPT-02/RPT-04 Markdown contract | UTF-8 Markdown source; PostgreSQL `TEXT`; 20,000 source characters per field | Adopt restrained WYSIWYG and sanitized display |
| Report title/audience | `report_title`, `audience` | Input | RPT-02/RPT-04 strings | Plain text; 200 / 2,000 characters | Retain plaintext |
| Report approval | `notes` | `AppTextarea` | RPT-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Processing job cancellation | `reason` | `AppTextarea` | JOB-05 optional string | Plain text; no format discriminator | Retain plaintext |
| AI model deployment | `release_notes` | `AppTextarea` | MODEL-03 optional string | Plain text; no format discriminator | Retain plaintext |
| Training dataset creation | `description` | `AppTextarea` | DATASET-02 optional field | Plain text; no Markdown opt-in | Retain plaintext |
| Annotation object replacement | `objects` | JSON code textarea | ANN-03 structured object array | JSON, not prose markup | Keep structured JSON editor |
| Organization administration | `address` | Textarea | ORG-02, ORG-04 string field | Plain text; no format discriminator | Retain plaintext |

The legacy canvas-style annotation page and legacy report wizard are not current
Laravel routes. They are not editor candidates unless their workflows are
reintroduced through documented endpoints.

## Implemented Markdown subset

The toolbar exposes bold, italic, level-two heading, bullet list, ordered list,
safe link, undo, and redo. The persistence contract also permits paragraphs, line
breaks, level-two/three headings, block quotes, inline code, and fenced code.
Images, embedded media, tables, task lists, raw HTML, scripts, styles, iframes,
data URLs, and JavaScript URLs are excluded.

The controlled value is always `editor.getMarkdown()`. External RPT-03/RPT-04
values reopen with `contentType: "markdown"`; server-confirmed content remains
authoritative after save. An exact 20,000-character source guard preserves the
last valid value and announces the recovery action. Editor and Markdown packages
are split into route-loaded vendor chunks so dashboard startup does not eagerly
pay the editor cost.

## Verification

`npm run test:rich-text-browser` exercises continuous typing, selection-reactive
toolbar state, bold/list/link serialization, undo/redo, the 20,000-character
boundary, RPT-04 submission and read-back, raw-HTML suppression, unsafe-link
removal, and desktop/mobile overflow. The bounded Impeccable review covered
editable and read-only report surfaces at 1440 px and 390 px.
