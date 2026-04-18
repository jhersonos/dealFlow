import { z } from 'zod';

export const dealTemperatureSchema = z.enum([
  'Frio',
  'Tibio',
  'Caliente',
  'Cierre Inminente'
]);

export const aiAnalysisSchema = z.object({
  temperature: dealTemperatureSchema,
  score: z.number().int().min(0).max(100),
  confidence: z.number().int().min(0).max(100).optional(),
  reason: z.string().min(1).max(500),
  recommendedAction: z.string().min(1).max(500),
  draftEmail: z.string().max(4000).optional().nullable()
});

export type DealTemperatureLabel = z.infer<typeof dealTemperatureSchema>;
export type AiAnalysis = z.infer<typeof aiAnalysisSchema>;

export type DealContext = {
  dealId: string;
  dealProperties: Record<string, string | null | undefined>;
  contacts: Array<Record<string, string | null | undefined>>;
  companies: Array<Record<string, string | null | undefined>>;
  engagements: Array<{
    id: string;
    type: 'note' | 'email' | 'call' | 'meeting';
    timestamp: string | null;
    text: string;
  }>;
};

export function serializeDealContext(context: DealContext): string {
  return JSON.stringify(context, null, 2);
}