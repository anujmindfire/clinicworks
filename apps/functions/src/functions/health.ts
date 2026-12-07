import { app, type HttpRequest, type HttpResponseInit } from '@azure/functions';
import { getFunctionRuntime } from '../runtime';

const healthHandler = async (_request: HttpRequest): Promise<HttpResponseInit> => {
  const runtime = getFunctionRuntime();
  const database = await runtime.repository.checkHealth();
  const healthy = database.status === 'connected';

  return {
    status: healthy ? 200 : 503,
    jsonBody: {
      success: healthy,
      data: {
        status: healthy ? 'ok' : 'degraded',
        service: 'clinicworks-functions',
        timestamp: new Date().toISOString(),
        database,
        storage: {
          provider: runtime.storage.getProviderName(),
        },
        processor: {
          provider: runtime.processor.getProviderName(),
          isMock: runtime.processor.isMock(),
        },
      },
    },
  };
};

app.http('health', {
  methods: ['GET'],
  route: 'health',
  authLevel: 'function',
  handler: healthHandler,
});
