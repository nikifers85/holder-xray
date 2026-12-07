import { isSolanaAddress } from "./base58";

export function clientId(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return (fwd.split(",")[0] || req.headers.get("x-real-ip") || "local").trim();
}

export function validMint(m: string | null | undefined): string | null {
  return m && isSolanaAddress(m) ? m : null;
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
}
