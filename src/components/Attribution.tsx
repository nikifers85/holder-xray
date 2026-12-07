// CoinGecko attribution, placed next to every block of CoinGecko data (attribution guide:
// visible, close to the data, linked; no wording that suggests partnership).
export function Attribution({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-mute ${className}`}>
      Data by{" "}
      <a href="https://www.coingecko.com/en/api/" target="_blank" rel="noopener" className="text-text underline hover:text-ray">
        Coingecko API
      </a>
    </p>
  );
}
