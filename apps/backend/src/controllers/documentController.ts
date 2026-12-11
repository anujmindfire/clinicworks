import type { NextFunction, Request, Response } from 'express';
import type { ListDocumentsQuery, UploadedFileLike } from '@clinicworks/shared';
import { sendSuccess } from '@clinicworks/shared/utils';
import { validateUploadedPdfFile } from '@clinicworks/shared/validation';
import type { DocumentService } from '../services/documentService';

const resolveProcessedBy = (req: Request): string => {
  const easyAuthName = req.header('x-ms-client-principal-name')?.trim();
  if (easyAuthName) {
    return easyAuthName.slice(0, 120);
  }
  const explicitUser = req.header('x-processed-by')?.trim();
  if (explicitUser) {
    return explicitUser.slice(0, 120);
  }
  return 'User';
};

export class DocumentController {
  private readonly documentService: DocumentService;
  private readonly maxUploadBytes: number;

  constructor(documentService: DocumentService, maxUploadSizeMb: number) {
    this.documentService = documentService;
    this.maxUploadBytes = maxUploadSizeMb * 1024 * 1024;
  }

  public uploadDocument = async (
    req: Request & { file?: UploadedFileLike },
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const validFile = validateUploadedPdfFile(req.file, this.maxUploadBytes);

      const document = await this.documentService.uploadAndProcess({
        buffer: validFile.buffer,
        originalFilename: validFile.originalname,
        contentType: validFile.mimetype || 'application/pdf',
        fileSize: validFile.size,
        processedBy: resolveProcessedBy(req),
      });

      sendSuccess(res, document, 201);
    } catch (err) {
      next(err);
    }
  };

  public listDocuments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.query as unknown as ListDocumentsQuery;
      const result = await this.documentService.listDocuments(query);
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  };

  public getDocumentById = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const document = await this.documentService.getDocumentById(req.params.documentId);
      sendSuccess(res, document, 200);
    } catch (err) {
      next(err);
    }
  };

  public retryDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const document = await this.documentService.retryDocument(
        req.params.documentId,
        resolveProcessedBy(req),
      );
      sendSuccess(res, document, 201);
    } catch (err) {
      next(err);
    }
  };
}
