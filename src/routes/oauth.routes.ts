import type { FastifyInstance } from 'fastify';

import { HubSpotAuthService } from '../services/hubspot-auth.service.js';

export async function registerOAuthRoutes(
  app: FastifyInstance,
  hubspotAuthService: HubSpotAuthService
) {
  app.get('/oauth/install', async (request, reply) => {
    const state = typeof request.query === 'object' && request.query !== null && 'state' in request.query
      ? String((request.query as Record<string, unknown>).state)
      : undefined;

    return reply.redirect(hubspotAuthService.getInstallUrl(state));
  });

  app.get('/oauth/callback', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const code = typeof query.code === 'string' ? query.code : undefined;

    if (!code) {
      return reply.code(400).send({ error: 'Missing OAuth code' });
    }

    const installation = await hubspotAuthService.exchangeCode(code);

    return reply.send({
      success: true,
      portalId: installation.hubspotPortalId,
      installationId: installation.id
    });
  });
}