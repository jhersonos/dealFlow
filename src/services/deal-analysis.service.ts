import {
  DealTemperature,
  type DealAnalysis,
  type PrismaClient
} from '@prisma/client';

import type { AppEnv } from '../config/env.js';
import type { InstallationWithSettings } from '../jobs/process-deal-webhook.job.js';
import type { AiAnalysis } from '../types/analysis.js';
import { DealContextService } from './deal-context.service.js';
import type { AiProvider } from './ai/ai-provider.interface.js';
import { UsageMeteringService } from './usage-metering.service.js';

function mapTemperature(temperature: AiAnalysis['temperature']): DealTemperature {
  switch (temperature) {
    case 'Frio':
      return DealTemperature.FRIO;
    case 'Tibio':
      return DealTemperature.TIBIO;
    case 'Caliente':
      return DealTemperature.CALIENTE;
    case 'Cierre Inminente':
      return DealTemperature.CIERRE_INMINENTE;
  }
}

export class DealAnalysisService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly env: AppEnv,
    private readonly dealContextService: DealContextService,
    private readonly aiProvider: AiProvider,
    private readonly usageMeteringService: UsageMeteringService
  ) {}

  async analyzeDeal(
    installation: InstallationWithSettings,
    dealId: string
  ): Promise<DealAnalysis> {
    const maxEngagements = installation.portalSettings?.maxEngagementsPerAnalysis ?? this.env.MAX_ENGAGEMENTS_PER_ANALYSIS;
    const context = await this.dealContextService.buildDealContext(
      installation,
      dealId,
      maxEngagements
    );

    const analysis = await this.aiProvider.analyzeDeal(context);

    const record = await this.prisma.dealAnalysis.create({
      data: {
        installationId: installation.id,
        hubspotDealId: dealId,
        score: analysis.score,
        confidence: analysis.confidence,
        temperature: mapTemperature(analysis.temperature),
        reason: analysis.reason,
        recommendedAction: analysis.recommendedAction,
        draftEmail: analysis.draftEmail ?? null,
        rawLlmJson: analysis,
        dealSnapshot: context.dealProperties,
        engagementSnapshot: context.engagements
      }
    });

    await this.usageMeteringService.incrementAnalyses(installation.id);

    return record;
  }

  async getLatestAnalysis(installationId: string, dealId: string) {
    return this.prisma.dealAnalysis.findFirst({
      where: {
        installationId,
        hubspotDealId: dealId
      },
      orderBy: {
        createdAt: 'desc'
      }
    });
  }
}