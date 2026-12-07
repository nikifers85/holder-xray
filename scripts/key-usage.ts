import "./env";
// Prints CoinGecko account usage from /key (no secrets printed).
(async () => {
const r = await fetch("https://pro-api.coingecko.com/api/v3/key", { headers: { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY || "" } });
const d = (await r.json()) as Record<string, unknown>;
const { plan, rate_limit_request_per_minute, monthly_call_credit, current_total_monthly_calls, current_remaining_monthly_calls } = d;
console.log({ plan, rate_limit_request_per_minute, monthly_call_credit, current_total_monthly_calls, current_remaining_monthly_calls });
})();
