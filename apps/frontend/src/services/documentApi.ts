import { apiClient } from './apiClient';
import type {
  ApiSuccessResponse,
  DashboardSummaryData,
  DocumentDetailData,
  DocumentsListData,
  HealthCheckData,
  StatusFilterValue,
} from '../types';

export const fetchHealth = async (): Promise<HealthCheckData> => {
  const response = await apiClient.get<ApiSuccessResponse<HealthCheckData>>('/health');
  return response.data.data;
};

export const fetchDashboardSummary = async (): Promise<DashboardSummaryData> => {
  const response =
    await apiClient.get<ApiSuccessResponse<DashboardSummaryData>>('/dashboard-summaries');
  return response.data.data;
};

export interface FetchDocumentsParams {
  status?: StatusFilterValue;
  search?: string;
  page?: number;
  limit?: number;
}

export const fetchDocuments = async (
  params: FetchDocumentsParams = {},
): Promise<DocumentsListData> => {
  const queryParams: Record<string, string | number> = {};
  if (params.status && params.status !== 'ALL') {
    queryParams.status = params.status;
  }
  if (params.search && params.search.trim().length > 0) {
    queryParams.search = params.search.trim();
  }
  if (params.page) {
    queryParams.page = params.page;
  }
  if (params.limit) {
    queryParams.limit = params.limit;
  }

  const response = await apiClient.get<ApiSuccessResponse<DocumentsListData>>('/documents', {
    params: queryParams,
  });
  return response.data.data;
};

export const fetchDocumentById = async (documentId: string): Promise<DocumentDetailData> => {
  const response = await apiClient.get<ApiSuccessResponse<DocumentDetailData>>(
    `/documents/${documentId}`,
  );
  return response.data.data;
};

export const uploadClinicalDocument = async (
  file: File,
  onProgress?: (percent: number) => void,
): Promise<DocumentDetailData> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await apiClient.post<ApiSuccessResponse<DocumentDetailData>>(
    '/documents',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      onUploadProgress: (event) => {
        if (onProgress && event.total) {
          const percent = Math.round((event.loaded * 100) / event.total);
          onProgress(percent);
        }
      },
    },
  );
  return response.data.data;
};

export const retryDocumentProcessing = async (documentId: string): Promise<DocumentDetailData> => {
  const response = await apiClient.post<ApiSuccessResponse<DocumentDetailData>>(
    `/documents/${documentId}/processing-attempts`,
  );
  return response.data.data;
};
