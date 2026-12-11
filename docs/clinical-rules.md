# ClinicWorks Clinical Processing Rules

All clinical business logic is isolated in pure TypeScript modules under `packages/shared/src/clinical/` (`@clinicworks/shared/clinical`) and shared identically by the Azure Function App and Backend API.

## 1. Document Type Classification (`clinicalRulesEngine.ts`)

- OpenAI classifies each document as `BP`, `A1C`, `BOTH`, or `UNKNOWN`.
- `resolveDocumentType` deterministically confirms the final `document_type` from extracted valid measures (or minor-age BP exclusion / candidate mentions) so downstream confidence scoring and UI reporting are consistent.

## 2. Blood Pressure Rules (`bloodPressureRules.ts`)

1. **Adult-only extraction**: If `patientAge < 18`, Blood Pressure is intentionally omitted (`null`).
2. **Pair validity**: Both systolic and diastolic must be present, finite, within plausible physiological limits (`systolic 50–300`, `diastolic 30–200`), and satisfy `systolic > diastolic`.
3. **Context exclusion**: Readings labeled or categorized as `goal`, `target`, `previous`, `historical`, `past`, `prior`, `reference_range`, or `example` are ignored.
4. **Selection priority**:
   - If multiple qualifying readings exist and valid dates reliably determine a single most recent reading, select the **most recent**.
   - If multiple readings tie for the most recent date, or if missing/incomplete dates prevent determining the most recent reading, select the reading with the **lowest `systolic + diastolic` sum**.

## 3. HbA1c Rules (`hba1cRules.ts`)

1. **Context exclusion**: Goal values, targets, historical examples, previous values, and reference ranges are ignored.
2. **Value validity**: Finite percentage between `2.0%` and `25.0%`.
3. **Selection priority**: When multiple qualifying HbA1c values exist, select the **lowest** value.
4. **Assignment-Specific Classification**:
   - Checked **first**: `value > 5.9` → `Diabetes`
   - Checked **second**: `value > 5.7` → `Prediabetes`
   - Otherwise (`value <= 5.7`) → `Normal`

> **Disclaimer:** These thresholds and labels are **assignment-specific classifications** implemented for this platform exercise and are **not clinical diagnoses**.

## 4. Confidence Score & Status (`confidenceService.ts`)

- Completeness is evaluated against the classified `document_type`:
  - `BP`: requires a valid BP reading (or minor-age `<18` exclusion).
  - `A1C`: requires a valid HbA1c value.
  - `BOTH`: requires both BP (or minor exclusion) and HbA1c.
  - `UNKNOWN`: flagged `NEEDS_REVIEW` (capped at `0.45`).
- When Azure Document Intelligence + Azure OpenAI supply confidence (`0.65 * modelConfidence + 0.35 * ocrConfidence`), the score is adjusted downward (`-0.12`) only if expected measures for `document_type` are missing, plus `-0.05` per warning.
- When model confidence is unavailable (local rule-based mock processing), a heuristic computes confidence from:
  - Document source type (`selectable_text` = `0.55`, `hybrid` = `0.45`, `scanned_image` = `0.40`, `unknown` = `0.30`)
  - Clinical field completeness (`+0.40` for complete single-measure `BP` or `A1C`; `+0.20` each for `BOTH`)
  - Measurement date availability (`+0.04`)
  - Extraction warnings penalty (`-0.08` per warning)
- Outcomes:
  - `SUCCESS`: Confidence `>= 0.80`, expected clinical fields for `document_type` satisfied, and not an unverified scanned mock PDF.
  - `NEEDS_REVIEW`: Missing/incomplete extraction, confidence `< 0.80`, or scanned PDF processed by local mock.
  - `FAILED`: Technical error prevented processing (retryable).

## 5. Image-Based / Scanned PDF Processing & Known Failure Cases

- Selectable-text PDFs and raster/scanned image PDFs are both processed via **Azure AI Document Intelligence (`prebuilt-read`)** followed by **Azure OpenAI (`gpt-4.1-mini`)** structured JSON extraction.
- **Documented Failure / Review Cases**:
  - **Blank or severely degraded scans (< 5 OCR characters)**: Returned as `UNKNOWN` / `NEEDS_REVIEW` with confidence `<= 0.35` and a warning (`insufficient readable text`).
  - **Low-resolution / rotated / handwritten scans**: Lower word-level OCR confidence pulls the combined confidence below `0.80`, automatically routing the document to `NEEDS_REVIEW` rather than silently auto-approving.
  - **Document Intelligence Free (`F0`) tier page limit**: `F0` processes the first 2 pages of multi-page PDFs; upgrade to `S0` for multi-page clinical packets.
  - **Malformed / non-PDF uploads**: Rejected at upload with HTTP `400` (`%PDF-` magic-header validation) or persisted as `FAILED` if corrupted downstream.

## 6. Processing Attempts & Retry Integrity

- Failed, Needs Review, and Success documents remain visible in PostgreSQL and the UI, and can all be reprocessed via the **Retry** action (concurrent retries while `PENDING`/`PROCESSING` return `409 Conflict`).
- Retrying fetches the original uploaded PDF via `IStorageService.getFile(doc.filePath)`, appends a new `processing_attempts` row (`attempt_number = previous_max + 1`), and updates the existing `documents` and `extracted_results` rows without duplicating the document.
