import { Queue } from 'bullmq';

import type { RedisConnection } from './redis.js';

export const DEAL_ANALYSIS_QUEUE = 'deal-analysis';

export type DealAnalysisJobData = {
  installationId: string;
  webhookEventId?: string;
  objectId: string;
  subscriptionType: string;
  forceReanalyze?: boolean;
};

export function createDealAnalysisQueue(connection: RedisConnection): Queue<DealAnalysisJobData> {
  return new Queue<DealAnalysisJobData>(DEAL_ANALYSIS_QUEUE, {
    connection,
    defaultJobOptions: {
      removeOnComplete: 100,
      removeOnFail: 500,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1_000
      }
    }
  });
}