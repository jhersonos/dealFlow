import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  APP_BASE_URL: z.string().url(),
  HUBSPOT_CLIENT_ID: z.string().min(1),
  HUBSPOT_CLIENT_SECRET: z.string().min(1),
  HUBSPOT_REDIRECT_URI: z.string().url(),
  HUBSPOT_SCOPES: z.string().min(1),
  AI_PROVIDER: z.enum(['mock', 'openai']).default('mock'),
  AI_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_API_KEY: z.string().optional(),
  AUTO_CREATE_TASK_THRESHOLD: z.coerce.number().int().min(0).max(100).default(90),
  WEBHOOK_COOLDOWN_MINUTES: z.coerce.number().int().positive().default(15),
  MAX_ENGAGEMENTS_PER_ANALYSIS: z.coerce.number().int().positive().default(8)
});

export type AppEnv = z.infer<typeof envSchema> & {
  HUBSPOT_SCOPE_LIST: string[];
};

let cachedEnv: AppEnv | undefined;

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.parse(process.env);

  cachedEnv = {
    ...parsed,
    HUBSPOT_SCOPE_LIST: parsed.HUBSPOT_SCOPES.split(',')
      .map((scope) => scope.trim())
      .filter(Boolean)
  };

  return cachedEnv;
}