import type { NextFunction, Request, Response } from 'express';
import type Joi from 'joi';
import { ValidationError } from '../utils/errors';

interface JoiValidationSchemas {
  params?: Joi.ObjectSchema;
  query?: Joi.ObjectSchema;
  body?: Joi.ObjectSchema;
}

const formatJoiDetails = (error: Joi.ValidationError) =>
  error.details.map((detail) => ({
    field: detail.path.join('.'),
    message: detail.message,
  }));

export const validateRequest =
  (schemas: JoiValidationSchemas) =>
    (req: Request, _res: Response, next: NextFunction): void => {
      try {
        if (schemas.params) {
          const { error, value } = schemas.params.validate(req.params, {
            abortEarly: false,
            convert: true,
            stripUnknown: true,
          });
          if (error) {
            throw new ValidationError('Invalid path parameters.', formatJoiDetails(error));
          }
          req.params = value;
        }

        if (schemas.query) {
          const { error, value } = schemas.query.validate(req.query, {
            abortEarly: false,
            convert: true,
            stripUnknown: true,
          });
          if (error) {
            throw new ValidationError('Invalid query parameters.', formatJoiDetails(error));
          }
          req.query = value;
        }

        if (schemas.body) {
          const { error, value } = schemas.body.validate(req.body, {
            abortEarly: false,
            convert: true,
            stripUnknown: true,
          });
          if (error) {
            throw new ValidationError('Invalid request body.', formatJoiDetails(error));
          }
          req.body = value;
        }

        next();
      } catch (err) {
        next(err);
      }
    };
