import {
  AutomationActionType,
  AutomationStatus,
  type DealAnalysis,
  type Installation,
  type PrismaClient
} from '@prisma/client';

import { UsageMeteringService } from './usage-metering.service.js';
import { HubSpotClientService } from './hubspot-client.service.js';

function temperatureLabel(value: DealAnalysis['temperature']) {
  switch (value) {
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

export class AutomationService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly hubspotClient: HubSpotClientService,
    private readonly usageMeteringService: UsageMeteringService
  ) {}

  async syncAnalysisToHubSpot(installation: Installation, analysis: DealAnalysis) {
    const run = await this.prisma.automationRun.create({
      data: {
        dealAnalysisId: analysis.id,
        actionType: AutomationActionType.UPDATE_DEAL_PROPERTIES
      }
    });

    try {
      const response = await this.hubspotClient.updateDealProperties(
        installation,
        analysis.hubspotDealId,
        {
          dealflow_ai_score: analysis.score,
          dealflow_ai_temperature: temperatureLabel(analysis.temperature),
          dealflow_ai_reason: analysis.reason,
          dealflow_ai_recommended_action: analysis.recommendedAction,
          dealflow_ai_last_analyzed_at: analysis.createdAt.toISOString()
        }
      );

      await this.prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: AutomationStatus.SUCCESS,
          responsePayload: response
        }
      });
    } catch (error) {
      await this.prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: AutomationStatus.FAILED,
          failureReason: error instanceof Error ? error.message : 'Unknown error'
        }
      });

      throw error;
    }
  }

  async createTaskFromAnalysis(installation: Installation, analysis: DealAnalysis) {
    const run = await this.prisma.automationRun.create({
      data: {
        dealAnalysisId: analysis.id,
        actionType: AutomationActionType.CREATE_TASK
      }
    });

    try {
      const task = await this.hubspotClient.createTaskForDeal(
        installation,
        analysis.hubspotDealId,
        `DealFlow AI: ${temperatureLabel(analysis.temperature)}`,
        `${analysis.recommendedAction}\n\nMotivo: ${analysis.reason}`
      );

      await this.prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: AutomationStatus.SUCCESS,
          hubspotObjectId: String(task.id),
          responsePayload: task
        }
      });

      await this.usageMeteringService.incrementTasksCreated(installation.id);

      return task;
    } catch (error) {
      await this.prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: AutomationStatus.FAILED,
          failureReason: error instanceof Error ? error.message : 'Unknown error'
        }
      });

      throw error;
    }
  }

  async publishDraftAsNote(installation: Installation, analysis: DealAnalysis) {
    const run = await this.prisma.automationRun.create({
      data: {
        dealAnalysisId: analysis.id,
        actionType: AutomationActionType.PUBLISH_NOTE
      }
    });

    try {
      const note = await this.hubspotClient.createNoteForDeal(
        installation,
        analysis.hubspotDealId,
        analysis.draftEmail || 'No hay borrador disponible para este deal.'
      );

      await this.prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: AutomationStatus.SUCCESS,
          hubspotObjectId: String(note.id),
          responsePayload: note
        }
      });

      return note;
    } catch (error) {
      await this.prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: AutomationStatus.FAILED,
          failureReason: error instanceof Error ? error.message : 'Unknown error'
        }
      });

      throw error;
    }
  }
}