# ClinicWorks REST API Documentation

Base URL (local development): `http://localhost:4000/api`

## Standard Response Envelope

### Success Response

```json
{
  "success": true,
  "data": {}
}
```

### Error Response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error summary",
    "details": {}
  }
}
```

---

## Endpoints

### 1. `GET /api/health`

Returns service uptime, database connectivity, active storage provider, and processor mode.

- **Status Codes**: `200 OK`, `503 Service Unavailable`

### 2. `POST /api/documents`

Creates a clinical document by uploading a PDF (`multipart/form-data`, field `file`), runs extraction and clinical rules, and records processing attempt `#1`.

- **Validation**: `.pdf`, MIME `application/pdf`, `%PDF-` magic header, max 10 MB
- **Status Codes**: `201 Created`, `400 Bad Request`, `413 Payload Too Large`

### 3. `GET /api/documents`

Lists uploaded documents with extracted results and attempt counts.

- **Query Parameters**:
  - `status`: `ALL` | `SUCCESS` | `NEEDS_REVIEW` | `FAILED` | `PENDING` | `PROCESSING`
  - `search`: Filename substring match
  - `page`: Page number (default `1`)
  - `limit`: Page size `1..100` (default `20`)
- **Status Codes**: `200 OK`, `400 Bad Request`

### 4. `GET /api/documents/:documentId`

Retrieves a single document with extracted clinical results and ordered processing attempt history.

- **Path Parameters**: `documentId` (UUID)
- **Status Codes**: `200 OK`, `400 Bad Request`, `404 Not Found`

### 5. `POST /api/documents/:documentId/processing-attempts`

Creates a new processing attempt (retry) for a `FAILED` or `NEEDS_REVIEW` document, reusing the original stored PDF without duplicating the document record.

- **Path Parameters**: `documentId` (UUID)
- **Status Codes**: `201 Created`, `400 Bad Request`, `404 Not Found`, `409 Conflict`

### 6. `GET /api/dashboard-summaries`

Retrieves aggregated counts by status, average confidence score, HbA1c classification distribution, total processing attempts, and the 5 most recent documents.

- **Status Codes**: `200 OK`
