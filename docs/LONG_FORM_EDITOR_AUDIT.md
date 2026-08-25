# Long-form editor contract audit

Date: 2026-08-25

Authority: `docs/FRONTEND_API_MANUAL.md`

## Decision

MangroScan must continue sending and rendering long-form fields as plain text. The
current Laravel contract declares these values as JSON strings and does not declare
HTML, Markdown, a structured rich-text document, or a companion content-format
field. Introducing a WYSIWYG editor that serializes markup would therefore change
the API semantics without an approved backend contract.

The shared `AppTextarea` remains the compatible editor primitive. React text
interpolation escapes the stored content, and report previews preserve plain-text
line breaks without using `dangerouslySetInnerHTML`. No sanitizer is required while
the application does not render stored markup.

## Audited fields

| Page / form | Field(s) | Current component | Laravel contract | Storage format | Decision |
| --- | --- | --- | --- | --- | --- |
| Survey-site create/edit | `description`, `access_notes` | Textarea / `AppTextarea` | SITE-02, SITE-04 string fields | Plain text; no format discriminator | Retain plaintext |
| Boundary and plot planning | `description` | Textarea | BOUND-02, PLOT-02 string field | Plain text; no format discriminator | Retain plaintext |
| Mission creation | `mission_objective` | Textarea | MSN-02 required string | Plain text; no format discriminator | Retain plaintext |
| Mission approval | `notes` | Textarea | MSN-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Flight create/complete | `notes` | Textarea | FLT-02, FLT-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Flight checklist | `remarks` | Textarea where editable | CHK-01 optional string | Plain text; no format discriminator | Retain plaintext |
| Media quality review | `notes` | Textarea where editable | MEDIA-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Validation session and evidence | `notes`, completion notes, review/resolution notes | Textarea / `AppTextarea` | VAL-02, GT-01, MATCH-01, VAL-05, CONF-02 string fields | Plain text; no format discriminator | Retain plaintext |
| Report draft/edit | `summary`, `interpretation`, `limitations`, `recommendations` | Textarea | RPT-02, RPT-03 nullable strings | Plain text; preview uses preserved line breaks | Retain plaintext |
| Report approval | `notes` | `AppTextarea` | RPT-06 optional string | Plain text; no format discriminator | Retain plaintext |
| Processing job cancellation | `reason` | `AppTextarea` | JOB-05 optional string | Plain text; no format discriminator | Retain plaintext |
| AI model deployment | `release_notes` | `AppTextarea` | MODEL-03 optional string | Plain text; no format discriminator | Retain plaintext |
| Training dataset creation | `description` | `AppTextarea` | DATASET-02 optional field | Plain text; format not finalized | Retain plaintext |
| Annotation object replacement | `objects` | JSON code textarea | ANN-03 structured object array | JSON, not prose markup | Keep structured JSON editor |
| Organization administration | `address` | Textarea | ORG-02, ORG-04 string field | Plain text; no format discriminator | Retain plaintext |

The legacy canvas-style annotation page and legacy report wizard are not current
Laravel routes. They are not candidates for editor adoption unless their workflows
are reintroduced through documented endpoints.

## Backend contract required for rich text

Rich text can be adopted only after the API manual explicitly defines, per field:

- an accepted serialization such as sanitized HTML, Markdown, or a versioned JSON document;
- request validation and maximum size for that serialization;
- response behavior for existing plaintext records;
- a content-format/version discriminator when mixed records are possible; and
- the server/client sanitation boundary.

Once defined, the frontend should select one React-compatible editor, wrap it in a
single controlled MangroScan component, use an established sanitizer for HTML
display, migrate one bounded domain at a time, and add reopen/focus/submission
browser coverage. Until then, a formatting toolbar would imply persistence that the
API cannot faithfully round-trip.
