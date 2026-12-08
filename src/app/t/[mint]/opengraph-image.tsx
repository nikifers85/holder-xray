import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isSolanaAddress } from "@/lib/base58";
import { evaluate, loadReport } from "@/lib/scan";

export const alt = "Holder X-Ray: naive vs real top-10 holders";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fmt = (x: number) => `${x.toFixed(1)}%`;

export default async function Image({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  const r = isSolanaAddress(mint) ? loadReport(mint) : null;
  const logo = `data:image/png;base64,${await readFile(join(process.cwd(), "public", "coingecko-logo-dark.png"), "base64")}`;
  const ev = r ? evaluate(r, { highConfidenceOnly: false, includeNonPersons: false, engine: "v1.1" }) : null;
  const m = ev?.metrics;
  const big = (label: string, value: string, color: string) => (
    <div style={{ display: "flex", flexDirection: "column", marginRight: 64 }}>
      <div style={{ fontSize: 26, color: "#7d8aa0" }}>{label}</div>
      <div style={{ fontSize: 96, fontWeight: 700, color }}>{value}</div>
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#06080c", color: "#e6edf6", padding: 64, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 30, color: "#5ef2d6" }}>
          <div style={{ width: 18, height: 18, borderRadius: 9, background: "#5ef2d6", marginRight: 14 }} />
          Holder X-Ray · wallets aren&apos;t people
        </div>
        <div style={{ fontSize: 60, fontWeight: 700, marginTop: 28 }}>{r ? `$${r.token.symbol}` : "Solana token"}</div>
        {m ? (
          <div style={{ display: "flex", marginTop: 36 }}>
            {big("Naive top 10", fmt(m.naiveTop10), "#c9d3e0")}
            {big("Real top 10", fmt(m.realTop10), "#5ef2d6")}
            {big("Hidden (at least)", `+${m.hiddenConcentration.toFixed(1)} pts`, "#ffb547")}
          </div>
        ) : (
          <div style={{ fontSize: 40, marginTop: 40, color: "#7d8aa0" }}>Who really owns this token? Scan it.</div>
        )}
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 24, color: "#7d8aa0" }}>
          <div style={{ display: "flex" }}>{m ? `Top holders as of ${new Date(r!.generatedAt).toISOString().slice(0, 16).replace("T", " ")} UTC · % of supply` : ""}</div>
          <div style={{ display: "flex", alignItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} width={124} height={32} alt="" style={{ marginRight: 12 }} />
            Data by Coingecko API
          </div>
        </div>
      </div>
    ),
    size,
  );
}
