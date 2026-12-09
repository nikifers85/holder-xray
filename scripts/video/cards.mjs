// Title cards rendered as local HTML (file://) and recorded like any other page.
// The rigor card takes its figures from docs/AUDIT-v1.2.md through facts.audit.
const css = `
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{height:100%;background:#070b12;color:#e6edf3;font-family:"Segoe UI",Inter,system-ui,sans-serif}
  body{display:flex;align-items:center;justify-content:center;
       background:radial-gradient(1200px 600px at 20% 0%,rgba(94,242,214,.10),transparent 60%),#070b12}
  .wrap{width:1120px}
  .kicker{font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:#5ef2d6}
  h1{font-size:44px;font-weight:600;margin:10px 0 28px}
  .cols{display:grid;grid-template-columns:1fr 1fr;gap:28px}
  .box{border:1px solid #223047;border-radius:18px;background:#0d141f;padding:24px 28px}
  .box h2{font-size:22px;font-weight:600;margin-bottom:14px}
  ul{list-style:none}
  li{font-size:18px;line-height:1.5;padding:5px 0;border-top:1px solid #1a2536;display:flex;justify-content:space-between;gap:16px}
  li:first-child{border-top:0}
  code{font-family:Consolas,monospace;font-size:16px;color:#5ef2d6}
  .mute{color:#8a98ad}
  .good{color:#5ef2d6;font-family:Consolas,monospace}
  .weak{color:#ffb547;font-family:Consolas,monospace}
  .big{font-size:92px;font-weight:700;text-align:center;letter-spacing:-.01em}
  .big span{color:#5ef2d6;text-shadow:0 0 28px rgba(94,242,214,.45)}
  .sub{text-align:center;margin-top:20px;font-size:22px;color:#8a98ad}
`;
const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="wrap">${body}</div></body></html>`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

export function cards(f, base) {
  const a = f.audit;
  const row = (label, x, weak) => `<li><span>${esc(label)}</span><span class="${weak ? "weak" : "good"}">${esc(x)}${weak ? " · weak" : " · merges"}</span></li>`;
  return {
    sources: page(`
      <p class="kicker">Under the hood</p>
      <h1>How CoinGecko and Solana are used</h1>
      <div class="cols">
        <div class="box"><h2>CoinGecko API</h2><ul>
          <li><code>top_holders</code><span class="mute">top 40 holders with PnL</span></li>
          <li><code>wallet transfers</code><span class="mute">how tokens arrived and left</span></li>
          <li><code>wallet trades</code><span class="mute">DEX buys and sells</span></li>
          <li><code>wallet balances</code><span class="mute">tokens in a wallet (/bags)</span></li>
          <li><code>megafilter</code><span class="mute">cohort selection</span></li>
          <li><code>OHLCV</code><span class="mute">prices and outcomes</span></li>
          <li><code>holders_chart</code><span class="mute">holder count over time</span></li>
        </ul></div>
        <div class="box"><h2>Solana RPC</h2><ul>
          <li><span>First-funder tracing</span><span class="mute">who sent each wallet its first SOL</span></li>
          <li><span>Relays</span><span class="mute">follow SOL forwarded within minutes</span></li>
          <li><code>getProgramAccounts</code><span class="mute">holders read from chain</span></li>
        </ul></div>
      </div>`),
    rigor: page(`
      <p class="kicker">Rigor</p>
      <h1>Audited link precision: 30 links checked by hand per link type</h1>
      <div class="cols">
        <div class="box"><h2>Link precision (docs/AUDIT-v1.2.md)</h2><ul>
          ${row("S1 through relays", a.s1Relays.frac)}
          ${row("S1 direct, new wallets", a.s1Direct.frac)}
          ${row("Two-signal links", a.twoSignal)}
          ${row("S2 direct transfer", a.s2Direct.frac, true)}
          ${row("S2 common sender", a.s2Common.frac, true)}
          ${row("S3 launch block", a.s3.frac, true)}
        </ul></div>
        <div class="box"><h2>Engines and limits</h2><ul>
          <li><span>v1</span><span class="mute">registered for the study</span></li>
          <li><span>v1.1</span><span class="mute">robustness</span></li>
          <li><span>v1.2</span><span class="mute">product: merges only at precision ≥ 0.9</span></li>
          <li><span>Limits</span><span class="mute">top holders only, lower bound</span></li>
          <li><span>Linked</span><span class="mute">probable common control, not identity</span></li>
        </ul></div>
      </div>`),
    close: page(`
      <p class="big">Wallets aren't <span>people</span>.</p>
      <p class="sub">Holder X-Ray · ${esc(base.replace(/^https?:\/\//, ""))} · Data by CoinGecko API</p>`),
  };
}
