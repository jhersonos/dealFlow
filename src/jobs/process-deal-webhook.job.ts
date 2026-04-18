import type { Queue } from 'bullmq';
import type { Prisma, PrismaClient } from '@prisma/client';

import type { AppEnv } from '../config/env.js';
import type { DealAnalysisJobData } from '../lib/queue.js';
import type { RedisConnection } from '../lib/redis.js';
import { DealContextService } from '../services/deal-context.service.js';
import { DealAnalysisService } from '../services/deal-analysis.service.js';
import { AutomationService } from '../services/automation.service.js';
import { HubSpotClientService } from '../services/hubspot-client.service.js';
import { WebhookIngestionService } from '../services/webhook-ingestion.service.js';
import { UsageMeteringService } from '../services/usage-metering.service.js';
import { createAiProvider } from '../services/ai/index.js';

export type InstallationWithSettings = Prisma.InstallationGetPayload<{
  include: { portalSettings: true };
}>;

export function createServiceBundle(
  prisma: PrismaClient,
  env: AppEnv,
  queue: Queue<DealAnalysisJobData>,
  redis: RedisConnection
) {
  const hubspotClient = new HubSpotClientService(prisma, env);
  const dealContextService = new DealContextService(hubspotClient);
  const usageMeteringService = new UsageMeteringService(prisma);
  const aiProvider = createAiProvider(env);
  const dealAnalysisService = new DealAnalysisService(
    prisma,
    env,
    dealContextService,
    aiProvider,
    usageMeteringService
  );
  const automationService = new AutomationService(
    prisma,
    hubspotClient,
    usageMeteringService
  );
  const webhookIngestionService = new WebhookIngestionService(
    prisma,
    env,
    queue,
    redis,
    hubspotClient
  );

  return {
    hubspotClient,
    dealContextService,
    dealAnalysisService,
    automationService,
    usageMeteringService,
    webhookIngestionService
  };
}

export async function processDealWebhookJob(
  job: DealAnalysisJobData,
  services: ReturnType<typeof createServiceBundle>,
  prisma: PrismaClient
) {
  const installation = await services.hubspotClient.getInstallationById(job.installationId);

  if (!installation) {
    throw new Error(`Installation not found for job ${job.installationId}`);
  }

  const dealId = await services.dealContextService.resolveDealIdFromEvent(
    installation,
    job.subscriptionType,
    job.objectId
  );

  if (!dealId) {
    if (job.webhookEventId) {
      await prisma.webhookEvent.update({
        where: { id: job.webhookEventId },
        data: {
          status: 'SKIPPED',
          failureReason: 'Unable to resolve deal from event',
          processedAt: new Date()
        }
      });
    }

    return null;
  }

  const analysis = await services.dealAnalysisService.analyzeDeal(installation, dealId);
  await services.automationService.syncAnalysisToHubSpot(installation, analysis);

  const threshold = installation.portalSettings?.autoCreateTaskThreshold ?? 90;
  const allowAutoTask = installation.portalSettings?.allowAutomaticTaskCreation ?? false;

  if (allowAutoTask && analysis.score >= threshold) {
    await services.automationService.createTaskFromAnalysis(installation, analysis);
  }

  if (job.webhookEventId) {
    await prisma.webhookEvent.update({
      where: { id: job.webhookEventId },
      data: {
        status: 'PROCESSED',
        processedAt: new Date()
      }
    });
  }

  return analysis;
}