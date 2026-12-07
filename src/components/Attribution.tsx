// CoinGecko attribution, placed next to every block of CoinGecko data (attribution guide:
// visible, close to the data, linked; official logo unmodified; no wording that suggests partnership).
export function Attribution({ className = "", logo = false }: { className?: string; logo?: boolean }) {
  return (
    <p className={`flex items-center gap-2 text-xs text-mute ${className}`}>
      {logo && (
        <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener" aria-label="CoinGecko API">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/coingecko-logo-dark.png" alt="CoinGecko" width={93} height={24} className="h-6 w-auto rounded" />
        </a>
      )}
      <span>
        Data by{" "}
        <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener" className="text-text underline hover:text-ray">
          Coingecko API
        </a>
      </span>
    </p>
  );
}
