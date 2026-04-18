import { Worker } from 'bullmq';
import { PrismaClient } from '@prisma/client';

import { getEnv } from './config/env.js';
import { processDealWebhookJob, createServiceBundle } from './jobs/process-deal-webhook.job.js';
import { DEAL_ANALYSIS_QUEUE, createDealAnalysisQueue } from './lib/queue.js';
import { createRedisConnection } from './lib/redis.js';

const env = getEnv();
const prisma = new PrismaClient();
const redis = createRedisConnection(env.REDIS_URL);
const queue = createDealAnalysisQueue(redis);
const services = createServiceBundle(prisma, env, queue, redis);

const worker = new Worker(
  DEAL_ANALYSIS_QUEUE,
  async (job) => processDealWebhookJob(job.data, services, prisma),
  {
    connection: redis,
    concurrency: 5
  }
);

worker.on('completed', (job) => {
  console.log(`Processed job ${job.id}`);
});

worker.on('failed', (job, error) => {
  console.error(`Failed job ${job?.id}:`, error);
});

async function shutdown() {
  await worker.close();
  await queue.close();
  await redis.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);