import multer from 'multer';
import { uploadConstraints } from '../constants/clinical';
import { ValidationError } from '../utils/errors';

export const createPdfUploadMiddleware = (maxUploadSizeMb: number) => {
  const maxBytes = maxUploadSizeMb * 1024 * 1024;

  return multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      if (!uploadConstraints.allowedMimeTypes.includes(file.mimetype)) {
        cb(new ValidationError('Invalid file MIME type. Only application/pdf is allowed.'));
        return;
      }
      if (!file.originalname.toLowerCase().endsWith('.pdf')) {
        cb(new ValidationError('Invalid file extension. Only .pdf files are allowed.'));
        return;
      }
      cb(null, true);
    },
  }).single('file');
};
