import type { PrismaClient } from '@prisma/client';

export class UsageMeteringService {
  constructor(private readonly prisma: PrismaClient) {}

  async incrementAnalyses(installationId: string) {
    return this.bumpCounter(installationId, { analysesCount: 1 });
  }

  async incrementDrafts(installationId: string) {
    return this.bumpCounter(installationId, { draftsCount: 1 });
  }

  async incrementTasksCreated(installationId: string) {
    return this.bumpCounter(installationId, { tasksCreatedCount: 1 });
  }

  private async bumpCounter(
    installationId: string,
    increments: Partial<Record<'analysesCount' | 'draftsCount' | 'tasksCreatedCount', number>>
  ) {
    const periodMonth = new Date().toISOString().slice(0, 7);

    return this.prisma.usageCounter.upsert({
      where: {
        installationId_periodMonth: {
          installationId,
          periodMonth
        }
      },
      update: {
        analysesCount: { increment: increments.analysesCount ?? 0 },
        draftsCount: { increment: increments.draftsCount ?? 0 },
        tasksCreatedCount: { increment: increments.tasksCreatedCount ?? 0 }
      },
      create: {
        installationId,
        periodMonth,
        analysesCount: increments.analysesCount ?? 0,
        draftsCount: increments.draftsCount ?? 0,
        tasksCreatedCount: increments.tasksCreatedCount ?? 0
      }
    });
  }
}