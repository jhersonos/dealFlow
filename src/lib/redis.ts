import { Redis } from 'ioredis';

export type RedisConnection = Redis;

export function createRedisConnection(redisUrl: string): RedisConnection {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false
  });
}