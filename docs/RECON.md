# RECON — F0 (7-dic-2026, ~00:00–01:10 UTC)

Todo lo de aquí está medido con llamadas reales (scripts desechables fuera del repo). Las respuestas crudas
no se guardan en el repo (regla de la key). Llamadas gastadas en F0: ~150 de CoinGecko, ~30 de Helius.

## CoinGecko (plan con 500 req/min, 500.000 llamadas/mes)

`/key` → `plan: "Other"`, `rate_limit_request_per_minute: 500`, `monthly_call_credit: 500000`, y contadores
de uso (`current_total_monthly_calls`, `current_remaining_monthly_calls`). Sirve para el contador del cliente.

### top_holders (`/onchain/networks/solana/tokens/{mint}/top_holders`)
- **Máximo real en Solana: 40.** `holders=100` → 401 "exceeds the allowed max number for holders for Solana
  network (40)". `holders=max` devuelve **solo 10** (no 40): pedir siempre `holders=40`.
- `address` es la **wallet dueña**, no la token account: 4/4 saldos idénticos a `getTokenAccountsByOwner`
  (USAR, diferencia de 0,03 % solo en el LP, que se mueve entre llamadas).
- `include_pnl_details=true` da `average_buy_price_usd`, `total_buy_count`, `total_sell_count`,
  `unrealized_pnl_usd/%`, `realized_pnl_usd/%`. En un pump.fun normal (Suzy) 36/40 con PnL; en BONK 0/40;
  en USAR (tokens recibidos por transferencia) todos `null` → PnL "unknown", nunca 0.
- `label`: solo `LP` es fiable. En BONK salen labels basura ("1", "Wallet 3"). **No hay labels de CEX** →
  lista semilla propia de exchanges.
- `last_updated_at` va ~0–15 min por detrás. Se muestra siempre.
- Coste: 1 llamada, ~450 ms.

### token data / info
- `/tokens/{mint}`: precio, FDV, `total_reserve_in_usd`, volumen 24 h, `launchpad_details`
  (`graduation_percentage`, `completed`, `completed_at`, `migrated_destination_pool_address`).
- `/tokens/{mint}/info`: `holders.count`, `holders.distribution_percentage` (Solana: `top_10`, `11_20`,
  `21_40`, `rest`), `gt_score` + `gt_score_details`, `mint_authority`/`freeze_authority` ("no"/…),
  `developer_address`, `developer_holding_percentage`, `is_honeypot`, `launchpad_details`.
  → **El "naive top-10" sale de `distribution_percentage.top_10`** (lo que CoinGecko enseña), y además
  se recalcula con las 10 primeras filas de top_holders.

### holders_chart
- `days=7|30|max` (no entero). `30` = diario. Un token de 2 días da 3 puntos.

### Wallets (Analyst+)
- `/onchain/networks/solana/wallets/{w}/transfers?token={mint}&from&to`: **funciona** para S2. Fechas
  `YYYY-MM-DDTHH:MM` o UNIX (con segundos ISO `…:00Z` da 400). Ventana máx. 30 d; sin fechas = 7 d. Sin SOL
  nativo. Da `from_address`/`to_address` = wallets dueñas.
- `/wallets/{w}/trades?token=` (30 d), `/wallets/{w}/pnl?networks=solana`, `/wallets/{w}/balances?networks=solana`
  (para /bags): funcionan.

### Trades
- `/tokens/{mint}/trades?trading_period=30d&per_page=300` paginado con `meta.next_cursor`: un token activo
  (USAR) tiene **12.000 trades en 40 h** (41 páginas). El lanzamiento no se alcanza paginando.
- `/tokens/{mint}/trades/range?from&to` (≤ 30 d): **sí llega al lanzamiento**. Incluye los trades de la
  bonding curve (`pool_dex: "pump-fun"`) y de pumpswap. Campos: `block_number`, `tx_from_address`, `kind`,
  `volume_in_usd`. → **S3 = trades/range de [creación del mint, +N s]**, 1–2 llamadas.
- La creación del mint: Helius `getTransactionsForAddress(mint, signatures, asc, limit 1)` (10 créditos).
  `pool_created_at` del pool `pump-fun` NO es la creación (en USAR coincide con la migración porque se creó
  y graduó en el mismo bloque).

### Megafilter (`/onchain/pools/megafilter`)
- 20 pools por página, sin `meta` de total: paginar hasta página corta. `sort=pool_created_at_desc`.
- Filtros útiles: `pool_created_hour_max`, `reserve_in_usd_min`, `h24_volume_usd_min`, `tx_count_min`,
  `checks`, `holder_count_min`, `top_10_holders_percentage_*`. La respuesta **no** trae top-10 ni nº de
  holders (solo son filtros); `holder_count_min` deja fuera casi todo (datos escasos) → no se usa.
- **Mucho ruido**: con liq ≥ 25k y vol ≥ 25k salen 420 pools / 398 mints, de los que 136 tienen
  liquidez > FDV (precios falsos, p. ej. "MONERO" con 1.900 M$ de liquidez en raydium-clmm).
  Filtro de plausibilidad: `reserve ≤ 0,6 × FDV` + `tx_count_min=200` (24 h) + dedupe por mint.
- Tamaño del universo (≤ 30 d, plausibles, únicos por mint):
  - 25k/25k + tx ≥ 300 → 133 · 15k/15k + tx ≥ 300 → 212 · **10k/10k + tx ≥ 200 → 283** (153 pump.fun).
  - `checks=good_gt_score` → solo 37.
- `/onchain/networks/solana/dexes`: 40 dexes (pumpswap, pump-fun, raydium-launchlab, letsbonk-fun,
  meteora-dbc, meteora-damm-v2, bags-fm, moonshot, boop-fun, …).

## Helius (key compartida con los bots: tope propio 5 req/s)
- `getTransactionsForAddress` **disponible** con la key (asc/desc, `signatures` o `full`).
  Coste (docs): 10 créditos `signatures`; `full` 10 por cada 100 tx (mín. 10). RPC estándar 1; DAS 10;
  `getProgramAccounts` 10.
- **Primer fondeador**: `getTransactionsForAddress(w, full, asc, limit 10)` → primera tx sin error en la
  que el saldo SOL de `w` pasa de 0 a > 0; fondeador = pagador de la tx (accountKeys[0]). Cubre `transfer`,
  `createAccount` y el **cierre de una cuenta WSOL hacia la wallet** (visto en USAR: el fondeo llega con
  `closeAccount`, invisible si solo se miran system transfers).
- **2.º salto** necesario: en USAR cada holder tiene un fondeador distinto (wallet puente de 0,03 SOL, 2 tx),
  y los tres puentes salen del mismo origen BQWV… Regla: se sube un salto solo si el fondeador es un
  **puente** (≤ 5 firmas en total y reenvió ≥ 90 % de lo recibido).
- Holders con `getAccountInfo = null` (0 SOL) existen y tienen historial: no se tratan como vacíos.
- Top 100: `getProgramAccounts(Token/Token-2022, memcmp mint, dataSlice owner+amount)` (10 créditos) solo si
  `holders.count ≤ 50.000`; si no, top 40 y se dice.

### Estimación de créditos de Helius
- Por token: creación del mint 10 + ~35 wallets × (fondeo 10 + puente 10 × ~30 %) + getProgramAccounts 10
  + 3 saldos de contraste 3 ≈ **~480 créditos**. Caché permanente por wallet (el fondeador no cambia).
- Cohorte de 283 tokens: ~136k créditos una vez; el job diario no vuelve a fondear wallets ya cacheadas
  (solo nuevas en el top 40): estimado ~10–20k/día.

## Caso real que sirve de ejemplo (USAR, Qmj2…pump)
Naive top-10 de CoinGecko = **1,14 %** con 1.948 holders y 97 % del supply en "rest". Las filas 2–4 del top
tienen exactamente 521.864 USAR cada una (≈ 1/1.900 del supply: **hipótesis** de reparto a partes iguales,
PENDIENTE de verificar con getProgramAccounts antes de citarlo), recibidas por transferencia el 5-dic 01:40 UTC desde wallets puente fondeadas desde un mismo origen. Es el
caso de libro de la tesis "wallets aren't people" (lenguaje: "linked wallets", "probable common control").

## Decisiones de diseño que salen de aquí
1. Top 40 de CoinGecko (+ hasta 100 con RPC) — la spec ya lo preveía.
2. S1 con 2 saltos por puentes; S2 por wallet transfers con `token=`; S3 por trades/range en la ventana
   de lanzamiento; S4 por trades de 30 d (mismo bloque y dirección ≥ 3 veces).
3. Cohorte: 10k/10k/tx ≥ 200 + plausibilidad, y control de ~30 tokens consolidados.
4. Labels de CEX: lista semilla propia verificada.

## Verificación de la lista semilla (`scripts/verify-services.ts`, 7-dic ~02:15 UTC)
- 14/14 program ids de `src/lib/services.ts` son cuentas ejecutables (pump.fun, PumpSwap, Raydium AMM/CPMM/
  CLMM/LaunchLab, Orca, Meteora DLMM/DAMM v2/DBC/pools, Squads, Streamflow, Jupiter Lock).
- Exchanges: 11/21 se comportan como hub (1000 firmas en < 72 h: Coinbase ×5, Bybit, OKX is6MTR…, KuCoin,
  MEXC, Bitget, Crypto.com). Las otras 10 tienen 1000 firmas repartidas en 9 días–3 años (carteras de
  exchange de menor rotación). Se mantienen como servicio por su etiqueta pública; el heurístico de hub
  solo no las habría detectado → la lista semilla es necesaria además del fan-out.
- La raíz del caso USAR (is6MTR…, 5.947 SOL al puente BQWV…) es una hot wallet de OKX: el fondeo se corta
  en BQWV…, que es quien reparte → BQWV… es la raíz del grupo, no OKX.

## Coste medido de un escaneo (7-dic ~10:10 UTC)
- Escaneo de estudio (top 40): ~85 llamadas de CoinGecko, ~500 créditos de Helius (40 getTransactionsForAddress
  × 10 + ~80 de 1 crédito), 15–30 s. Top 100: ~1.600 créditos, 30–80 s.
- La caché permanente de fondeadores ahorra mucho entre tokens del mismo operador: USFF costó 24 créditos
  porque 38/40 de sus holders ya estaban fondeados en la caché por DOF (DOF, USFF y USAR lanzados con 7 min de
  diferencia el 5-dic ~00:47–00:54 UTC).
- Cohorte (~330 tokens) ≈ 165k créditos como máximo; tope diario de fondo `HELIUS_DAILY_CREDIT_CAP` = 80k.
