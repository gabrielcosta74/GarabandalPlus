type RateLimitOptions = {
  windowMs: number;
  max: number;
  keyPrefix: string;
};

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

function cleanup(now: number) {
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

/**
 * Cloudflare sets `cf-connecting-ip` and refuses requests that bring their own.
 * `x-forwarded-for` starts with whatever the visitor wrote, so it only counts
 * where there is no Cloudflare, such as on a developer's machine.
 */
export function getRequestIp(request: Request): string {
  return request.headers.get('cf-connecting-ip')?.trim()
    || request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || 'unknown';
}

export function checkRateLimit(request: Request, options: RateLimitOptions) {
  const now = Date.now();
  cleanup(now);

  const ip = getRequestIp(request);
  const key = `${options.keyPrefix}:${ip}`;
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, {
      count: 1,
      resetAt: now + options.windowMs
    });
    return { allowed: true, remaining: options.max - 1, retryAfterSeconds: 0 };
  }

  if (current.count >= options.max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  current.count += 1;
  buckets.set(key, current);
  return { allowed: true, remaining: Math.max(0, options.max - current.count), retryAfterSeconds: 0 };
}
