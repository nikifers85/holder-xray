import "./env";
// Plan check without printing the key: funded-by (paid plans only, 403 on free) and identity.
(async () => {
  const k = process.env.HELIUS_API_KEY;
  if (!k) return console.log("no HELIUS_API_KEY");
  const a = process.argv[2];
  for (const ep of ["funded-by", "identity"]) {
    const r = await fetch(`https://api.helius.xyz/v1/wallet/${a}/${ep}?api-key=${k}`);
    const t = await r.text();
    console.log(ep, r.status, t.slice(0, 300).replaceAll(k, "<key>"));
  }
})();
