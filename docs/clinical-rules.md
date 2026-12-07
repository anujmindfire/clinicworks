# ClinicWorks Clinical Processing Rules

All clinical business logic is isolated in pure TypeScript modules under `apps/backend/src/services/clinical/` and executed independently of HTTP controllers and storage/OCR adapters.

## 1. Blood Pressure Rules (`bloodPressureRules.ts`)

1. **Adult-only extraction**: If `patientAge < 18`, Blood Pressure is intentionally omitted (`null`).
2. **Pair validity**: Both systolic and diastolic must be present, finite, within plausible physiological limits (`systolic 50–300`, `diastolic 30–200`), and satisfy `systolic > diastolic`.
3. **Context exclusion**: Readings labeled or categorized as `goal`, `target`, `previous`, `historical`, `past`, `prior`, `reference_range`, or `example` are ignored.
4. **Selection priority**:
   - If multiple qualifying readings exist and valid dates reliably determine a single most recent reading, select the **most recent**.
   - If multiple readings tie for the most recent date, or if missing/incomplete dates prevent determining the most recent reading, select the reading with the **lowest `systolic + diastolic` sum**.

## 2. HbA1c Rules (`hba1cRules.ts`)

1. **Context exclusion**: Goal values, targets, historical examples, previous values, and reference ranges are ignored.
2. **Value validity**: Finite percentage between `2.0%` and `25.0%`.
3. **Selection priority**: When multiple qualifying HbA1c values exist, select the **lowest** value.
4. **Assignment-Specific Classification**:
   - Checked **first**: `value > 5.9` → `Diabetes`
   - Checked **second**: `value > 5.7` → `Prediabetes`
   - Otherwise (`value <= 5.7`) → `Normal`

> **Disclaimer:** These thresholds and labels are **assignment-specific classifications** implemented for this platform exercise and are **not clinical diagnoses**.

## 3. Confidence Score & Status (`confidenceService.ts`)

- When a future AI/OCR model supplies a confidence score in `[0, 1]`, that score is validated and adjusted if required fields are missing or warnings exist.
- When model confidence is unavailable (e.g., local rule-based mock processing), a documented heuristic computes confidence from:
  - Document source type (`selectable_text` = `0.55`, `hybrid` = `0.45`, `scanned_image` = `0.40`, `unknown` = `0.30`)
  - Clinical field completeness (`+0.20` BP satisfied or legitimately excluded for age `<18`, `+0.20` HbA1c extracted)
  - Measurement date availability (`+0.04`)
  - Extraction warnings penalty (`-0.08` per warning)
- Outcomes:
  - `SUCCESS`: Confidence `>= 0.80`, required clinical fields satisfied, and not an unverified scanned mock PDF.
  - `NEEDS_REVIEW`: Partial extraction, confidence `< 0.80`, or scanned PDF requiring real OCR verification.
  - `FAILED`: Extraction threw an error or document was unreadable.

## 4. Processing Attempts & Retry Integrity

- Failed documents remain visible in the database and UI.
- Retrying fetches the original uploaded file via `IStorageService.getFile(doc.filePath)`.
- A new `processing_attempts` row is appended with `attempt_number = previous_max + 1`.
- No duplicate `documents` row is created; the existing `documents` row and `extracted_results` row are updated upon completion.
