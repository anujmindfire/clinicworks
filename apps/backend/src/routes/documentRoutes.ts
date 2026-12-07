import { Router } from 'express';
import { createPdfUploadMiddleware } from '@clinicworks/shared/middleware';
import {
  documentIdParamsSchema,
  listDocumentsQuerySchema,
  validateRequest,
} from '@clinicworks/shared/validation';
import type { DocumentController } from '../controllers/documentController';

export const createDocumentRouter = (
  controller: DocumentController,
  maxUploadSizeMb: number,
): Router => {
  const router = Router();
  const uploadSinglePdf = createPdfUploadMiddleware(maxUploadSizeMb);

  // POST /api/documents - create/upload a clinical PDF document
  router.post('/', uploadSinglePdf, controller.uploadDocument);

  // GET /api/documents - list documents with optional query filters & pagination
  router.get('/', validateRequest({ query: listDocumentsQuerySchema }), controller.listDocuments);

  // GET /api/documents/:documentId - retrieve a single document with extracted results & attempts
  router.get(
    '/:documentId',
    validateRequest({ params: documentIdParamsSchema }),
    controller.getDocumentById,
  );

  // POST /api/documents/:documentId/processing-attempts - create a new processing attempt (retry)
  router.post(
    '/:documentId/processing-attempts',
    validateRequest({ params: documentIdParamsSchema }),
    controller.retryDocument,
  );

  return router;
};
