import type { NextFunction, Request, Response } from 'express';
import type { ListDocumentsQuery, UploadedFileLike } from '@clinicworks/shared';
import { sendSuccess } from '@clinicworks/shared/utils';
import { validateUploadedPdfFile } from '@clinicworks/shared/validation';
import type { DocumentService } from '../services/documentService';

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
        contentType: validFile.mimetype,
        fileSize: validFile.size,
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
      const document = await this.documentService.retryDocument(req.params.documentId);
      sendSuccess(res, document, 201);
    } catch (err) {
      next(err);
    }
  };
}
