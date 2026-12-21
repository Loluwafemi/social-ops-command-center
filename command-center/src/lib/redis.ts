import Redis from "ioredis";

export const REVOCATION_EPOCH_KEY = "ops:security:sessions_revoked_at";
const OAUTH_STATE_PREFIX = "ops:oauth:state:";

const globalForRedis = globalThis as unknown as {
  opsRedisClient?: Redis;
};

export function getRedisClient(): Redis {
  if (!globalForRedis.opsRedisClient) {
    const redisUrl = process.env.REDIS_URL || "redis://redis:6379";
    const client = new Redis(redisUrl, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    client.on("error", (err) => {
      console.error("[redis] connection error:", err.message);
    });
    globalForRedis.opsRedisClient = client;
  }
  return globalForRedis.opsRedisClient;
}

export async function getSessionRevokedAtMs(): Promise<number> {
  try {
    const redis = getRedisClient();
    const raw = await redis.get(REVOCATION_EPOCH_KEY);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export async function bumpSessionRevokedAtMs(
  timestampMs: number = Date.now()
): Promise<number> {
  const redis = getRedisClient();
  await redis.set(REVOCATION_EPOCH_KEY, String(timestampMs));
  return timestampMs;
}

export interface OAuthStatePayload {
  provider: string;
  codeVerifier?: string;
  userEmail: string;
  createdAt: number;
}

export async function setOAuthState(
  state: string,
  payload: OAuthStatePayload,
  ttlSeconds = 600
): Promise<void> {
  const redis = getRedisClient();
  await redis.set(
    `${OAUTH_STATE_PREFIX}${state}`,
    JSON.stringify(payload),
    "EX",
    ttlSeconds
  );
}

export async function consumeOAuthState(
  state: string
): Promise<OAuthStatePayload | null> {
  const redis = getRedisClient();
  const key = `${OAUTH_STATE_PREFIX}${state}`;
  const raw = await redis.get(key);
  if (!raw) return null;
  await redis.del(key);
  try {
    return JSON.parse(raw) as OAuthStatePayload;
  } catch {
    return null;
  }
}
