import type { Installation, PrismaClient } from '@prisma/client';

import type { AppEnv } from '../config/env.js';
import { HubSpotAuthService } from './hubspot-auth.service.js';

type RequestInitWithJson = RequestInit & {
  json?: unknown;
};

const HUBSPOT_API_BASE = 'https://api.hubapi.com';

export class HubSpotClientService {
  private readonly authService: HubSpotAuthService;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly env: AppEnv
  ) {
    this.authService = new HubSpotAuthService(prisma, env);
  }

  async getInstallationByPortalId(portalId: string) {
    return this.prisma.installation.findUnique({
      where: { hubspotPortalId: portalId },
      include: { portalSettings: true }
    });
  }

  async getInstallationById(installationId: string) {
    return this.prisma.installation.findUnique({
      where: { id: installationId },
      include: { portalSettings: true }
    });
  }

  async getDeal(installation: Installation, dealId: string, properties: string[]) {
    const query = new URLSearchParams({
      properties: properties.join(',')
    });

    return this.requestJson(
      installation,
      `/crm/v3/objects/deals/${dealId}?${query.toString()}`
    );
  }

  async getAssociatedObjectIds(
    installation: Installation,
    objectType: string,
    objectId: string,
    toObjectType: string,
    limit = 10
  ) {
    const payload = await this.requestJson(
      installation,
      `/crm/v4/objects/${objectType}/${objectId}/associations/${toObjectType}?limit=${limit}`
    );

    return Array.isArray(payload.results)
      ? payload.results.map((item: { toObjectId: number | string }) => String(item.toObjectId))
      : [];
  }

  async getObject(
    installation: Installation,
    objectType: string,
    objectId: string,
    properties: string[]
  ) {
    const query = new URLSearchParams({
      properties: properties.join(',')
    });

    return this.requestJson(
      installation,
      `/crm/v3/objects/${objectType}/${objectId}?${query.toString()}`
    );
  }

  async updateDealProperties(
    installation: Installation,
    dealId: string,
    properties: Record<string, string | number>
  ) {
    return this.requestJson(installation, `/crm/v3/objects/deals/${dealId}`, {
      method: 'PATCH',
      json: { properties }
    });
  }

  async createTaskForDeal(
    installation: Installation,
    dealId: string,
    title: string,
    body: string
  ) {
    const task = await this.requestJson(installation, '/crm/v3/objects/tasks', {
      method: 'POST',
      json: {
        properties: {
          hs_task_subject: title,
          hs_task_body: body,
          hs_timestamp: new Date().toISOString(),
          hs_task_status: 'NOT_STARTED'
        }
      }
    });

    await this.requestJson(
      installation,
      `/crm/v4/objects/tasks/${task.id}/associations/default/deals/${dealId}`,
      {
        method: 'PUT'
      }
    );

    return task;
  }

  async createNoteForDeal(installation: Installation, dealId: string, noteBody: string) {
    const note = await this.requestJson(installation, '/crm/v3/objects/notes', {
      method: 'POST',
      json: {
        properties: {
          hs_note_body: noteBody,
          hs_timestamp: new Date().toISOString()
        }
      }
    });

    await this.requestJson(
      installation,
      `/crm/v4/objects/notes/${note.id}/associations/default/deals/${dealId}`,
      {
        method: 'PUT'
      }
    );

    return note;
  }

  private async requestJson(
    installation: Installation,
    path: string,
    init?: RequestInitWithJson,
    retry = true
  ): Promise<any> {
    const activeInstallation = await this.ensureValidInstallation(installation);
    const response = await fetch(`${HUBSPOT_API_BASE}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${activeInstallation.accessToken}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {})
      },
      body: init?.json ? JSON.stringify(init.json) : init?.body
    });

    if (response.status === 401 && retry) {
      const refreshed = await this.authService.refreshAccessToken(activeInstallation.refreshToken);
      return this.requestJson(refreshed, path, init, false);
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HubSpot API error ${response.status}: ${errorText}`);
    }

    if (response.status === 204) {
      return {};
    }

    return response.json();
  }

  private async ensureValidInstallation(installation: Installation) {
    if (installation.tokenExpiresAt.getTime() > Date.now() + 30_000) {
      return installation;
    }

    return this.authService.refreshAccessToken(installation.refreshToken);
  }
}