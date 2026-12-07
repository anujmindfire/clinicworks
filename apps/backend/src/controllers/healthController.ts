import type { NextFunction, Request, Response } from 'express';
import type {
  HealthCheckData,
  IDocumentProcessor,
  IDocumentRepository,
  IStorageService,
} from '@clinicworks/shared';
import { sendSuccess } from '@clinicworks/shared/utils';

export class HealthController {
  private readonly repository: IDocumentRepository;
  private readonly storage: IStorageService;
  private readonly processor: IDocumentProcessor;

  constructor(
    repository: IDocumentRepository,
    storage: IStorageService,
    processor: IDocumentProcessor,
  ) {
    this.repository = repository;
    this.storage = storage;
    this.processor = processor;
  }

  public getHealth = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dbHealth = await this.repository.checkHealth();
      const isDegraded = dbHealth.status === 'disconnected';

      const payload: HealthCheckData = {
        status: isDegraded ? 'degraded' : 'ok',
        service: 'clinicworks-backend',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        database: dbHealth,
        storage: {
          provider: this.storage.getProviderName(),
        },
        processor: {
          provider: this.processor.getProviderName(),
          isMock: this.processor.isMock(),
        },
      };

      sendSuccess(res, payload, isDegraded ? 503 : 200);
    } catch (err) {
      next(err);
    }
  };
}
