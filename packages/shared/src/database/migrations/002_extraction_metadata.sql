-- Add non-PII extraction transparency metadata (processor provider, mock indicator, rule notes)
ALTER TABLE extracted_results
  ADD COLUMN IF NOT EXISTS extraction_metadata JSONB;
