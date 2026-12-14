# PROGRESS — Holder X-Ray

Leer docs/SPEC.md y este fichero antes de tocar nada. Actualizar al terminar cada sesión.

## Estado (9-dic-2026, ~08:00 UTC)
- Producción: https://holder-xray.up.railway.app (hasta el 9-dic: web-production-233c3bc1.up.railway.app) (Railway, proyecto `holder-xray`,
  servicio `web`, volumen `hx-data` en `/data`). Repo público: https://github.com/nikifers85/holder-xray
- Railway: project e8bc90f4-5755-43a9-bc7c-95a8a42666da · env dd82b264-486f-4e1a-8d7b-c41a7aeeb5ea ·
  service f1fff367-111e-4d0d-91e6-25506bc64980. Variables: COINGECKO_API_KEY, HELIUS_API_KEY (por CLI, sin
  mostrarlas), DATA_DIR=/data, PORT=8080, PUBLIC_URL, HELIUS_DAILY_CREDIT_CAP=12000 (desde 8-dic 21:42 UTC; diciembre ≤ 350k), CG_CALL_BUDGET=200000,
  FREEZE_COHORT=0 (el congelado ya se hizo; con cohorte existente no se repite nunca), RUN_JOBS=1 (sin ella los
  jobs no arrancan: un clon local no gasta la key en el estudio), HELIUS_VISITOR_RESERVE=6000 (9-dic).

## Hecho

- **Addendum 11-dic (c)** (acd1cbb producto desplegado ~09:02 UTC, e2e 16/16; 73b07dc vídeo):
  - OG de portada: dos cifras grandes (muertos marcados vs resto, motor v1) + línea pequeña (preliminar; el
    14-dic test de Fisher H3a con Holm y K de 5). `homeCardFigures` en verdicts.ts.
  - "Still live": regla diaria pura `liveSpans` (deep.ts) + tests/still-live.test.ts (un Deep X-ray de hoy no
    cambia días anteriores). Sin token que cumpla la regla: portada solo con historial; escena 4 usa el último
    token de la fila en pasado (ensayado con copia `../hx-prodcopy/nolive`, snapshots 12-dic simulados).
  - Tokens sintéticos v1.2 vivos (snapshot 11-dic): ABR $361k, GOTF $190k, UOX $102k, PRIZE $77k, WOFI $31k,
    G0TF $6k; todos con Deep X-ray (G0TF solo 3/60 trazadas, < 20). Ninguno que lanzar.
  - Vídeo: homógrafos con IPA fija (falla el build si falta), 3b anclada al 11-dic solo gráfico, 5 preliminar sin
    H1, escena 6 con rutas reales y 15 endpoints de CoinGecko en el código, x-cut.mp4 (≤ 2:18).
    Ensayos: final 164,6 s / corte 136,0 s; sin token vivo 151,7 s / corte 123,2 s.
  - RPC: estudio ≈ 2,5k créditos/día (saldos de entidades); tope 12k/día, reserva visitantes 6k.
  - Conservar ../hx-prodcopy/ (copias data, transition, nolive) hasta la entrega; no subirla a ningún sitio.

- **Addendum 11-dic (b)** (d31a09e desplegado 07:54 UTC; ajustes de vídeo d9d0457; e2e producción 16/16):
  - Ensayo separado: `STUDY_DRY_RUN=1` (+ `HX_FAKE_NOW`, `HX_CLOCK_SPEED`, `HX_REFRESH_MS`, `HX_DRY_SLOT=0`)
    solo en local; en Railway o con RUN_JOBS=1 se ignora y escribe `[dry-run] … ERROR` (src/lib/dryRun.ts,
    tests/dryrun.test.ts). En ensayo: sin red (CoinGecko y RPC fallan antes de contar/llamar), jobs apagados
    salvo refresco de cachés + vigilante; API `dryRun: true`; marca "DRY RUN · NOT REAL RESULTS" en /report,
    home, OG y cada fotograma.
  - Vídeo: `VIDEO_DRY_RUN=1 npm run video` → video/out-dryrun/ (gitignored, base 127.0.0.1:3100). Sin el
    interruptor exige base = producción, `dryRun` falso y rechaza 7 d listos antes de 14-dic 11:53 UTC.
  - Transición (un solo `next start`, reloj x10 desde 10-dic 11:40, copia sin filas h3): /report sin h3 →
    vigilante `ERROR /report does not paint overdue horizons: h3 …` → filas h3 insertadas → recálculo →
    /report pinta h3 sin reiniciar, vigilante callado.
  - Ensayo completo (3 d en el hueco de 7 d): web, API, OG, vídeo 164,3 s OK tras corregir marca sobre títulos,
    etiquetas solapadas (USOV, barras), definición de muerte pisada por subtítulos, "42 / 250" partido,
    miniatura. Peticiones externas de los servidores de ensayo: 2 CoinGecko (USOV, antes de la guarda), 0 RPC.
  - Vídeo real (video/out, sin commit): base producción, final false, latestH 3, 152,1 s.
  - Producto: frase preliminar v1 + v1.2 con "dead" → /report#death; tabla de muertes por horizonte (v1); nota
    fechada 11-dic; frase final del 14-dic (home + OG) lista.
- **Addendum 10-dic §1** (desplegado 10-dic ~07:00 UTC, antes de los resultados a 3 días):
  - Empates: PREREG §4 (antes de T0) ya fijaba "ties broken by naive_top10" para los quintiles de H1; 115/250
    tokens con concentración oculta 0. Decisión del usuario: H1b (Fisher) se queda como se registró; se añade la
    versión sin partir empates como sensibilidad fuera de Holm (≤ p20 frente a > p80). Tabla descriptiva de
    /report por grupos sin partir empates (G1 = 115 ceros; G2 vacío); nota con el reparto antiguo (34/50…).
    E1/E3 (EXPLORATORY) pasan a grupos sin partir empates, con nota fechada. stats.tieSafeGroups + test.
  - Veredictos: PREREG no tenía regla de veredicto por hipótesis → retirados; /report, portada, OG y API dan
    los 5 tests registrados (H1a, H1b, H2, H3a, H3b) con p de Holm y "k de 5 significativos". Nota en PREREG.
  - API /api/study/results: horizons[].groups, tests.h1FisherTies, registered, registeredSummary, exploratory.
- **Addendum 10-dic §2** (vídeo v2.1, 156,6 s): cifras dichas en palabras (scripts/video/speak.mjs; el build falla
  si llega un dígito a la voz; fonemas en video/out/voice/phonemes.txt), "2,022 holders" desde el fotograma 0,
  "Is this rare?" grande, tabla Holders en la escena 4, franja opaca bajo subtítulos, rótulo de rigor
  "MERGING LINKS AUDITED BY HAND · 30 PER TYPE", escena 5 con H3 (v1 + v1.2 exploratorio), H1 por grupos sin
  partir empates y E1; fuentes locales (OFL) en scripts/video/fonts; thumbnail.png 1280×720.
- **Addendum 9-dic (vídeo y hilo)** (b4b2126, desplegado 9-dic ~18:15 UTC):
  - §0 Jobs OK: snapshot 9-dic 00:12 UTC (280 tokens); H2 leído 9-dic 11:10 UTC (250 tokens; primer tick tras
    T0+48 h, dentro de la ventana de 2 h).
  - §3 Deep X-ray en "What X-Ray sees" y en la OG de la ficha (solo con ≥ 20 trazadas y sin colapso,
    src/lib/deepLine.ts); portada "Still live" (bestLiveExample en deep.ts: sintética viva con más liquidez y
    Deep X-ray válido; hoy USOV FBZjKf); /bags con ejemplo MfDuWe… (17 posiciones de valor), linked share +
    etiqueta synthetic, orden por valor; /report sección #results (src/lib/verdicts.ts) que se rellena sola a
    7 días + frase resumen en portada y OG. Ensayo local: STUDY_DRY_RUN=1 (bloqueado con RUN_JOBS=1) copia 1 d
    en el hueco de 7 d. engines >= 22.13 (Node 20 no tiene node:sqlite; probado con 22 y 24).
  - §2 Vídeo v2 (subagente): `npm run video` = scripts/video/run.mjs (facts → capturas → TTS → render → teaser → GIF),
    ~6,5 min, 64 GET a producción. Guion único scripts/video/script.mjs; voz Kokoro-82M af_heart (pesos
    Apache-2.0, kokoro-onnx MIT; venv en video/.venv, sin versionar); video/voice/<segmento>.wav sustituye la voz.
    Salidas: video/out/holder-xray-demo.mp4 (144 s), teaser.mp4 (1080², 27 s), docs/screens/reveal.gif.
    Veredictos del vídeo con la misma regla que /report (H1 por Spearman; H3 cualquiera de sus dos tests).
  - Pendiente 14-dic: tras 11:53 UTC comprobar /report#results, `npm run video`, subir el vídeo y poner el
    enlace en README (marcador <!-- VIDEO_URL -->) y SUBMISSION.md; escuchar la voz una vez (SOL/DEX).
- 9-dic: hilo publicado en X: https://x.com/rmendezz__/status/2130707379432153373
- **Addendum 9-dic** (af4b642, 1fe8f61, 7ddc576):
  - §1 Registro: las 5 de PRIZE/OZA pasan a anotación "issuer-like allocation pattern, inferred" (sin efecto);
    regla: solo etiqueta pública con URL o regla objetiva en cadena. Exchanges con sourceUrl. Control v1.2:
    PRIZE sintética (1/30); v1.1 2 (OZA, PRIZE); cohorte sin cambios (30). Notas en PREREG y AUDIT-v1.2.
  - §2 OG nuevas (ficha: checker vs X-Ray + qué pasó después; portada; /report). /report desde caché del tick
    (0,3 s; la primera petición tras arrancar ~10 s). Dominio https://holder-xray.up.railway.app.
  - §3 Ficha: vista baseline (T0) por defecto con selector baseline/latest; volumen 24 h actual; aviso de
    colapso en Deep X-ray; Helius: fondo se para 6.000 por debajo del tope, visitantes primero, "funding trace
    paused" o "S1 off" en vez de "sin vínculos"; /bags con Connect wallet, ejemplo (27HFmP…) y polvo oculto.
  - §4 README, docs/VALIDATION.md (3 auditorías + 15 tokens a mano), SUBMISSION.md, e2e (e2e/, playwright.config.ts),
    prueba del juez (fallos encontrados y corregidos: jobs locales con la key del juez, 0 % sin S1, /report vacío).
    Plantilla de vídeo en scripts/video (npm run video → video/out/holder-xray-demo.mp4, 164 s, 1080p, no versionado).
  - Verificación 9-dic 08:00 UTC: e2e 12/12 (desktop + 390 px, 0 errores de consola); Lighthouse /t/sinp3F
    rendimiento 96, accesibilidad 96, buenas prácticas 96, SEO 100 (antes del favicon y de los aria-label);
    capturas en docs/screens (node scripts/screens.mjs). /report 0,36 s en caliente; ~10 s solo en la primera
    petición tras desplegar, mientras corre el calentamiento.
  - Pendiente: subir el vídeo y enlazarlo en SUBMISSION.md; el 14-dic, resultados a 7 días y regenerar el vídeo.
- **Addendum 8-dic (2)** (commits 41d41ae, 26e654a, e177f8f, cbe481c):
  - Motor **v1.2** (producto, congelado hasta después del envío): solo fusionan señales con precisión ≥ 0,9
    (S1 relés y S1 directo nuevas 24 h); S2/S3 solas débiles; S3 nunca con traders multi-token; dos señales
    independientes fusionan (auditoría 29/30, docs/AUDIT-v1.2.md); S3+S4 no. Sintéticas cohorte 42/41/30
    (v1/v1.1/v1.2), entidades multi-wallet 247/199/122. Nota PREREG con horas reales (git).
  - docs/EXPLORATORY.md + computeExploratory (E1–E4, bilateral, Holm sobre 8, tests solo a 7 d).
  - Página de token: "Since this scan", barra de mercado ahora vs escaneo con fechas, jerarquía sintética,
    sin "unknown" en PnL, corroboración S1, enlace a operador. Job de salidas (src/lib/exits.ts, tope
    EXITS_DAILY_CG_CALLS=3000/día): venta DEX (trades o transferencia al pool) vs transferencias.
  - Home: ejemplo en vivo sinp3F, figura del estudio, ranking con pestañas, Entities on the move.
  - /report: etiqueta de motor, v1/v1.1/v1.2, sección de control, tabla final H1–H3 × (v1, v1.2), bloque
    exploratorio. Registro: 5 wallets `issuer` (PRIZE, OZA) → control sintético 0; cohorte sin cambios.
  - Deep X-ray: sinp3F y 6Yn92E primero (6Yn92E ya hecho 14:31 UTC: 17/38 trazadas).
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

- **Addendum 7-dic (docs/SPEC.md), bloque A:** evidencia cruda guardada en cada informe + versión de motor
  (v1 = 4b3983a); relleno desde caché (28/28 grupos reproducidos); arreglo "Transaction version (1)" con
  re-trazado (27 wallets en 6 tokens); cobertura por wallet; E2 linked share, bandera synthetic, H3,
  familias de tokens, robustez por familia + bootstrap por clúster, launchpads N ≥ 20; jobs idempotentes
  por token; enmienda PREREG "after freeze, before any outcome data"; docs/AUDIT-2026-12-07.md
  (precisión estimada 0,97; 11/28 tokens con falsos negativos; 17 familias sin el salto hacia arriba).
- **Bloque B adelantado:** B1 bloque checker vs X-Ray; B2 Deep X-ray (/api/deep/{mint}, muestra 100,
  estimado, fuera del estudio); B3 /operator/{id} + Serial operators; B4 entities on the move, mercado y PnL
  por entidad en la API, tests S1–S4 sobre la forma del caso UBF; B5 /t/{mint} renderizado en servidor;
  B6 /method con umbrales exactos y validación, API (URLs absolutas, sin duplicados, redondeo), /report
  (H1–H3, tablas registradas/cobertura ≥ 50 %/familia/bootstrap, titular synthetic, histograma), home.

- **Addendum 8-dic:** hotfix 09a1ccc (desplegado 13:36 UTC: home sin Serial operators/Entities on the move,
  rankings solo cohorte, /operator en revisión, nota de precisión, H2 con saldo no leído = unknown, -100 %
  verificados en cadena = ventas reales). h1 completo (280 filas; tick de 12:00:08, primer tick tras 11:53:55).
  **Motor v1.1** 96d7a88: data/services.json (22 exchanges + 207 servicios heurísticos, 14 traders
  multi-token), data/v11/first-activity.json (wallet nueva = 1.ª tx es el fondeo o ≤ 1 h antes), S1 directo
  solo con wallets nuevas en ventanas de 24 h (si no, débil), relés igual. docs/AUDIT-v1.1.md: muestra manual
  S1 relé 30/30, S1 directo 30/30, S2 directo 21/30, S2 remitente común 18/30, S3 2/30 (bots sniper
  multi-token); sintéticas 42 → 41 (cae ANTx por Kraken). 5 operadores v1.1 / 20 tokens (23zMz… = QI,
  CBUCKS, qrBTC, JOB, Blip). Nota PREREG 8-dic. Producto en v1.1; /report v1 y v1.1 lado a lado; Deep X-ray
  con estado en servidor y precálculo de las 30 bases mayores (plan Helius gratuito: funded-by 403 →
  muestra 60), un token por tick fuera de 10:53–12:53 y bajo el tope.

## Pendiente
- 14-dic (desde 12:00 UTC, tras el tick de 7 d): comprobar /report, frase final home/OG, e2e producción; luego
  `npm run video` sin interruptores → subir vídeo; README/SUBMISSION con cifras finales; envío < 20:00 UTC.
- Vigilar: precálculo Deep X-ray (≈2–3k créditos/token, se reparte en 1–2 días por el tope de 80k), snapshot
  diario, H2 a T0+48 h (9-dic 10:53 UTC; reintento hasta 12:53). No desplegar 10:53–12:53 UTC.
- v1.2 congelado: no cambiar reglas de vínculo hasta después del envío.
- Exploratorio E1–E4: solo publicar a 7 d (14-dic 11:53 UTC); no añadir análisis.
- C: F3 12–13 dic (resultados a 5 d, plantillas a 7 d); 14-dic desde 12:00 UTC tests a 7 d, /report,
  README, capturas, vídeo; envío antes de 14-dic 20:00 UTC.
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

## 9-dic ~07:00 UTC (comprobación, sin cambios de código)
- El prompt del Addendum 8-dic (2) se volvió a pegar; ya estaba hecho (ver arriba). Solo se refrescaron cifras.
- sinp3F… (UBF) en CoinGecko ahora: precio 0,00000185 $, FDV 1.850 $, liquidez 1.402 $, vol. 24 h 371 $,
  53 holders (CG 04:54 UTC). En el escaneo (7-dic 11:02 UTC): 0,2832 $, FDV 283 M$, liquidez 557 k$, 2.022 holders.
  Fondeo de las 39 wallets: 9-nov-2026 15:33:31 → 15:34:46 UTC (75 s), 39 fondeadores distintos (uno por wallet).
- Deep X-ray: 15 tokens más precalculados entre 00:25 y 03:20 UTC (incl. sinp3F: 52 holders en cadena, 10/50
  trazadas, 0 compartidas); tope de 12k alcanzado 03:29 UTC, sigue el 10-dic. H2 y saldos no dependen del tope.
- CoinGecko: 27.791 llamadas en la cuenta este mes (app 25.720; 2.545 hoy).

## Llamadas de CoinGecko consumidas
- 8-dic ~22:00 UTC: Helius diciembre ≈ 171,6k (7-dic 80.301 + 3.959 local; 8-dic 80.014 + ~7.366 local).
  Restan ~178k para 9–22 dic → tope 12.000/día (14 × 12k = 168k → ~340k en diciembre). Precálculo Deep: 13
  de 31 tokens hechos; ~18 restantes × 1,5–2,5k ≈ 35k (3–4 días bajo el tope).
- 8-dic ~13:40 UTC: app 22.130 en total (15.449 el 7-dic, 6.681 el 8-dic). v1.1 no hizo llamadas a CoinGecko.
  Helius 8-dic: 71.157 créditos en producción + 7.366 de scripts locales (registro y wallets nuevas).
- 7-dic ~11:15 UTC: **4.484** en la cuenta (`/key`, script `npx tsx scripts/key-usage.ts`), de 500k;
  límite propio 200k antes del envío. Estimación restante del estudio: escaneos base ~85 × 250 ≈ 21k,
  snapshots 3 × 280/día ≈ 840/día, resultados + H2 ≈ 1,4k.

## 11-dic (d)
- §1 vídeo: x-cut, fotogramas, miniatura, teaser, GIF y capturas son opcionales (avisos al final y en run.json).
  Límite del corte 139 s; si se pasa, se rehace sin la escena 3b. Prueba VIDEO_DRY_RUN=1 con texto extra y
  fallos forzados de GIF/teaser/capturas: salida 0, vídeo 174,96 s, x-cut 146,43 s → sin 3b 133,43 s, 4 avisos.
- §2 watch paths: NO configurados (la herramienta de Railway pidió permiso y se denegó); los commits solo de
  docs/ redesplegaron (5629efb, y dos más de prueba). Pendiente: Watch Paths en el panel del servicio web.
- §2 primera visita tras reinicio: antes portada 17,9 s y /report 4,8 s (local, frío); producción 3,8 s.
  Ahora: cachés del estudio, lista de la portada y token vivo guardados en SQLite; índice en reports.created_at;
  el arranque precalienta y pinta / y /report antes de que /api/health dé 200. Primera visita en producción
  0,3 s. Coste: caída ~35–40 s por despliegue (volumen: Railway para el viejo antes de arrancar el nuevo;
  ~10 s de lectura en frío del volumen + ~3,5 s de pintado + espera del healthcheck).
- §3: scripts/screens.mjs exporta takeScreens(); la ejecución real regenera docs/screens y og-home.png
  (probado contra producción en una carpeta temporal 11-dic 10:51 UTC: 10 ficheros).
- §4 escena 6: dos columnas (CoinGecko | Solana RPC), "CoinGecko API" + "15 endpoints in the code · 13 on-chain".

## 11-dic (e) (996ec7f, subido 12:54 UTC junto con 2a5c3ca)
- §1 cachés guardadas en SQLite con clave = huella de los datos (nº y último taken_at de snapshots; el token
  vivo y su historial, por la foto diaria y los Deep X-ray terminados). Una copia guardada nunca se sirve si hay
  un resultado o foto más nuevo (tests/stored-cache.test.ts). Ensayo del paso a 5 días (copias de la BD,
  reloj falso 12-dic 11:55Z): API, /report, portada y tarjeta OG pasan a "5 días" sin reiniciar (recálculo
  22,8 s) y tras reiniciar (arranque 41 ms con copias guardadas); con h5 metido en parado no se sirve la copia vieja.
- §2 escaneo a demanda: top 40 (medido en local, token con 2.457 holders: 874 créditos Helius en 163 llamadas,
  83 llamadas CoinGecko, 50,7 s). Puestos 41–100 con botón, solo si quedan ≥3.000 créditos del día tras
  ellos (coste estimado 1.500; medido +1.345 créditos, 60,8 s). Todas las llamadas RPC pequeñas cuentan
  contra el tope. La ficha dice cuántas wallets se analizaron y que las cifras son un mínimo.
- §3 Deep X-ray guardado no caduca (se sirve con su fecha). Resto del addendum (e) recibido cortado.
- Despliegue 12:54 UTC: caída 12:54:54–12:55:57 (~63 s). Primer arranque sin copias guardadas (claves
  nuevas): warm-up 28,4 s (estudio 22,6 s) + páginas 1,5 s. Watch paths siguen sin configurar.
- Segundo despliegue (12:56 UTC, con copias guardadas): warm-up 111 ms, pero pintado de / y /report 13,4 s
  (lectura en frío del volumen); arranque completo ~20 s > 6 s → se quita la espera del healthcheck
  (/api/health da 200 en cuanto escucha y dice pagesWarm); las páginas se pintan en segundo plano.

## 11-dic (e), resto (§3–§7, recibido ~15:00 UTC; despliegue después de las 18:00 UTC)
- §3 Deep X-ray a demanda: se lanza o se repite solo si tras él quedan ≥3.000 créditos (coste estimado 3.000,
  extremo alto de los 2–3k medidos en el precálculo); si no, la ficha enseña el guardado o "Deep X-ray is paused
  for today to keep scans available. It resets at 00:00 UTC."
- §4 tras guardarse el outcome h7: lectura diaria de saldos solo para bases sintéticas (v1 o v1.2) y tokens de la
  portada (primero los de la portada); techo de los jobs 6.000 → 2.000 (07772af; antes 1.500). Antes, nada cambia. Nota en "Entities on
  the move": "Since 14 Dec 2026, balances are read daily only for…". Ensayo en copia (reloj 14-dic 12:30Z): la
  nota aparece al minuto de meter h7. En la copia: 47 tokens seguidos de 280 (20 de la portada); miembros a leer
  1.653 al día frente a 2.495; con el techo de 2.000 caben todos.
- §5 aviso de traza pausada: "It resets at 00:00 UTC" + enlaces a UBF, el token Still live y otro de la cohorte
  (ensayo en copia: UBF, ABR, G0TF).
- §6 una línea [budget] al pasar 50 % y 90 % del tope del día, con créditos de jobs, de visitantes y los anteriores
  al reparto (tabla credit_split; los jobs = llamadas dentro del tick). Tests: tests/final-jobs.test.ts (94 en total).
- Despliegue 6e6c208 + 07772af (push 17:56 UTC): caída 17:57:19 (parada) – 17:57:36 (200), ~17 s; warm-up 211 ms.

## 12-dic (Addendum 12-dic) — en local, SIN subir (esperar "sube"; no desplegar 10:53–12:53 UTC)
- §1.1 Portada: cifras, listas y rankings del estudio salen de los escaneos base fijados (`studyListing()` en
  listing.ts, cohorte + control desde `:baseline`), nunca de un escaneo a demanda. Pie: "280 study tokens scanned
  (250 cohort + 30 control) · baseline scans finished 2026-12-08 00:56 UTC" (comprobado en la copia: 250 + 30, último
  00:56:48). homeMints/scannedExamples usan la misma lista. Test tests/on-demand-isolation.test.ts (token nuevo +
  reescaneo de un token del estudio: portada, rankings y computeStudy idénticos; control: con listReports cambiaría).
- §1.2 Texto del escaneo: "reads the 40 largest holders".
- §1.3 Ficha: una definición, la del estudio (carteras persona en el escaneo; fondeador encontrado = walletCoverage).
  POPCAT: 32 de 36 en la línea, la tarjeta ("32 / 36 person wallets") y la frase resumen (la del motor, "28 of 32",
  se reescribe en el payload; métricas del motor intactas). Desglose: 12 por wallet · 16 por exchange/servicio · 4
  en el registro · 4 sin fondeador.
- §1.4 4xLp…9Qdg está en data/services.json como "high-volume service (heuristic)" (regla de fan-out global, 4 tokens):
  el motor v1.1/v1.2 la trata como servicio (no-persona, nunca une; fondeo que pasa por ella = servicio). Ahora se
  dibuja como enlace débil solo de presentación (src/lib/registryLinks.ts, `registryLinks` en el payload, nunca entra
  al motor). Test tests/registry-links.test.ts con la ficha real de POPCAT (tests/fixtures).
- §2.1 /report "Survival by launchpad" (verdicts.survivalByLaunchpad; cohorte; N < 20 = insufficient sample).
  Copia 11-dic: 1 d 85/250 (34 %), 3 d 130/250 (52 %); pump.fun 45/167 → 73/167, Meteora DBC 26/38 → 32/38, other 14/38 → 25/38.
- §2.2 Portada: "{X} of 250 new launchpad tokens were dead after {h} days ({P}%)" + preliminar debajo.
- §2.3 NO publicado: con los snapshots diarios (~00:05 UTC) y la misma definición salen 71 muertos a 1 d frente a 85
  registrados (14 discrepancias, todas por precio: OHLCV a T0+1 d ≤ 10 % de T0 y el snapshot de 11 h antes aún no) y
  129 frente a 130 a 3 d. Script ../hx-prodcopy/q2.mjs.
- §3.1 El escaneo emite "checker" (holders, top 10, FDV, liquidez) tras la 1.ª llamada (0,8 s) y la pantalla lo pinta.
- §3.2 Buscador: liquidez (suma de pools del resultado) o FDV; orden por liquidez.
- §3.3 Trazado RPC y transferencias/trades CG en paralelo. POPCAT en frío (local, 12-dic 09:05 UTC): mercado 0,8 s,
  holders 1 s, clasificar + índice 0,9 s, fase paralela 2,7 → 26,2 s (fondeo ~17 s, CG ~23 s; en serie ~40 s),
  remitentes (kindForLink secuencial) 26,2 → 54,4 s = 28 s, total 54,4 s; 222 llamadas a Helius, 76 a CoinGecko.
- §4 SUBMISSION.md por campos del formulario; quitado `cg.trades` (definido y sin uso): 14 endpoints, 12 on-chain
  (lo calcula también el vídeo). README con 4 imágenes. e2e nuevo "Addendum 12-dic" (pasa en local contra la copia).
- Pendiente al recibir "sube": commit + push fuera de 10:53–12:53 UTC, e2e en producción, `npm run video` real.

## 12-dic (Addendum 12-dic (b)) — en local, SIN subir (esperar "sube"; no desplegar 10:53–12:53 UTC)
- §1 Gráfico "Share of tokens dead, by days since T0" (src/components/DeathCurveChart.tsx, SVG propio sin librerías;
  datos verdicts.deathCurve = los mismos horizontes de computeStudy que las tablas). Empieza en el día 1: a T0, 20/250
  de la cohorte y 4/30 del control ya cumplían la definición de muerte (no vivos por construcción). Huecos con
  "due {fecha}", "Preliminary" hasta 7 d. /report encima de "Deaths with and without…" y portada dentro del bloque.
  Test vitest (on-demand-isolation) + e2e "Addendum 12-dic (b)" (puntos = /api/study/results).
- §2 Recálculo horario: medido en local (copia t12) una petición esperó 18,06 s durante "recomputed in 18034 ms".
  Cambio: (a) nunca se recalcula por tiempo, solo si cambia la huella de datos; las reescrituras in situ
  (backfillEvidence, retraceVersionErrors, replaceRow) tocan la fila `study:rev` para cambiarla; (b) el cálculo es un
  generador (mismo código y orden) que cede cada ~40 tokens / sección y el refresco lo drena en asíncrono con pausa =
  duración del trozo; los lectores sirven el valor anterior mientras tanto. Cifras byte a byte idénticas al volcado
  previo (hx-prodcopy/study-before.json). Peor espera medida tras el cambio: 0,30 s (208 muestras; trozo máx. ~370 ms;
  el recálculo tarda ~32 s en vez de 15). Ensayo de paso a 5 d sin reinicio y con reinicio: OK (arranque 43 ms).
- §3 Escena 3b anclada al snapshot 12-dic 00:07 UTC: "55 hours later, the valuation was $1,377." (horas desde
  rowLiveSince 9-dic 17:13 UTC, FDV del snapshot), rótulo "12 Dec · FDV $1,377". Fonemas OK. Ensayo VIDEO_DRY_RUN=1
  sobre copia tV (snapshots del 12-dic leídos de /api/snapshots públicos): demo 154,9 s, x-cut 126,4 s.
- §4 README/SUBMISSION: vídeo https://youtu.be/Rt02R7FIMuw (corte preliminar, 3 días) manteniendo <!-- VIDEO_URL -->;
  UBF "37 hours after the scan, FDV $1,532, 52 holders"; USOV + snapshot 12-dic ($1,377, 115 holders); autor
  @rmendezz__; "14 endpoints, 12 on-chain" + fila /coins en la tabla. Quitadas las líneas de carpeta de SPEC.
- §5 Clon limpio (carpeta temporal, solo ficheros de git, .env desde .env.example con las claves sin mostrar):
  `npm run local` 53 s (install 37 s + build/arranque ~16 s), Node 26. /report ya tenía estado vacío; la portada
  decía solo "No ranked tokens yet." → ahora explica y enlaza la app pública. Escaneo de POPCAT 55 s, 225 llamadas
  Helius + 78 CoinGecko (+1 búsqueda). Hallazgo: la búsqueda "popcat" ponía primero un POPCAT falso ($213M de
  "liquidez", $105 de volumen) → orden por volumen 24 h y la fila muestra "vol 24h · liq". Carpeta borrada.
- §6 Capturas en video/out/review (s12-*.png copiadas; s12b-*: portada escritorio/móvil, /report gráfico +
  launchpad, gráfico móvil, escaneo con panel checker y terminado, búsqueda popcat, fotograma escena 3b).
- Pendiente al recibir "sube": commit + push fuera de 10:53–12:53 UTC, e2e en producción, `npm run video` real.

## 12-dic (Addendum 12-dic (c))
- §1 Gráfico rehecho: rejilla y líneas en SVG estirado (trazos sin escalar), textos y puntos en HTML: 12–13 px a
  cualquier ancho. Etiquetas colocadas por candidatos (encima en la serie de arriba, debajo en la de abajo, a un lado
  en la del medio) comprobando choque con líneas, puntos y otras etiquetas a 120 px y 780 px de ancho útil; test
  tests/death-chart-labels.test.ts con las cifras de producción (1/3/5 d) y con 7 d. Fechas pendientes escalonadas.
  Nota: cada horizonte es una foto independiente (ejemplo calculado de los datos: control 4/30 → 2/30 de 3 a 5 d en
  producción) y muertos ya en T0 por serie (0 sintéticos, 18 del resto, 4 del control).
- §2 /report: "Deaths and median return…", cada celda con mediana [IC 95 %]; portada: "Median return since T0: …".
  OG y API sin cambios. e2e "Addendum 12-dic (c)" compara con /api/study/results.
- §3 FRESH_MS = 14 días; cabecera "Scanned … · N h ago". El embed y el contexto de Deep X-ray leían el último
  escaneo (un Rescan de un token de la cohorte los habría cambiado): ahora leen loadView (base fijado). Test en
  tests/on-demand-isolation.test.ts (ficha, embed, Deep, portada, lecturas del vídeo, startScan → cached).
- §4 Mapa de entidades sin entidades: alto 190 unidades (POPCAT 215 px en escritorio, antes ~680).
- §5 Ensayo 7 días (copia t7 = tV + h5 + h7 copiados, HX_FAKE_NOW 14-dic 11:55): sin reiniciar y tras reiniciar,
  API registered (5) + resumen, /report tabla 7 d + Holm + columna 7 d por launchpad, portada y OG finales, gráfico
  con punto de 7 d y sin "Preliminary". Arranque tras reinicio 56 ms.
- Ensayo vídeo final (VIDEO_DRY_RUN=1 sobre t7): demo 167,1 s, x-cut 138,5 s (OK, < 139 s, muy justo), teaser 27 s;
  s5 "Seven days later… That is a registered test, and it holds… Two of the five registered tests…".
- §6 Subido 12-dic 15:29 UTC (3dc3206), en producción 15:30 UTC; e2e producción 22/22. `npm run video` real
  (15:31–15:39 UTC): demo 154,7 s, x-cut 126,2 s, teaser 27 s ("Five days later, 81%… against 55%").
  Capturas de producción en video/out/review/prod-*.png.
- Pendiente 14-dic: resultado 7 d en producción (~11:53 UTC), vídeo final y su enlace en README/SUBMISSION; vigilar
  que el x-cut final siga < 139 s (138,5 s en el ensayo).

## 12-dic (Addendum 12-dic (d)) — preparación del 14-dic, sin desplegar
- §1 Corte para X sin las frases s5-f (hallazgo exploratorio + su gráfico) y s5-m (mediana): NOT_IN_X_CUT en
  script.mjs, recortadas en run.mjs desde su inicio hasta el de la frase siguiente.
- §2 Escena 5, vídeo completo: s5-m "The median flagged token was down 99.9%; the median of the rest, 25%." (de
  /api/study/results, grupos de H3 en el último horizonte); en pantalla "median −99.9%" / "median −25%" sobre las
  barras solo mientras se dice (así el corte para X no las enseña). Fonemas OK.
- Margen: final acortada en dos frases (variante no significativa de s5-d igual de corta que la significativa;
  s5-g sin "as registered").
- Ensayos VIDEO_DRY_RUN=1: preliminar (copia tV, 3 d) completo 161,7 s · X 119,2 s; final (copia t7) completo
  172,8 s · X 130,5 s; teaser 27 s.
- §3 Muertos en T0: 18 de 250 (18 resto, 0 sintéticos) + 4/30 control con la regla publicada; el "20" del informe
  (b) contaba también Dog y PILLY, que no tienen liquidez ni volumen en T0 (null), y la regla no los da por muertos.
  La nota es correcta; no se ha subido nada.

## 13-dic (Addendum 13-dic) — local, sin push (se sube el 14-dic después de las 12:53 UTC con 7c845c2)
- §1 Escena 5 final: s5-d sale de H3a y H3b tras Holm (4 frases) en el completo; el corte para X dice s5-dx (solo
  H3a), renderizado como clip (mismos visuales, su voz y subtítulo) en el sitio de s5-d. H1 (held / contrary /
  expected / none) y recuento (None / One / Two–Four of the five / All five) salen de los datos. MAX_SECONDS 177.
- Duraciones medidas (scripts/video/variants.mjs → variant-durations.json; tests/video-variants.test.ts): peor caso
  completo 175,8 s, X 131,3 s. Ensayo final (t7): completo 172,9 s · X 130,5 s.
- §2 Job de 7 días: setInterval de 10 min (+ tick a los 15 s del arranque) → collectOutcomes, a partir de
  T0+7 d+1 h = 14-dic 11:53:56 UTC; idempotente por token. Ticks hoy en :x0 → esperado ~12:00–12:05.
  tests/h7-schedule.test.ts (reloj simulado). Contingencia: Restart del deployment 8ca5df97 (no Redeploy, no push).

## 14-dic (Addendum 14-dic, entrega)
- Resultados 7 d en producción (outcomes h7: 280 rows, 12:01 UTC): H3a 38/42 vs 120/208 (Holm p 1,8e-5), H3b medianas
  −99,97 % vs −51,3 % (U 1735, Holm p 2,6e-8); H1a, H1b, H2 no; 2 de 5. Motor, tests y cifras sin tocar.
- §1 /report: "Final results · 7 days" primero; exposición debajo como "Exposure at T0 · before any outcome".
  Vídeo: mediana que redondea a 100 → "more than 99.9%" (voz) y "median −99.97%" (pantalla); retWords/retFigure,
  variants.mjs mide la frase real (7,04 s); peor caso 176,3 s / 131,3 s; vitest 114/114.
- §2 Commit 27c651e (con 7c845c2 y 4078697) push 16:46 UTC, en producción 16:48:07 UTC; e2e producción 24/24
  (nuevo "Addendum 14-dic", solo en local: tocar e2e/ redespliega). API, /report, portada y OG con los finales.
- §3 `npm run video` real 16:49–16:56 UTC: final true, latestH 7, sin avisos; completo 172,3 s, X 129,4 s, teaser
  27 s; escena 4 = GOTF (ERyoqX…, 1,2 % top 10, 30/39, Deep 44–68 %); ABR no aparece. Copias en video/out/final/.
- §4–§6 README "The finding" final, SUBMISSION final, capturas nuevas; enlace del vídeo sin cambiar (espera el
  definitivo). Nota: /report y la API dicen "medians -100% vs -51%" en H3b (detalle de la API, no tocado).
