import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operator — under review — Holder X-Ray" };

// Hotfix 8-dic: operator grouping v1 joined tokens through exchange hot wallets and multi-token traders.
// The page returns until engine v1.1 operators are published.
export default function OperatorUnderReview() {
  return (
    <div className="max-w-2xl space-y-4">
      <p className="text-sm uppercase tracking-[0.2em] text-ray">Operator</p>
      <h1 className="text-3xl font-semibold">Under review</h1>
      <p className="text-mute">
        Cross-token operator pages are being rebuilt. The first version grouped tokens through addresses that are services (for example an
        exchange hot wallet) or wallets that trade many tokens, which is not evidence of a common operator. They will return once that is fixed.
      </p>
      <Link href="/" className="text-ray underline">Back to the home page</Link>
    </div>
  );
}
