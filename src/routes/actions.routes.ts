import type { FastifyInstance } from 'fastify';

import type { DealAnalysis } from '@prisma/client';

import { DealAnalysisService } from '../services/deal-analysis.service.js';
import { AutomationService } from '../services/automation.service.js';
import { HubSpotClientService } from '../services/hubspot-client.service.js';

async function resolveInstallation(
  hubspotClient: HubSpotClientService,
  portalHeader: string | string[] | undefined
) {
  const portalId = Array.isArray(portalHeader) ? portalHeader[0] : portalHeader;

  if (!portalId) {
    return null;
  }

  return hubspotClient.getInstallationByPortalId(String(portalId));
}

async function resolveAnalysis(
  dealAnalysisService: DealAnalysisService,
  installationId: string,
  dealId: string
): Promise<DealAnalysis | null> {
  return dealAnalysisService.getLatestAnalysis(installationId, dealId);
}

export async function registerActionRoutes(
  app: FastifyInstance,
  hubspotClient: HubSpotClientService,
  dealAnalysisService: DealAnalysisService,
  automationService: AutomationService
) {
  app.post('/actions/deals/:dealId/reanalyze', async (request, reply) => {
    const installation = await resolveInstallation(
      hubspotClient,
      request.headers['x-hubspot-portal-id']
    );

    if (!installation) {
      return reply.code(404).send({ error: 'Installation not found' });
    }

    const params = request.params as { dealId: string };
    const analysis = await dealAnalysisService.analyzeDeal(installation, params.dealId);
    await automationService.syncAnalysisToHubSpot(installation, analysis);

    return reply.send({
      success: true,
      analysisId: analysis.id
    });
  });

  app.post('/actions/deals/:dealId/create-task', async (request, reply) => {
    const installation = await resolveInstallation(
      hubspotClient,
      request.headers['x-hubspot-portal-id']
    );

    if (!installation) {
      return reply.code(404).send({ error: 'Installation not found' });
    }

    const params = request.params as { dealId: string };
    const latest = await resolveAnalysis(dealAnalysisService, installation.id, params.dealId);

    if (!latest) {
      return reply.code(404).send({ error: 'Analysis not found' });
    }

    const task = await automationService.createTaskFromAnalysis(installation, latest);

    return reply.send({ success: true, taskId: task.id });
  });

  app.post('/actions/deals/:dealId/generate-draft', async (request, reply) => {
    const installation = await resolveInstallation(
      hubspotClient,
      request.headers['x-hubspot-portal-id']
    );

    if (!installation) {
      return reply.code(404).send({ error: 'Installation not found' });
    }

    const params = request.params as { dealId: string };
    let latest = await resolveAnalysis(dealAnalysisService, installation.id, params.dealId);

    if (!latest || !latest.draftEmail) {
      latest = await dealAnalysisService.analyzeDeal(installation, params.dealId);
      await automationService.syncAnalysisToHubSpot(installation, latest);
    }

    return reply.send({
      success: true,
      draftEmail: latest.draftEmail
    });
  });

  app.post('/actions/deals/:dealId/publish-note', async (request, reply) => {
    const installation = await resolveInstallation(
      hubspotClient,
      request.headers['x-hubspot-portal-id']
    );

    if (!installation) {
      return reply.code(404).send({ error: 'Installation not found' });
    }

    const params = request.params as { dealId: string };
    const latest = await resolveAnalysis(dealAnalysisService, installation.id, params.dealId);

    if (!latest) {
      return reply.code(404).send({ error: 'Analysis not found' });
    }

    const note = await automationService.publishDraftAsNote(installation, latest);

    return reply.send({ success: true, noteId: note.id });
  });
}