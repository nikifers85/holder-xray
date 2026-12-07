# PROGRESS — Holder X-Ray

Leer docs/SPEC.md y este fichero antes de tocar nada. Actualizar al terminar cada sesión.

## Estado (7-dic-2026, ~11:00 UTC)
- Producción: https://web-production-233c3bc1.up.railway.app (Railway, proyecto `holder-xray`,
  servicio `web`, volumen `hx-data` en `/data`). Repo público: https://github.com/nikifers85/holder-xray
- Railway: project e8bc90f4-5755-43a9-bc7c-95a8a42666da · env dd82b264-486f-4e1a-8d7b-c41a7aeeb5ea ·
  service f1fff367-111e-4d0d-91e6-25506bc64980. Variables: COINGECKO_API_KEY, HELIUS_API_KEY (por CLI, sin
  mostrarlas), DATA_DIR=/data, PORT=8080, PUBLIC_URL, HELIUS_DAILY_CREDIT_CAP=80000, CG_CALL_BUDGET=200000,
  FREEZE_COHORT=1 (quitarla tras el congelado).

## Hecho
- F0 recon completo → docs/RECON.md (límites medidos, costes, decisiones).
- Motor de entidades (src/lib/engine): S1 (primer fondeador + relés), S2 (transfers), S3 (bloque de
  lanzamiento), S4 (co-movimiento, débil), corroboración → alta, componentes conexos, naive vs real top-10,
  hidden concentration, overhang, comportamiento, resumen por plantilla con validador. 20 tests.
- Clientes: CoinGecko (≤400/min, backoff, caché TTL en SQLite, contador persistente, presupuesto 200k,
  sirve caché caducada si falla) y Solana (≤5 req/s, caché permanente de fondeadores, tope de créditos).
- docs/PREREG.md commiteado y publicado ANTES del congelado (+2 notas de cambio, ambas antes de T0).
- Web F1: home (buscador + ranking), /t/[mint] (progreso en vivo, naive vs real, toggles, métricas con
  explicación, cap table, entidades con evidencia y Solscan, holders, cobertura, CSV), /report (estado del
  estudio), /method, /bags (pendiente). Crédito "Data by Coingecko API" en cada bloque de datos.
- CI: lint, typecheck, tests, gitleaks. Hook pre-commit con gitleaks.
- Ensayo del congelado en local: 531 pools → 284 mints plausibles → 250 tokens; control 30.

## Pendiente
- [F1] Congelado en producción (FREEZE_COHORT=1) → descargar /api/study/cohort y commitear data/cohort.json;
  quitar FREEZE_COHORT. Vigilar escaneos base (tope 80k créditos Helius/día) y snapshot diario.
- [F2] Mapa de entidades interactivo, holders_chart + OHLCV, /bags (Wallet Standard), OG images, Share on X,
  embeds, API JSON con rate limit, home con hallazgo en vivo y "entities on the move", logo oficial CoinGecko.
- [F2] /report con resultados (quintiles, bootstrap, por launchpad) cuando haya datos.
- [F3] VALIDATION.md (≥12 tokens), Playwright e2e, Lighthouse, prueba del juez, README, vídeo, SUBMISSION.md.
- Instalar para próximas sesiones: `npx skills add coingecko/skills -g -y` y el MCP coingecko-docs.

## Decisiones
- top_holders de CoinGecko: máx. 40 en Solana; el producto amplía a 100 por RPC (≤ 50k holders); el
  estudio usa top 40 (créditos de Helius compartidos).
- Primer fondeo = primera tx en la que el saldo SOL pasa de 0 a > 0; fondeador = pagador.
- Relé = el fondeador recibió su propio primer SOL ≤ 10 min antes y reenvió ≥ 90 %; se sigue hasta 2 saltos.
  Si el camino pasa por relés, la alta actividad de la raíz no la convierte en servicio (los exchanges de
  la lista semilla y los programas cortan siempre).
- Jobs dentro del proceso web (un servicio, un volumen), idempotentes por día UTC.
- Logo oficial de CoinGecko: los enlaces del brand kit están rotos; de momento atribución en texto.

## Llamadas de CoinGecko consumidas
- Sesión 1: ~650 (recon ~150, escaneos de prueba ~370, ensayo del congelado ~1.000 incl. snapshots?) —
  ver /api/health en producción para el contador del servidor y `/key` para el total de la cuenta.
