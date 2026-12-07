import { Router } from 'express';
import type { DashboardController } from '../controllers/dashboardController';

export const createDashboardRouter = (controller: DashboardController): Router => {
  const router = Router();
  router.get('/', controller.getSummary);
  return router;
};
