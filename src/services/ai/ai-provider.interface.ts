import type { AiAnalysis, DealContext } from '../../types/analysis.js';

export interface AiProvider {
  analyzeDeal(context: DealContext): Promise<AiAnalysis>;
}