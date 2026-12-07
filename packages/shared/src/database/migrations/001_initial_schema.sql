-- ClinicWorks Initial Database Schema
-- Privacy Notice: Do not store unnecessary patient-identifying information (PII).
-- Note: Uses PostgreSQL 13+ built-in gen_random_uuid() (no pgcrypto extension required).

-- 1. Uploaded Clinical Documents
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_filename VARCHAR(255) NOT NULL,
  file_path TEXT NOT NULL,
  content_type VARCHAR(100) NOT NULL,
  file_size BIGINT NOT NULL CHECK (file_size > 0),
  processing_status VARCHAR(32) NOT NULL DEFAULT 'PENDING'
    CHECK (processing_status IN ('PENDING', 'PROCESSING', 'SUCCESS', 'NEEDS_REVIEW', 'FAILED')),
  confidence_score NUMERIC(4, 3)
    CHECK (confidence_score IS NULL OR (confidence_score >= 0 AND confidence_score <= 1)),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Extracted Clinical Results (non-PII structured values)
CREATE TABLE IF NOT EXISTS extracted_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  patient_age INTEGER
    CHECK (patient_age IS NULL OR (patient_age >= 0 AND patient_age <= 150)),
  systolic INTEGER
    CHECK (systolic IS NULL OR (systolic >= 50 AND systolic <= 300)),
  diastolic INTEGER
    CHECK (diastolic IS NULL OR (diastolic >= 30 AND diastolic <= 200)),
  bp_measurement_date DATE,
  hba1c_value NUMERIC(4, 2)
    CHECK (hba1c_value IS NULL OR (hba1c_value >= 2.0 AND hba1c_value <= 25.0)),
  hba1c_measurement_date DATE,
  -- Assignment-specific classification only; not a clinical diagnosis
  hba1c_classification VARCHAR(32)
    CHECK (hba1c_classification IS NULL OR hba1c_classification IN ('Diabetes', 'Prediabetes', 'Normal')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_extracted_results_document_id UNIQUE (document_id),
  CONSTRAINT chk_bp_pair_completeness CHECK (
    (systolic IS NULL AND diastolic IS NULL) OR (systolic IS NOT NULL AND diastolic IS NOT NULL)
  )
);

-- 3. Processing Attempts (preserves complete retry history without duplicating document rows)
CREATE TABLE IF NOT EXISTS processing_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  status VARCHAR(32) NOT NULL
    CHECK (status IN ('PENDING', 'PROCESSING', 'SUCCESS', 'NEEDS_REVIEW', 'FAILED')),
  confidence_score NUMERIC(4, 3)
    CHECK (confidence_score IS NULL OR (confidence_score >= 0 AND confidence_score <= 1)),
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  CONSTRAINT uq_processing_attempts_doc_attempt UNIQUE (document_id, attempt_number)
);

-- Trigger to automatically maintain documents.updated_at
CREATE OR REPLACE FUNCTION set_updated_at_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_documents_updated_at ON documents;
CREATE TRIGGER trg_documents_updated_at
BEFORE UPDATE ON documents
FOR EACH ROW
EXECUTE FUNCTION set_updated_at_timestamp();

-- Indexes for dashboard aggregations, filtering, and lookups
CREATE INDEX IF NOT EXISTS idx_documents_processing_status ON documents (processing_status);
CREATE INDEX IF NOT EXISTS idx_documents_created_at ON documents (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_extracted_results_document_id ON extracted_results (document_id);
CREATE INDEX IF NOT EXISTS idx_extracted_results_hba1c_classification ON extracted_results (hba1c_classification);
CREATE INDEX IF NOT EXISTS idx_processing_attempts_doc_attempt ON processing_attempts (document_id, attempt_number DESC);
