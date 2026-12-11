import path from 'node:path';
import Joi from 'joi';
import { uploadConstraints } from '../constants/clinical';
import type { UploadedFileLike } from '../types/index';
import { ValidationError } from '../utils/errors';

const createUploadedFileMetadataSchema = (maxBytes: number) =>
  Joi.object({
    originalname: Joi.string()
      .min(1)
      .max(255)
      .custom((value: string, helpers) => {
        const ext = path.extname(value).toLowerCase();
        if (!uploadConstraints.allowedExtensions.includes(ext)) {
          return helpers.error('any.invalid');
        }
        return value;
      })
      .required()
      .messages({
        'any.invalid': 'Only .pdf files are accepted.',
      }),
    mimetype: Joi.string()
      .valid(...uploadConstraints.allowedMimeTypes, 'application/octet-stream', '')
      .allow('')
      .required()
      .messages({
        'any.only': 'Invalid content type. Only application/pdf uploads are accepted.',
      }),
    size: Joi.number()
      .integer()
      .min(1)
      .max(maxBytes)
      .required()
      .messages({
        'number.min': 'Uploaded PDF file cannot be empty.',
        'number.max': `Uploaded file exceeds maximum allowed size of ${Math.round((maxBytes / (1024 * 1024)) * 10) / 10} MB.`,
      }),
  });

export const validateUploadedPdfFile = (
  file: UploadedFileLike | undefined,
  maxBytes: number,
): UploadedFileLike => {
  if (!file) {
    throw new ValidationError('A PDF file is required in the "file" form field.');
  }

  const schema = createUploadedFileMetadataSchema(maxBytes);
  const { error } = schema.validate(
    {
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
    },
    { abortEarly: false },
  );

  if (error) {
    throw new ValidationError(
      error.details[0]?.message ?? 'Invalid uploaded PDF file.',
      error.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
    );
  }

  if (file.buffer.byteLength <= 0) {
    throw new ValidationError('Uploaded PDF file cannot be empty.');
  }

  const header = file.buffer.subarray(0, 5).toString('latin1');
  if (header !== '%PDF-') {
    throw new ValidationError(
      'Uploaded file does not appear to be a valid PDF document (missing %PDF- header).',
    );
  }

  return file;
};
