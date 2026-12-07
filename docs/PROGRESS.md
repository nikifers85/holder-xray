# PROGRESS — Holder X-Ray

Leer docs/SPEC.md y este fichero antes de tocar nada. Actualizar al terminar cada sesión.

## Estado (7-dic-2026, ~11:15 UTC)
- Producción: https://web-production-233c3bc1.up.railway.app (Railway, proyecto `holder-xray`,
  servicio `web`, volumen `hx-data` en `/data`). Repo público: https://github.com/nikifers85/holder-xray
- Railway: project e8bc90f4-5755-43a9-bc7c-95a8a42666da · env dd82b264-486f-4e1a-8d7b-c41a7aeeb5ea ·
  service f1fff367-111e-4d0d-91e6-25506bc64980. Variables: COINGECKO_API_KEY, HELIUS_API_KEY (por CLI, sin
  mostrarlas), DATA_DIR=/data, PORT=8080, PUBLIC_URL, HELIUS_DAILY_CREDIT_CAP=80000, CG_CALL_BUDGET=200000,
  FREEZE_COHORT=0 (el congelado ya se hizo; con cohorte existente no se repite nunca).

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
- **Cohorte congelada en producción: T0 = 2026-12-07T10:53:55Z, 250 tokens + 30 de control**
  (527 pools → 284 plausibles → 250 tras antigüedad del pool; pump.fun 167, other 38, Meteora DBC 38,
  LetsBonk 6, Bags 1). Snapshot T0 de los 280 hecho. data/cohort.json commiteado (5ab00b6).
- Jobs en producción: snapshot diario, escaneos base (top 40, presupuesto 9 min/tick, tope 80k créditos
  Helius/día), saldos de entidades diarios, resultados 1/3/5/7 d (OHLCV horario), precio y saldos a T0+48 h
  (H2). El informe base de cada token se fija (`<mint>:baseline`) y no lo cambian reescaneos de usuarios.
- Análisis (src/lib/analysis.ts + stats.ts, 8 tests): exposición con evidencia ≤ T0, quintiles, Spearman,
  Fisher, Mann–Whitney, Holm, bootstrap. /report y /api/study/results se recalculan solos (caché 10 min).
- F2 hecho: mapa de entidades interactivo, gráfico holders + precio (dos paneles, mismo eje X), logo
  oficial de CoinGecko (recortado del brand kit sin modificar), OG image por token, Share on X, embed
  (/embed/{mint}), API JSON /api/v1/token/{mint} (30/min por IP), /bags (Wallet Standard o dirección).

## Pendiente
- Vigilar: escaneos base (~250 a ~1 min c/u, tope de créditos), snapshot del 8-dic, outcomes h1 (8-dic 11:53).
- [F2] Home con "entities on the move" (necesita ≥ 2 días de saldos) y hallazgo en vivo; /method completo
  (reglas S1–S4, relés, guard rails, API); OG para home y /report.
- Verificar la hipótesis del reparto igual en USAR (~1.900 wallets × 521.864) antes de citarla.
- [F3] VALIDATION.md (≥12 tokens), Playwright e2e, Lighthouse, prueba del juez, README, vídeo, SUBMISSION.md.

## Decisiones
- top_holders de CoinGecko: máx. 40 en Solana; el producto amplía a 100 por RPC (≤ 50k holders); el
  estudio usa top 40 (créditos de Helius compartidos).
- Primer fondeo = primera tx en la que el saldo SOL pasa de 0 a > 0; fondeador = pagador.
- Relé = el fondeador recibió su propio primer SOL ≤ 10 min antes y reenvió ≥ 90 %; se sigue hasta 2 saltos.
  Si el camino pasa por relés, la alta actividad de la raíz no la convierte en servicio (los exchanges de
  la lista semilla y los programas cortan siempre).
- Jobs dentro del proceso web (un servicio, un volumen), idempotentes por día UTC.
- Logo oficial: "Combo Mark Dark" del brand kit (GitBook), solo recortado con margen → public/coingecko-logo-dark.png.
- Sin eje Y doble: holders y precio en dos paneles con el mismo eje temporal.

## Instalado
- Skills de CoinGecko (global) y MCP `coingecko-docs` (ámbito usuario) para próximas sesiones.

## Llamadas de CoinGecko consumidas
- 7-dic ~11:15 UTC: **4.484** en la cuenta (`/key`, script `npx tsx scripts/key-usage.ts`), de 500k;
  límite propio 200k antes del envío. Estimación restante del estudio: escaneos base ~85 × 250 ≈ 21k,
  snapshots 3 × 280/día ≈ 840/día, resultados + H2 ≈ 1,4k.
