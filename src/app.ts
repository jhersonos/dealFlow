import Fastify from 'fastify';
import { PrismaClient } from '@prisma/client';

import { getEnv, type AppEnv } from './config/env.js';
import { createDealAnalysisQueue } from './lib/queue.js';
import { createRedisConnection } from './lib/redis.js';
import { createServiceBundle } from './jobs/process-deal-webhook.job.js';
import { registerActionRoutes } from './routes/actions.routes.js';
import { registerCrmCardRoutes } from './routes/crm-card.routes.js';
import { registerHealthRoutes } from './routes/health.routes.js';
import { registerOAuthRoutes } from './routes/oauth.routes.js';
import { registerWebhookRoutes } from './routes/webhooks.routes.js';
import { HubSpotAuthService } from './services/hubspot-auth.service.js';

export async function buildApp(env: AppEnv = getEnv()) {
  const app = Fastify({ logger: true });
  const prisma = new PrismaClient();
  const redis = createRedisConnection(env.REDIS_URL);
  const queue = createDealAnalysisQueue(redis);
  const services = createServiceBundle(prisma, env, queue, redis);
  const hubspotAuthService = new HubSpotAuthService(prisma, env);

  app.addHook('onClose', async () => {
    await queue.close();
    await redis.quit();
    await prisma.$disconnect();
  });

  await registerHealthRoutes(app);
  await registerOAuthRoutes(app, hubspotAuthService);
  await registerWebhookRoutes(app, env, services.webhookIngestionService);
  await registerCrmCardRoutes(app, services.hubspotClient, services.dealAnalysisService);
  await registerActionRoutes(
    app,
    services.hubspotClient,
    services.dealAnalysisService,
    services.automationService
  );

  return app;
}