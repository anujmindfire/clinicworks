import type {
    DocumentSourceType,
    DocumentType,
    HbA1cClassification,
    ProcessingStatus,
} from '../constants/clinical';

// ============================================================================
// Document & Extraction Interfaces
// ============================================================================

export interface ExtractionMetadata {
    documentSourceType: DocumentSourceType;
    processorProvider: string;
    isMockProcessed: boolean;
    confidenceMethod: 'model' | 'heuristic';
    ruleNotes: string[];
    disclaimer: string;
}

export interface DocumentRecord {
    id: string;
    originalFilename: string;
    filePath: string;
    contentType: string;
    fileSize: number;
    documentType: DocumentType | null;
    processedBy: string;
    dateProcessed: string | null;
    processingStatus: ProcessingStatus;
    confidenceScore: number | null;
    errorMessage: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface ExtractedResultRecord {
    id: string;
    documentId: string;
    patientAge: number | null;
    systolic: number | null;
    diastolic: number | null;
    bpMeasurementDate: string | null;
    hba1cValue: number | null;
    hba1cMeasurementDate: string | null;
    hba1cClassification: HbA1cClassification | null;
    extractionMetadata: ExtractionMetadata | null;
    createdAt: string;
}

export interface ProcessingAttemptRecord {
    id: string;
    documentId: string;
    attemptNumber: number;
    status: ProcessingStatus;
    confidenceScore: number | null;
    errorMessage: string | null;
    startedAt: string;
    completedAt: string | null;
}

export interface DocumentSummaryItem extends DocumentRecord {
    extractedResult: ExtractedResultRecord | null;
    attemptCount: number;
}

export interface DocumentWithDetails extends DocumentRecord {
    extractedResult: ExtractedResultRecord | null;
    processingAttempts: ProcessingAttemptRecord[];
}

export type DocumentDetailData = DocumentWithDetails;

// ============================================================================
// Clinical Rules & Processing Interfaces
// ============================================================================

export type ReadingContextCategory =
    | 'current'
    | 'goal'
    | 'target'
    | 'previous'
    | 'historical'
    | 'past'
    | 'reference_range'
    | 'example';

export interface RawBloodPressureCandidate {
    systolic: number | null;
    diastolic: number | null;
    measurementDate: string | null;
    context: ReadingContextCategory;
    label?: string;
}

export interface RawHbA1cCandidate {
    value: number | null;
    measurementDate: string | null;
    context: ReadingContextCategory;
    label?: string;
}

export interface RawDocumentExtraction {
    documentSourceType: DocumentSourceType;
    documentType?: DocumentType;
    processorProvider: string;
    isMock: boolean;
    patientAge: number | null;
    bpCandidates: RawBloodPressureCandidate[];
    hba1cCandidates: RawHbA1cCandidate[];
    modelConfidence: number | null;
    warnings: string[];
}

export interface SelectedBloodPressure {
    systolic: number;
    diastolic: number;
    measurementDate: string | null;
}

export interface SelectedHbA1c {
    value: number;
    measurementDate: string | null;
    classification: HbA1cClassification;
}

export interface ClinicalEvaluationResult {
    documentType: DocumentType;
    patientAge: number | null;
    bloodPressure: SelectedBloodPressure | null;
    hba1c: SelectedHbA1c | null;
    confidenceScore: number;
    processingStatus: ProcessingStatus;
    metadata: ExtractionMetadata;
}

export interface PdfInspectionResult {
    isValidPdfHeader: boolean;
    extractedText: string;
    hasSelectableText: boolean;
    hasEmbeddedImageMarkers: boolean;
}

// ============================================================================
// Request & API Response Interfaces
// ============================================================================

export interface DocumentIdParams {
  documentId: string;
}

export interface ListDocumentsQuery {
    status: ProcessingStatus | 'ALL';
    search?: string;
    page: number;
    limit: number;
}

export interface UploadedFileLike {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
}

export interface ApiSuccessResponse<T, M = Record<string, unknown>> {
    success: true;
    data: T;
    meta?: M;
}

export interface ApiErrorDetail {
    code: string;
    message: string;
    details?: unknown;
}

export interface ApiErrorResponse {
    success: false;
    error: ApiErrorDetail;
}

export type ApiResponse<T, M = Record<string, unknown>> =
    ApiSuccessResponse<T, M> | ApiErrorResponse;

export interface PaginationMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface DocumentsListData {
    items: DocumentSummaryItem[];
    pagination: PaginationMeta;
}

export interface DashboardSummaryData {
    totalDocuments: number;
    statusCounts: {
        success: number;
        needsReview: number;
        failed: number;
        pending: number;
        processing: number;
    };
    averageConfidence: number | null;
    hba1cClassificationCounts: {
        diabetes: number;
        prediabetes: number;
        normal: number;
        unclassified: number;
    };
    totalProcessingAttempts: number;
    recentDocuments: DocumentSummaryItem[];
    processorInfo: {
        provider: string;
        isMock: boolean;
    };
}

export interface HealthCheckData {
    status: 'ok' | 'degraded';
    service: string;
    version: string;
    timestamp: string;
    uptimeSeconds: number;
    database: {
        status: 'connected' | 'disconnected' | 'in_memory';
        latencyMs: number | null;
    };
    storage: {
        provider: string;
    };
    processor: {
        provider: string;
        isMock: boolean;
    };
}

// ============================================================================
// Environment & Cross-Cutting Service Interfaces
// ============================================================================

export interface AppEnv {
    NODE_ENV: 'development' | 'test' | 'production';
    PORT?: number;
    BACKEND_PORT: number;
    BACKEND_HOST: string;
    LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
    CORS_ORIGIN: string;
    WEBSITE_HOSTNAME: string;
    DATABASE_URL: string;
    DATABASE_SSL?: boolean;
    DATABASE_POOL_MAX: number;
    REPOSITORY_DRIVER: 'postgres' | 'memory';
    STORAGE_PROVIDER?: 'local' | 'azure_blob';
    LOCAL_STORAGE_PATH: string;
    MAX_UPLOAD_SIZE_MB: number;
    PROCESSING_PROVIDER?: 'mock' | 'azure_ai';
    PROCESSING_MODE?: 'inline' | 'logic_app';
    LOGIC_APP_TRIGGER_URL: string;
    LOGIC_APP_REQUEST_TIMEOUT_MS: number;
    SERVE_FRONTEND_STATIC?: boolean;
    FRONTEND_DIST_PATH: string;
    AZURE_REGION: string;
    AZURE_STORAGE_ACCOUNT_NAME: string;
    AZURE_STORAGE_ACCOUNT_URL: string;
    AZURE_STORAGE_CONTAINER_NAME: string;
    AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT: string;
    AZURE_DOCUMENT_INTELLIGENCE_API_VERSION: string;
    AZURE_OPENAI_ENDPOINT: string;
    AZURE_OPENAI_DEPLOYMENT_NAME: string;
    AZURE_OPENAI_API_VERSION: string;
    AZURE_KEY_VAULT_URL: string;
    APPLICATIONINSIGHTS_CONNECTION_STRING: string;
}

export interface ISecretProvider {
    getSecret(secretName: string): Promise<string | undefined>;
    getProviderName(): string;
}

export interface ITelemetryService {
    trackEvent(name: string, properties?: Record<string, string | number | boolean>): void;
    trackMetric(name: string, value: number, properties?: Record<string, string>): void;
    trackException(error: Error, properties?: Record<string, string>): void;
}

export interface IAuthenticatedUser {
    subjectId: string;
    tenantId?: string;
    roles: string[];
}

// ============================================================================
// Repository, Storage, & Processor Interfaces
// ============================================================================

export interface CreateDocumentInput {
    id: string;
    originalFilename: string;
    filePath: string;
    contentType: string;
    fileSize: number;
    processedBy?: string;
    processingStatus: ProcessingStatus;
}

export interface UpdateDocumentStatusInput {
    documentType?: DocumentType | null;
    dateProcessed?: string | null;
    processingStatus: ProcessingStatus;
    confidenceScore: number | null;
    errorMessage: string | null;
}

export interface UpsertExtractedResultInput {
    documentId: string;
    patientAge: number | null;
    systolic: number | null;
    diastolic: number | null;
    bpMeasurementDate: string | null;
    hba1cValue: number | null;
    hba1cMeasurementDate: string | null;
    hba1cClassification: HbA1cClassification | null;
    extractionMetadata: ExtractionMetadata | null;
}

export interface CreateAttemptInput {
    documentId: string;
    attemptNumber: number;
    status: ProcessingStatus;
}

export interface CompleteAttemptInput {
    documentType?: DocumentType | null;
    status: ProcessingStatus;
    confidenceScore: number | null;
    errorMessage: string | null;
}

export interface DatabaseHealthStatus {
    status: 'connected' | 'disconnected' | 'in_memory';
    latencyMs: number | null;
}

export interface BeginProcessingAttemptResult {
  document: DocumentRecord;
  attempt: ProcessingAttemptRecord;
}

export interface ClaimAttemptForExecutionResult {
  alreadyCompleted: boolean;
  document: DocumentRecord;
  attempt: ProcessingAttemptRecord;
}

export interface IDocumentRepository {
  createDocument(input: CreateDocumentInput): Promise<DocumentRecord>;
  updateDocumentStatus(id: string, input: UpdateDocumentStatusInput): Promise<DocumentRecord>;
  upsertExtractedResult(input: UpsertExtractedResultInput): Promise<ExtractedResultRecord>;
  createAttempt(input: CreateAttemptInput): Promise<ProcessingAttemptRecord>;
  completeAttempt(attemptId: string, input: CompleteAttemptInput): Promise<ProcessingAttemptRecord>;
  getNextAttemptNumber(documentId: string): Promise<number>;
  beginProcessingAttempt(
    documentId: string,
    options?: { allowPending?: boolean; processedBy?: string },
  ): Promise<BeginProcessingAttemptResult>;
  claimAttemptForExecution(
    documentId: string,
    attemptId: string,
  ): Promise<ClaimAttemptForExecutionResult>;
  completeAttemptWithResult(
    documentId: string,
    attemptId: string,
    result: UpsertExtractedResultInput,
    completion: CompleteAttemptInput,
  ): Promise<DocumentWithDetails>;
  failAttempt(
    documentId: string,
    attemptId: string,
    errorMessage: string,
  ): Promise<DocumentWithDetails>;
  findByIdWithDetails(id: string): Promise<DocumentWithDetails | null>;
  listDocuments(query: ListDocumentsQuery): Promise<DocumentsListData>;
  getDashboardSummary(processorInfo: {
    provider: string;
    isMock: boolean;
  }): Promise<DashboardSummaryData>;
  checkHealth(): Promise<DatabaseHealthStatus>;
}

export interface SaveFileOptions {
    originalFilename: string;
    contentType: string;
    documentId: string;
}

export interface StoredFileResult {
    filePath: string;
    size: number;
}

export interface IStorageService {
    saveFile(buffer: Buffer, options: SaveFileOptions): Promise<StoredFileResult>;
    getFile(filePath: string): Promise<Buffer>;
    deleteFile(filePath: string): Promise<void>;
    exists(filePath: string): Promise<boolean>;
    getProviderName(): string;
}

export interface DocumentProcessingContext {
    documentId: string;
    originalFilename: string;
    attemptNumber: number;
}

export interface IDocumentProcessor {
  extract(fileBuffer: Buffer, context: DocumentProcessingContext): Promise<RawDocumentExtraction>;
  getProviderName(): string;
  isMock(): boolean;
}

export interface WorkflowDispatchPayload {
  documentId: string;
  attemptId: string;
  attemptNumber: number;
  triggerType: 'upload' | 'retry';
}

export interface IWorkflowDispatcher {
  dispatch(payload: WorkflowDispatchPayload): Promise<void>;
  getProviderName(): string;
}

export interface ConfidenceInput {
  modelConfidence: number | null;
  documentSourceType: DocumentSourceType;
  documentType: DocumentType;
  isMock: boolean;
  patientAge: number | null;
  bloodPressure: SelectedBloodPressure | null;
  hba1c: SelectedHbA1c | null;
  warnings: string[];
}

export interface ConfidenceAssessment {
  confidenceScore: number;
  confidenceMethod: 'model' | 'heuristic';
  processingStatus: ProcessingStatus;
  notes: string[];
}

export interface AzureAiProcessorConfig {
  documentIntelligenceEndpoint: string;
  documentIntelligenceApiVersion?: string;
  openAiEndpoint: string;
  openAiDeploymentName: string;
  openAiApiVersion?: string;
}

export interface AzureBlobStorageConfig {
  accountName?: string;
  accountUrl?: string;
  containerName: string;
}

export interface UploadDocumentPayload {
  buffer: Buffer;
  originalFilename: string;
  contentType: string;
  fileSize: number;
  processedBy?: string;
}

export interface AppDependencies {
  repository: IDocumentRepository;
  storage: IStorageService;
  processor: IDocumentProcessor;
  workflowDispatcher?: IWorkflowDispatcher;
  processingMode?: 'inline' | 'logic_app';
  corsOrigin: string;
  maxUploadSizeMb: number;
  serveFrontendStatic?: boolean;
  frontendDistPath?: string;
}
