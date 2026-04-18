import OpenAI from 'openai';

import type { AppEnv } from '../../config/env.js';
import { aiAnalysisSchema, serializeDealContext, type AiAnalysis, type DealContext } from '../../types/analysis.js';
import type { AiProvider } from './ai-provider.interface.js';

const SYSTEM_PROMPT = `Eres un analista comercial especializado en priorizacion de deals B2B.

Analiza las propiedades del deal y la actividad reciente.
Clasifica el deal en una de estas categorias exactas: Frio, Tibio, Caliente, Cierre Inminente.

Devuelve exclusivamente JSON valido con la forma:
{
  "temperature": "Frio|Tibio|Caliente|Cierre Inminente",
  "score": 0,
  "confidence": 0,
  "reason": "explicacion breve y concreta",
  "recommendedAction": "siguiente accion recomendada",
  "draftEmail": "opcional"
}

No inventes datos. Si falta evidencia, dilo en la razon. Mantente breve y accionable.`;

export class OpenAiProvider implements AiProvider {
  private readonly client: OpenAI;

  constructor(private readonly env: AppEnv) {
    if (!env.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY is required when AI_PROVIDER=openai');
    }

    this.client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  }

  async analyzeDeal(context: DealContext): Promise<AiAnalysis> {
    const completion = await this.client.chat.completions.create({
      model: this.env.AI_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Analiza este deal y devuelve solo JSON:\n${serializeDealContext(context)}`
        }
      ],
      temperature: 0.2
    });

    const content = completion.choices[0]?.message?.content;

    if (!content) {
      throw new Error('OpenAI returned an empty response');
    }

    return aiAnalysisSchema.parse(JSON.parse(content));
  }
}