import { buildApp } from './app.js';
import { getEnv } from './config/env.js';

const env = getEnv();
const app = await buildApp(env);

try {
  await app.listen({ port: env.PORT, host: env.HOST });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}