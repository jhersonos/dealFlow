import type { FastifyInstance } from 'fastify';

import type { AppEnv } from '../config/env.js';
import { verifyHubSpotSignature } from '../lib/hubspot-signature.js';
import { WebhookIngestionService } from '../services/webhook-ingestion.service.js';

export async function registerWebhookRoutes(
  app: FastifyInstance,
  env: AppEnv,
  webhookIngestionService: WebhookIngestionService
) {
  app.post('/webhooks/hubspot', async (request, reply) => {
    const rawBody = JSON.stringify(request.body ?? []);
    const signature = request.headers['x-hubspot-signature-v3'];
    const timestamp = request.headers['x-hubspot-request-timestamp'];
    const host = request.headers.host;
    const requestUri = `${env.APP_BASE_URL.replace(/\/$/, '')}${request.url.startsWith('/') ? request.url : `/${request.url}`}`;

    const isValid = verifyHubSpotSignature({
      clientSecret: env.HUBSPOT_CLIENT_SECRET,
      method: request.method,
      requestUri,
      body: rawBody,
      signature: Array.isArray(signature) ? signature[0] : signature,
      timestamp: Array.isArray(timestamp) ? timestamp[0] : timestamp
    });

    if (!isValid && env.NODE_ENV === 'production') {
      return reply.code(401).send({ error: 'Invalid HubSpot signature' });
    }

    const result = await webhookIngestionService.ingest(request.body);

    return reply.code(202).send({
      ...result,
      signatureVerified: isValid,
      host
    });
  });
}