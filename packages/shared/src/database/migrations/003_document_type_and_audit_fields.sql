-- Add document classification and processing audit fields required for reporting and UI
ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS document_type VARCHAR(16)
    CHECK (document_type IS NULL OR document_type IN ('BP', 'A1C', 'BOTH', 'UNKNOWN')),
  ADD COLUMN IF NOT EXISTS processed_by VARCHAR(120) NOT NULL DEFAULT 'User',
  ADD COLUMN IF NOT EXISTS date_processed TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_documents_document_type ON documents (document_type);
