import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient, type ContainerClient } from '@azure/storage-blob';
import type {
  AzureBlobStorageConfig,
  IStorageService,
  SaveFileOptions,
  StoredFileResult,
} from '../types/index';
import { ConfigurationError, StorageError } from '../utils/errors';
import { logger } from '../config/logger';
import { telemetry } from '../telemetry/index';

const resolveAccountUrl = (config: AzureBlobStorageConfig): string => {
  if (config.accountUrl && config.accountUrl.trim().length > 0) {
    return config.accountUrl.trim().replace(/\/+$/, '');
  }
  if (config.accountName && config.accountName.trim().length > 0) {
    return `https://${config.accountName.trim()}.blob.core.windows.net`;
  }
  throw new ConfigurationError(
    'Azure Blob Storage requires AZURE_STORAGE_ACCOUNT_NAME or AZURE_STORAGE_ACCOUNT_URL.',
  );
};

export class AzureBlobStorageAdapter implements IStorageService {
  private readonly containerName: string;
  private readonly containerClient: ContainerClient;

  constructor(config: AzureBlobStorageConfig) {
    const accountUrl = resolveAccountUrl(config);
    const containerName = config.containerName.trim();
    if (!containerName) {
      throw new ConfigurationError(
        'Azure Blob Storage requires AZURE_STORAGE_CONTAINER_NAME to be configured.',
      );
    }

    this.containerName = containerName;
    const credential = new DefaultAzureCredential();
    const blobServiceClient = new BlobServiceClient(accountUrl, credential);
    this.containerClient = blobServiceClient.getContainerClient(containerName);
  }

  public getProviderName = (): string => `azure-blob-storage (${this.containerName})`;

  public saveFile = async (buffer: Buffer, options: SaveFileOptions): Promise<StoredFileResult> => {
    const blobName = `documents/${options.documentId}.pdf`;
    const blockBlobClient = this.containerClient.getBlockBlobClient(blobName);

    try {
      await blockBlobClient.uploadData(buffer, {
        blobHTTPHeaders: {
          blobContentType: options.contentType || 'application/pdf',
        },
        metadata: {
          documentId: options.documentId,
        },
        conditions: {
          ifNoneMatch: '*',
        },
      });

      logger.info(
        { documentId: options.documentId, blobName, size: buffer.length },
        'Uploaded PDF to private Azure Blob Storage container',
      );

      return {
        filePath: blobName,
        size: buffer.length,
      };
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to upload PDF to Blob Storage');
      logger.error(
        { err: error, documentId: options.documentId, blobName },
        'Azure Blob Storage upload failed',
      );
      telemetry.trackException(error, {
        category: 'storage_upload_failure',
        documentId: options.documentId,
      });
      throw new StorageError('Unable to store PDF document in Azure Blob Storage.');
    }
  };

  public getFile = async (filePath: string): Promise<Buffer> => {
    const blockBlobClient = this.containerClient.getBlockBlobClient(filePath);
    try {
      return await blockBlobClient.downloadToBuffer();
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to download PDF from Blob Storage');
      logger.error({ err: error, filePath }, 'Azure Blob Storage download failed');
      telemetry.trackException(error, {
        category: 'storage_download_failure',
      });
      throw new StorageError('Unable to retrieve original PDF document from Azure Blob Storage.');
    }
  };

  public deleteFile = async (filePath: string): Promise<void> => {
    const blockBlobClient = this.containerClient.getBlockBlobClient(filePath);
    try {
      await blockBlobClient.deleteIfExists();
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to delete PDF from Blob Storage');
      logger.error({ err: error, filePath }, 'Azure Blob Storage delete failed');
      telemetry.trackException(error, {
        category: 'storage_delete_failure',
      });
      throw new StorageError('Unable to delete PDF document from Azure Blob Storage.');
    }
  };

  public exists = async (filePath: string): Promise<boolean> => {
    const blockBlobClient = this.containerClient.getBlockBlobClient(filePath);
    return blockBlobClient.exists();
  };
}
