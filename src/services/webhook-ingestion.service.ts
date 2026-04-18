import type { Queue } from 'bullmq';
import type { PrismaClient } from '@prisma/client';

import type { AppEnv } from '../config/env.js';
import type { DealAnalysisJobData } from '../lib/queue.js';
import type { RedisConnection } from '../lib/redis.js';
import { HubSpotClientService } from './hubspot-client.service.js';

type HubSpotWebhookEvent = {
  eventId?: string | number;
  objectId: string | number;
  subscriptionType: string;
  portalId?: string | number;
  appId?: string | number;
};

export class WebhookIngestionService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly env: AppEnv,
    private readonly queue: Queue<DealAnalysisJobData>,
    private readonly redis: RedisConnection,
    private readonly hubspotClient: HubSpotClientService
  ) {}

  async ingest(rawEvents: unknown) {
    const events = Array.isArray(rawEvents) ? (rawEvents as HubSpotWebhookEvent[]) : [];
    const acceptedEventIds: string[] = [];

    for (const event of events) {
      const portalId = event.portalId ? String(event.portalId) : undefined;

      if (!portalId) {
        continue;
      }

      const installation = await this.hubspotClient.getInstallationByPortalId(portalId);

      if (!installation) {
        continue;
      }

      const objectId = String(event.objectId);
      const eventRecord = await this.prisma.webhookEvent.create({
        data: {
          installationId: installation.id,
          eventId: event.eventId ? String(event.eventId) : null,
          subscriptionType: event.subscriptionType,
          objectId,
          payload: event
        }
      });

      if (!this.isRelevantEvent(event.subscriptionType)) {
        await this.prisma.webhookEvent.update({
          where: { id: eventRecord.id },
          data: {
            status: 'SKIPPED',
            failureReason: 'Irrelevant subscription type'
          }
        });
        continue;
      }

      const cooldownKey = `dealflow:cooldown:${portalId}:${event.subscriptionType}:${objectId}`;
      const cooldownApplied = await this.redis.set(
        cooldownKey,
        '1',
        'EX',
        this.env.WEBHOOK_COOLDOWN_MINUTES * 60,
        'NX'
      );

      if (cooldownApplied !== 'OK') {
        await this.prisma.webhookEvent.update({
          where: { id: eventRecord.id },
          data: {
            status: 'SKIPPED',
            failureReason: 'Cooldown active'
          }
        });
        continue;
      }

      await this.queue.add('process-deal-webhook', {
        installationId: installation.id,
        webhookEventId: eventRecord.id,
        objectId,
        subscriptionType: event.subscriptionType
      });

      acceptedEventIds.push(eventRecord.id);
    }

    return {
      accepted: acceptedEventIds.length,
      eventIds: acceptedEventIds
    };
  }

  private isRelevantEvent(subscriptionType: string) {
    const normalized = subscriptionType.toLowerCase();

    return (
      normalized.startsWith('deal.') ||
      normalized.includes('note') ||
      normalized.includes('email') ||
      normalized.includes('call') ||
      normalized.includes('meeting')
    );
  }
}