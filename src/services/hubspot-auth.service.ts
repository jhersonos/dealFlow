import type { PrismaClient } from '@prisma/client';

import type { AppEnv } from '../config/env.js';

type OAuthTokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  hub_id: number;
  hub_domain?: string;
  hub_name?: string;
  token_type: string;
  scope?: string;
  user?: string;
};

export class HubSpotAuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly env: AppEnv
  ) {}

  getInstallUrl(state?: string): string {
    const url = new URL('https://app.hubspot.com/oauth/authorize');
    url.searchParams.set('client_id', this.env.HUBSPOT_CLIENT_ID);
    url.searchParams.set('redirect_uri', this.env.HUBSPOT_REDIRECT_URI);
    url.searchParams.set('scope', this.env.HUBSPOT_SCOPE_LIST.join(' '));

    if (state) {
      url.searchParams.set('state', state);
    }

    return url.toString();
  }

  async exchangeCode(code: string) {
    const response = await fetch('https://api.hubapi.com/oauth/v1/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8'
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: this.env.HUBSPOT_CLIENT_ID,
        client_secret: this.env.HUBSPOT_CLIENT_SECRET,
        redirect_uri: this.env.HUBSPOT_REDIRECT_URI,
        code
      })
    });

    if (!response.ok) {
      throw new Error(`HubSpot OAuth exchange failed: ${response.status} ${response.statusText}`);
    }

    const payload = (await response.json()) as OAuthTokenResponse;

    return this.persistInstallation(payload);
  }

  async refreshAccessToken(refreshToken: string) {
    const response = await fetch('https://api.hubapi.com/oauth/v1/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8'
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: this.env.HUBSPOT_CLIENT_ID,
        client_secret: this.env.HUBSPOT_CLIENT_SECRET,
        redirect_uri: this.env.HUBSPOT_REDIRECT_URI,
        refresh_token: refreshToken
      })
    });

    if (!response.ok) {
      throw new Error(`HubSpot token refresh failed: ${response.status} ${response.statusText}`);
    }

    const payload = (await response.json()) as OAuthTokenResponse;

    return this.persistInstallation(payload);
  }

  private async persistInstallation(payload: OAuthTokenResponse) {
    const tokenExpiresAt = new Date(Date.now() + payload.expires_in * 1000);
    const scopes = payload.scope?.split(' ').filter(Boolean) ?? this.env.HUBSPOT_SCOPE_LIST;

    const installation = await this.prisma.installation.upsert({
      where: { hubspotPortalId: String(payload.hub_id) },
      update: {
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token,
        tokenExpiresAt,
        scopes,
        hubDomain: payload.hub_domain,
        hubspotUserId: payload.user
      },
      create: {
        hubspotPortalId: String(payload.hub_id),
        hubspotUserId: payload.user,
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token,
        tokenExpiresAt,
        scopes,
        hubDomain: payload.hub_domain
      }
    });

    await this.prisma.portalSettings.upsert({
      where: { installationId: installation.id },
      update: {},
      create: {
        installationId: installation.id,
        aiProvider: this.env.AI_PROVIDER,
        aiModel: this.env.AI_MODEL,
        autoCreateTaskThreshold: this.env.AUTO_CREATE_TASK_THRESHOLD,
        cooldownMinutes: this.env.WEBHOOK_COOLDOWN_MINUTES,
        maxEngagementsPerAnalysis: this.env.MAX_ENGAGEMENTS_PER_ANALYSIS
      }
    });

    return installation;
  }
}