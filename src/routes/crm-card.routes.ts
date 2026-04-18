import type { FastifyInstance } from 'fastify';

import { DealAnalysisService } from '../services/deal-analysis.service.js';
import { HubSpotClientService } from '../services/hubspot-client.service.js';

function serializeTemperature(temperature: 'FRIO' | 'TIBIO' | 'CALIENTE' | 'CIERRE_INMINENTE') {
  switch (temperature) {
    case 'FRIO':
      return 'Frio';
    case 'TIBIO':
      return 'Tibio';
    case 'CALIENTE':
      return 'Caliente';
    case 'CIERRE_INMINENTE':
      return 'Cierre Inminente';
  }
}

export async function registerCrmCardRoutes(
  app: FastifyInstance,
  hubspotClient: HubSpotClientService,
  dealAnalysisService: DealAnalysisService
) {
  app.get('/crm-card/deals/:dealId', async (request, reply) => {
    const params = request.params as { dealId: string };
    const portalId = request.headers['x-hubspot-portal-id'];
    const installation = await hubspotClient.getInstallationByPortalId(
      Array.isArray(portalId) ? portalId[0] : String(portalId)
    );

    if (!installation) {
      return reply.code(404).send({ error: 'Installation not found' });
    }

    const latest = await dealAnalysisService.getLatestAnalysis(installation.id, params.dealId);

    if (!latest) {
      return reply.send({
        dealId: params.dealId,
        status: 'pending',
        analysis: null,
        meta: {
          lastAnalyzedAt: null,
          cooldownActive: false
        },
        actions: {
          canCreateTask: false,
          canGenerateDraft: false,
          canReanalyze: true
        }
      });
    }

    return reply.send({
      dealId: params.dealId,
      status: 'ready',
      analysis: {
        temperature: serializeTemperature(latest.temperature),
        score: latest.score,
        confidence: latest.confidence,
        reason: latest.reason,
        recommendedAction: latest.recommendedAction,
        draftEmail: latest.draftEmail
      },
      meta: {
        lastAnalyzedAt: latest.createdAt.toISOString(),
        cooldownActive: false
      },
      actions: {
        canCreateTask: true,
        canGenerateDraft: true,
        canReanalyze: true
      }
    });
  });
}