import type { AiAnalysis, DealContext } from '../../types/analysis.js';
import { aiAnalysisSchema } from '../../types/analysis.js';
import type { AiProvider } from './ai-provider.interface.js';

const HOT_PATTERNS = ['pricing', 'proposal', 'quote', 'contract', 'close', 'approved'];
const WARM_PATTERNS = ['follow up', 'demo', 'meeting', 'call next week', 'review'];

export class MockAiProvider implements AiProvider {
  async analyzeDeal(context: DealContext): Promise<AiAnalysis> {
    const combinedText = context.engagements
      .map((engagement) => engagement.text.toLowerCase())
      .join(' ');

    let score = 35;
    let temperature: AiAnalysis['temperature'] = 'Frio';

    if (HOT_PATTERNS.some((pattern) => combinedText.includes(pattern))) {
      score = 92;
      temperature = 'Caliente';
    } else if (WARM_PATTERNS.some((pattern) => combinedText.includes(pattern))) {
      score = 72;
      temperature = 'Tibio';
    }

    if (context.dealProperties.dealstage?.toLowerCase().includes('closedwon')) {
      score = 98;
      temperature = 'Cierre Inminente';
    }

    return aiAnalysisSchema.parse({
      temperature,
      score,
      confidence: 80,
      reason:
        context.engagements[0]?.text.slice(0, 180) ||
        'No hay suficiente contexto reciente; se asigna una prioridad conservadora.',
      recommendedAction:
        score >= 90
          ? 'Crear una tarea de seguimiento hoy y preparar propuesta final.'
          : score >= 70
            ? 'Programar seguimiento y confirmar siguiente paso comercial.'
            : 'Mantener seguimiento ligero y buscar nueva senal de interes.',
      draftEmail:
        score >= 70
          ? 'Hola, retomo nuestra conversacion para avanzar con el siguiente paso y resolver cualquier duda pendiente.'
          : null
    });
  }
}