import type { AppEnv } from '../../config/env.js';
import type { AiProvider } from './ai-provider.interface.js';
import { MockAiProvider } from './mock-ai.provider.js';
import { OpenAiProvider } from './openai.provider.js';

export function createAiProvider(env: AppEnv): AiProvider {
  if (env.AI_PROVIDER === 'openai') {
    return new OpenAiProvider(env);
  }

  return new MockAiProvider();
}