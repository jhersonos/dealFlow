import type { Installation } from '@prisma/client';

import type { DealContext } from '../types/analysis.js';
import { HubSpotClientService } from './hubspot-client.service.js';

const DEAL_PROPERTIES = [
  'dealname',
  'amount',
  'dealstage',
  'pipeline',
  'closedate',
  'hs_lastmodifieddate',
  'hubspot_owner_id'
];

const CONTACT_PROPERTIES = ['firstname', 'lastname', 'email', 'jobtitle'];
const COMPANY_PROPERTIES = ['name', 'domain', 'industry'];

const ENGAGEMENT_OBJECTS = [
  {
    objectType: 'notes',
    label: 'note' as const,
    properties: ['hs_note_body', 'hs_timestamp', 'hs_createdate'],
    textKeys: ['hs_note_body']
  },
  {
    objectType: 'emails',
    label: 'email' as const,
    properties: ['hs_email_text', 'hs_body_preview', 'hs_timestamp', 'hs_createdate'],
    textKeys: ['hs_email_text', 'hs_body_preview']
  },
  {
    objectType: 'calls',
    label: 'call' as const,
    properties: ['hs_call_body', 'hs_timestamp', 'hs_createdate'],
    textKeys: ['hs_call_body']
  },
  {
    objectType: 'meetings',
    label: 'meeting' as const,
    properties: ['hs_meeting_body', 'hs_timestamp', 'hs_createdate'],
    textKeys: ['hs_meeting_body']
  }
];

export class DealContextService {
  constructor(private readonly hubspotClient: HubSpotClientService) {}

  async resolveDealIdFromEvent(
    installation: Installation,
    subscriptionType: string,
    objectId: string
  ): Promise<string | null> {
    if (subscriptionType.startsWith('deal.')) {
      return objectId;
    }

    const objectType = this.resolveAssociatedObjectType(subscriptionType);

    if (!objectType) {
      return null;
    }

    const dealIds = await this.hubspotClient.getAssociatedObjectIds(
      installation,
      objectType,
      objectId,
      'deals',
      1
    );

    return dealIds[0] ?? null;
  }

  async buildDealContext(
    installation: Installation,
    dealId: string,
    maxEngagements: number
  ): Promise<DealContext> {
    const deal = await this.hubspotClient.getDeal(installation, dealId, DEAL_PROPERTIES);

    const [contactIds, companyIds] = await Promise.all([
      this.hubspotClient.getAssociatedObjectIds(installation, 'deals', dealId, 'contacts', 5),
      this.hubspotClient.getAssociatedObjectIds(installation, 'deals', dealId, 'companies', 5)
    ]);

    const contacts = await Promise.all(
      contactIds.map((contactId: string) =>
        this.hubspotClient.getObject(installation, 'contacts', contactId, CONTACT_PROPERTIES)
      )
    );

    const companies = await Promise.all(
      companyIds.map((companyId: string) =>
        this.hubspotClient.getObject(installation, 'companies', companyId, COMPANY_PROPERTIES)
      )
    );

    const engagements = await Promise.all(
      ENGAGEMENT_OBJECTS.map(async (config) => {
        const ids = await this.hubspotClient.getAssociatedObjectIds(
          installation,
          'deals',
          dealId,
          config.objectType,
          maxEngagements
        );

        const records = await Promise.all(
          ids.map((id: string) =>
            this.hubspotClient.getObject(installation, config.objectType, id, config.properties)
          )
        );

        return records.map((record) => {
          const properties = record.properties as Record<string, string | null | undefined>;
          const text = config.textKeys.map((key) => properties[key]).find(Boolean) ?? '';
          const timestamp = properties.hs_timestamp ?? properties.hs_createdate ?? null;

          return {
            id: String(record.id),
            type: config.label,
            timestamp,
            text
          };
        });
      })
    );

    return {
      dealId: String(deal.id),
      dealProperties: deal.properties as Record<string, string | null | undefined>,
      contacts: contacts.map((contact) => contact.properties as Record<string, string | null | undefined>),
      companies: companies.map((company) => company.properties as Record<string, string | null | undefined>),
      engagements: engagements
        .flat()
        .filter((engagement) => engagement.text.trim().length > 0)
        .sort((left, right) => {
          const leftValue = left.timestamp ? Date.parse(left.timestamp) : 0;
          const rightValue = right.timestamp ? Date.parse(right.timestamp) : 0;

          return rightValue - leftValue;
        })
        .slice(0, maxEngagements)
    };
  }

  private resolveAssociatedObjectType(subscriptionType: string): string | null {
    const normalized = subscriptionType.toLowerCase();

    if (normalized.includes('note')) {
      return 'notes';
    }

    if (normalized.includes('email')) {
      return 'emails';
    }

    if (normalized.includes('call')) {
      return 'calls';
    }

    if (normalized.includes('meeting')) {
      return 'meetings';
    }

    return null;
  }
}