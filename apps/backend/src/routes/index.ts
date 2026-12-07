import { Router } from 'express';
import type { HealthController } from '../controllers/healthController';
import type { DocumentController } from '../controllers/documentController';
import type { DashboardController } from '../controllers/dashboardController';
import { createHealthRouter } from './healthRoutes';
import { createDocumentRouter } from './documentRoutes';
import { createDashboardRouter } from './dashboardRoutes';

export interface ApiRouterDeps {
  healthController: HealthController;
  documentController: DocumentController;
  dashboardController: DashboardController;
  maxUploadSizeMb: number;
}

export const createApiRouter = (deps: ApiRouterDeps): Router => {
  const router = Router();

  router.use('/health', createHealthRouter(deps.healthController));
  router.use('/documents', createDocumentRouter(deps.documentController, deps.maxUploadSizeMb));
  router.use('/dashboard-summaries', createDashboardRouter(deps.dashboardController));

  return router;
};
