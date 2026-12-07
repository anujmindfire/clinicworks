import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '@clinicworks/shared/utils';
import type { DashboardService } from '../services/dashboardService';

export class DashboardController {
  private readonly dashboardService: DashboardService;

  constructor(dashboardService: DashboardService) {
    this.dashboardService = dashboardService;
  }

  public getSummary = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const summary = await this.dashboardService.getSummary();
      sendSuccess(res, summary, 200);
    } catch (err) {
      next(err);
    }
  };
}
