// Fixed-window rate limiter backed by the database (tools_take_rate_limit), so the
// limit holds across every server instance and survives cold starts.
// Fails closed: if the limiter cannot be reached, the request is refused.

import { sharedRateLimit, trustedSource } from './tools/limits'

export function clientKey(req: Request) {
  return trustedSource(req)
}

export async function rateLimit(key: string, limit: number, windowMs: number) {
  try {
    const result = await sharedRateLimit(key, limit, Math.max(1, Math.ceil(windowMs / 1000)))
    return { ok: result.allowed, retryAfter: result.allowed ? 0 : Math.max(1, result.retry_after) }
  } catch {
    return { ok: false, retryAfter: 60 }
  }
}
