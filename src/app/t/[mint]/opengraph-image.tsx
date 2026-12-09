import { ImageResponse } from "next/og";
import { isSolanaAddress } from "@/lib/base58";
import { loadView } from "@/lib/scan";
import { C, OG_SIZE, ogFrame, tokenCard } from "@/lib/ogCard";
import { deepContext, deepResult } from "@/lib/deep";
import { deepRange } from "@/lib/deepLine";

export const alt = "Holder X-Ray: what a holder checker sees vs what the on-chain evidence shows";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  const r = isSolanaAddress(mint) ? (loadView(mint)?.report ?? null) : null;
  if (!r) return new ImageResponse(await ogFrame(<div style={{ display: "flex", fontSize: 48, marginTop: 60, color: C.mute }}>Who really owns this token? Scan it.</div>), size);
  const dr = deepResult(mint);
  const range = deepRange(dr, !!deepContext(mint, dr)?.collapsed);
  const { body, foot } = tokenCard(r, range && dr ? { range, tail: dr.tailHolders } : null);
  return new ImageResponse(await ogFrame(body, foot), size);
}
