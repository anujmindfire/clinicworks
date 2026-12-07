import Joi from 'joi';
import { processingStatus, type ProcessingStatus } from '../constants/clinical';
import type { DocumentIdParams, ListDocumentsQuery } from '../types';

export const processingStatusValues: ProcessingStatus[] = Object.values(processingStatus);

export const processingStatusSchema = Joi.string().valid(...processingStatusValues);

export const documentIdParamsSchema = Joi.object<DocumentIdParams>({
  documentId: Joi.string()
    .guid({ version: ['uuidv4', 'uuidv5', 'uuidv1'] })
    .required()
    .messages({
      'string.guid': 'Document ID must be a valid UUID',
      'any.required': 'Document ID is required',
    }),
});

export const listDocumentsQuerySchema = Joi.object<ListDocumentsQuery>({
  status: Joi.string()
    .valid('ALL', ...processingStatusValues)
    .default('ALL'),
  search: Joi.string().trim().max(200).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
