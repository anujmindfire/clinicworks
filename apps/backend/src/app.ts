import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppDependencies } from '@clinicworks/shared';
import { logger } from '@clinicworks/shared/config';
import { errorHandler, notFoundHandler, requestLogger } from '@clinicworks/shared/middleware';
import { DocumentService } from './services/documentService';
import { DashboardService } from './services/dashboardService';
import { HealthController } from './controllers/healthController';
import { DocumentController } from './controllers/documentController';
import { DashboardController } from './controllers/dashboardController';
import { createApiRouter } from './routes';

const resolveDefaultFrontendDistPath = (): string => {
  const candidates = [
    path.resolve(process.cwd(), 'apps/frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(__dirname, '../../frontend/dist'),
    path.resolve(__dirname, '../../../frontend/dist'),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return candidates[0];
};

export const createApp = (deps: AppDependencies): Express => {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = deps.corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS policy`));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
      credentials: false,
    }),
  );

  app.use(requestLogger);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  const documentService = new DocumentService(deps.repository, deps.storage, deps.processor, {
    workflowDispatcher: deps.workflowDispatcher,
    processingMode: deps.processingMode,
  });
  const dashboardService = new DashboardService(deps.repository, deps.processor);

  const healthController = new HealthController(deps.repository, deps.storage, deps.processor);
  const documentController = new DocumentController(documentService, deps.maxUploadSizeMb);
  const dashboardController = new DashboardController(dashboardService);

  app.use(
    '/api',
    createApiRouter({
      healthController,
      documentController,
      dashboardController,
      maxUploadSizeMb: deps.maxUploadSizeMb,
    }),
  );

  // Return JSON 404 for unknown /api/* routes before SPA fallback
  app.use('/api', notFoundHandler);

  if (deps.serveFrontendStatic) {
    const distPath = deps.frontendDistPath || resolveDefaultFrontendDistPath();
    const indexHtmlPath = path.join(distPath, 'index.html');

    if (fs.existsSync(indexHtmlPath)) {
      app.use(
        express.static(distPath, {
          index: false,
          maxAge: '1h',
        }),
      );

      app.get('*', (_req, res) => {
        res.sendFile(indexHtmlPath);
      });

      logger.info({ distPath }, 'Serving built React frontend static assets from Express');
    } else {
      logger.warn(
        { distPath },
        'SERVE_FRONTEND_STATIC enabled but frontend index.html was not found',
      );
      app.use(notFoundHandler);
    }
  } else {
    app.use(notFoundHandler);
  }

  app.use(errorHandler);

  return app;
};
