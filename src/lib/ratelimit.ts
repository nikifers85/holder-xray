// Fixed-window in-memory rate limit per client (enough for one web process).
const hits = new Map<string, { start: number; n: number }>();

export function rateLimit(key: string, limit: number, windowMs = 60_000): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.start >= windowMs) {
    hits.set(key, { start: now, n: 1 });
    if (hits.size > 50_000) for (const [k, v] of hits) if (now - v.start >= windowMs) hits.delete(k);
    return { ok: true, retryAfter: 0 };
  }
  h.n++;
  return h.n <= limit ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: Math.ceil((h.start + windowMs - now) / 1000) };
}
