Carpeta de trabajo: C:\Users\rodri_ho8p87p\Desktop\PROYECTOS CLAUDE\long-tail-hackathon

PRIMER PASO: guarda este prompt íntegro en docs/SPEC.md y crea docs/PROGRESS.md (hecho, pendiente, decisiones). En cada sesión futura lee los dos antes de tocar nada y actualiza PROGRESS.md al terminar. Si en la carpeta ya hay trabajo de un prompt anterior, audítalo y conserva solo lo que cumpla esta especificación.

# 1. OBJETIVO
Quedar entre los 3 primeros del track "Analytics, Data & Media" del Long Tail Hackathon (Superteam × CoinGecko API, Solana). Plazo oficial: 15-dic-2026 23:59 UTC. Plazo interno: todo terminado el 13-dic, entregado el 14-dic.
El track tenía 177 entregas a 6-dic y la mayoría son "token checkers" con veredicto. No construyas otro: esto es una investigación con herramienta.

El jurado puntúa (decide todo contra esto):
1. Utilidad: problema real de un usuario concreto que lo usaría la semana que viene.
2. Los datos de CoinGecko mueven el producto y están bien usados.
3. Ejecución: funciona de punta a punta y se puede ejecutar siguiendo el README.
4. Integración con Solana con sentido (datos on-chain, wallets).
5. Diseño y demo: UX clara e historia clara en 3 minutos.
Lente del track: ¿el insight es original y exacto, y la gente lo compartiría?

# 2. REGLAS DURAS
- Ninguna key en repo, frontend, logs ni historial de git. .env en .gitignore antes del primer commit, .env.example sin valores reales, gitleaks en pre-commit y en CI. Toda llamada con key sale del servidor.
- Cero datos inventados o simulados en app, README, vídeo o estudio. Lo que no se pueda medir se muestra como "unknown". Los fixtures sintéticos solo existen en los tests.
- Proyecto construido durante el hackathon: todo el código se escribe nuevo en este repo. No copies código de mis repos anteriores (railway-deploy / Fresh Wallet Detector, estudio de EXFIL); puedes leerlos solo para aprender límites de API y trampas conocidas. Si un prompt anterior ya copió algo, reescríbelo.
- La key de CoinGecko (ya está en .env como COINGECKO_API_KEY) es solo para este proyecto: 500.000 llamadas en total y 500 por minuto, válida hasta el 31-dic. No subas respuestas crudas de la API al repo ni las redistribuyas.
- Atribución "Data by Coingecko API", enlazada a https://www.coingecko.com/en/api/, visible junto a los datos en cada pantalla, embed, tarjeta e informe; logo oficial sin modificar; nada que sugiera patrocinio. Lee y cumple https://brand.coingecko.com/resources/attribution-guide.
- Lenguaje neutral: "linked wallets", "probable common control". Nunca "scam", "rug" ni acusaciones. Cada vínculo enseña su evidencia.
- No contrates nada de pago sin preguntarme.
- Producto, README y vídeo en inglés. Informes para mí en español.

# 3. PRODUCTO — "Holder X-Ray: wallets aren't people"
Tesis: el "% del top 10 de holders" es la cifra más citada de un token y engaña, porque una misma mano reparte su posición entre muchas wallets. Holder X-Ray agrupa las wallets de los mayores holders en ENTIDADES con evidencia on-chain y recalcula quién controla de verdad el supply.

Métricas (cada una con una frase al lado que explica qué significa):
- Naive top-10 (wallets, tal como lo da CoinGecko) frente a Real top-10 (entidades). Hidden concentration = diferencia en puntos, siempre presentada como cota inferior ("at least").
- Mayor entidad (% del supply y nº de wallets), % del supply en wallets vinculadas, % en wallets nuevas, y cobertura (cuántas wallets se pudieron trazar).
- Economía de cada entidad con el PnL de CoinGecko: precio medio de entrada, PnL no realizado, nº de compras y ventas. Overhang = valor en manos de entidades con beneficio ≥ 3× dividido entre la liquidez del pool.
- Comportamiento de cada entidad: acumula, mantiene o distribuye (diferencias entre snapshots diarios y trades).
- Resumen de 3–5 frases por informe, generado por plantilla sin LLM, con un test que valida que cada número del texto coincide con su métrica.

Señales para vincular wallets (confirma su viabilidad en la Fase 0):
- S1. Mismo primer fondeador de SOL que no sea un servicio (RPC de Solana).
- S2. Transferencias directas de este token entre holders, incluidos los que nunca compraron en un DEX y lo recibieron de otra wallet (top_holders con include_pnl_details + wallet transfers filtrado por token).
- S3. Bundle de lanzamiento: compras en el mismo bloque o en los primeros segundos desde varias wallets (token trades: block_number y tx_from_address), cuando el lanzamiento cae dentro de la ventana de datos disponible.
- S4. Co-movimiento repetido: ≥ 3 coincidencias de mismo bloque y misma dirección.

Guardas de exactitud:
- Nunca se vincula a través de un servicio (exchange, bridge, on-ramp, bot de trading, programa). Lista semilla verificada + heurística de fan-out. Esos holders se etiquetan "CEX-funded" y no se agrupan.
- Fondeador que no se puede determinar = "unknown". Nunca se agrupa por suposición.
- Confianza Alta: S1 con fondeos separados ≤ 24 h, o ≥ 2 señales independientes. Media: una señal fuerte (S1, S2 o S3). S4 sola es vínculo débil: se dibuja pero no fusiona. Entidad = componente conexo sobre vínculos de confianza Alta y Media. Interruptor "High confidence only".
- Holders que no son personas (pools y vaults de LP, bonding curves, exchanges, burn, lockers y vesting, multisigs y DAO) se clasifican aparte (pools de CoinGecko + programa dueño de la cuenta por RPC) y se excluyen del float, con interruptor.
- top_holders está en beta y en Solana devuelve como máximo 40 holders: muestra last_updated_at, contrasta 3 balances contra RPC en cada escaneo y avisa si el índice va retrasado. Con RPC con key, amplía a top 100.

# 4. ESTUDIO (la ventaja que nadie que llegue tarde puede copiar)
"Who really owns Solana's launchpad tokens — December 2026".
- Cohorte congelada en T0, como muy tarde el 8-dic 23:59 UTC: 250–300 tokens de Solana con pool creado hace ≤ 30 días y, en T0, liquidez ≥ 25k USD y volumen 24 h ≥ 25k USD (megafilter; ajusta umbrales si no llegas a 250). Estratificada por launchpad (IDs de /onchain/networks/solana/dexes + sufijo del mint). Más un grupo de control de ~30 tokens consolidados.
- docs/PREREG.md commiteado ANTES de calcular ningún resultado: hipótesis (H1: más hidden concentration → peor retorno mediano y más "muertes" a 7 días. H2: entidades vendiendo en las primeras 48 h → peor retorno posterior), métricas, definición de "muerte" y tests estadísticos.
- Job diario en producción desde T0 para toda la cohorte: precio, FDV, liquidez, volumen, nº de holders y top_holders.
- Página /report que se actualiza sola: titular con la cifra principal, tabla por launchpad (mediana de hidden concentration; % de tokens con una entidad ≥ 10% del supply repartida en ≥ 3 wallets), distribución, resultados a 1/3/5/7 días por quintil con N, medianas e intervalos bootstrap, y limitaciones (sesgo de supervivencia, horizonte corto, muestra).
- Se publica lo que salga, también si no hay efecto. Ningún token sale de la cohorte.

# 5. SUPERFICIES
1. Home: el hallazgo principal en una frase con su número en vivo, buscador (mint, ticker o nombre), ranking de mayor hidden concentration y "entities on the move" (24 h).
2. /t/{mint}: arriba y en grande, Naive vs Real top-10. Debajo: mapa de entidades interactivo (clic en un vínculo = evidencia con enlace a Solscan), cap table en barra apilada (entidades, exchanges, LP, wallets nuevas, resto), tabla de entidades con PnL y overhang, holders frente a precio (holders_chart + OHLCV), resumen en texto, cobertura y limitaciones. Escaneo en frío ≤ 90 s con progreso en vivo paso a paso; cacheado < 1 s.
3. /report: el estudio.
4. /bags: conectar wallet de Solana (Wallet Standard, solo lectura, sin firmar nada) o pegar una dirección → sus tokens (wallet balances de CoinGecko) ordenados por exposición a concentración oculta.
5. Compartir: imagen Open Graph dinámica por token y para el estudio, botón "Share on X" con texto listo, y embeds (/embed/{mint}?view=...) con "Copy embed code".
6. /method: metodología en lenguaje llano con ejemplos reales, validación y limitaciones.
7. Export CSV y API JSON con rate limit, solo con métricas derivadas y evidencias on-chain.
Si falta tiempo, recorta en este orden: API JSON → embeds → /bags. Nunca se recortan el estudio, /t/{mint}, el README ni el vídeo.

# 6. TÉCNICA
- TypeScript de punta a punta, Next.js + Tailwind, persistencia y caché en disco (SQLite en volumen de Railway, o Postgres si lo justificas). Arranque local con un solo comando y solo COINGECKO_API_KEY en .env. HELIUS_API_KEY / SOLANA_RPC_URL opcionales, con fallback a RPC público; sin RPC, S1 aparece como "not available" y el resto funciona.
- Cliente de CoinGecko (https://pro-api.coingecko.com/api/v3, header x-cg-pro-api-key): limitador global ≤ 400 por minuto, reintentos con backoff, caché con TTL por endpoint, contador persistente de llamadas y lectura de /key. Presupuesto: como máximo 200.000 llamadas antes de la entrega; el resto se reserva para la evaluación (15–22 dic). Tope diario global y por IP de escaneos nuevos; si se agota, la app sirve la caché con su fecha, nunca un error.
- Documentación: https://docs.coingecko.com/llms.txt y sus páginas de referencia. Deja instalado para próximas sesiones: `npx skills add coingecko/skills -g -y` y `claude mcp add --transport http coingecko-docs https://docs.coingecko.com/mcp`.
- RPC: copia HELIUS_API_KEY del servicio Fresh_wallets de Railway al .env local sin mostrarla. Esa key la usan mis bots en producción: máximo 5 peticiones por segundo, caché permanente del primer fondeador de cada wallet, y estimación de créditos en RECON.md.
- Despliegue: proyecto nuevo de Railway "holder-xray" (web + job diario + volumen), variables por MCP o CLI, dominio público. Repo PÚBLICO nikifers85/holder-xray, licencia MIT, GitHub Actions con lint, typecheck, tests y gitleaks.
- Diseño propio y cuidado, oscuro, con una identidad reconocible; nada de plantilla genérica. Móvil incluido. Estados de carga, error y vacío en todas las vistas.

# 7. FASES
F0 — Recon (hoy, antes de escribir producto). Con llamadas reales, comprueba y anota en docs/RECON.md: top_holders en Solana (máximo real, include_pnl_details, si address es la wallet dueña, labels, retraso); wallet balances/transfers/trades/pnl en Solana (ventanas, filtros, ausencia de SOL nativo); token trades y trades/range (profundidad histórica); megafilter (IDs de launchpads, paginación, campo de top-10); token info (authorities, dev holding, GT score); holders_chart; /key. En Helius: qué métodos permite mi plan para hallar el primer fondeador y su coste. Mide llamadas por token. Si una hipótesis de este documento falla, adapta el diseño, anótalo y sigue.
F1 — Motor y cohorte (7–8 dic). Motor de entidades con tests, cohorte congelada, PREREG.md, baseline y despliegue con el job diario. PRIORIDAD ABSOLUTA: cohorte, baseline y job diario funcionando en producción antes del 8-dic 23:59 UTC, aunque la web sea mínima.
F2 — Producto (9–11 dic). Todas las superficies.
F3 — Calidad y entrega (12–13 dic):
- docs/VALIDATION.md: ≥ 12 tokens revisados a mano (casos conocidos de wallets vinculadas y tokens consolidados de control), con aciertos y fallos.
- Tests de la lógica de clustering, validador numérico de textos y e2e con Playwright contra producción. Lighthouse ≥ 90 en rendimiento y accesibilidad en /t/{mint}. Cero errores de consola.
- Prueba del juez: clona el repo en una carpeta temporal y sigue el README al pie de la letra.
- README en inglés: qué es y el hallazgo principal, enlaces a la app y al vídeo, 2–4 capturas o GIFs, setup, .env.example, secciones tituladas exactamente "How Coingecko API is used" (tabla endpoint → para qué) y "How Solana is used", metodología, limitaciones y una nota veraz: construido desde el 7-dic-2026 durante el hackathon, con Claude Code.
- Vídeo demo ≤ 2:50, 1080p, grabado con Playwright sobre producción y con subtítulos incrustados: problema (10 s) → hallazgo del estudio (40 s) → informe de un token real con sus evidencias (70 s) → /bags (20 s) → compartir y embeds (15 s) → cómo se usan CoinGecko y Solana (15 s) → cierre. En docs/demo/.
- SUBMISSION.md: título, descripción en inglés, track, URL de la app, repo y borradores de 3 posts para X (con @coingecko_api y @superteam) basados en hallazgos reales.

# 8. FORMA DE TRABAJAR
Trabaja de forma autónoma. Párate solo ante un bloqueo real (falta una key, decisión de pago, acceso a una cuenta mía). Commit al cerrar cada bloque. Al terminar cada sesión, informe en español: hecho, pendiente, URL pública, llamadas de CoinGecko consumidas, riesgos y qué necesitas de mí.

---

# Addendum 7-dic

Orden estricto: el bloque A tiene que estar commiteado y desplegado antes del 8-dic 11:00 UTC. Los primeros resultados salen a las 11:53 UTC y a partir de ahí no se toca el plan de análisis.

Contexto (revisión externa de producción, 7-dic 11:20 UTC). De los 22 tokens escaneados, 21 son de pump.fun, con tickers repetidos (ACR ×5, NOAF ×3, GOTF ×3, UBF ×2, USOV ×2), y 18 tienen un top-10 ingenuo de ~0,5 % (wallets de ~0,05 % cada una). En 11 hay vínculos; en los dos que he abierto, casi todas las wallets analizadas son una sola entidad por S1 con fondeo el 9-nov (UBF 6Yn9…: 40 wallets, 40,17 %; UBF sinp…: 39 wallets, 1,95 %). Otros 9 con la misma estructura dan hidden = 0. La métrica principal (puntos de hidden concentration) casi no registra estos casos, y los tokens de una misma familia no son observaciones independientes.

## A. Antes de los primeros resultados (hoy)

A1. Auditoría de los escaneos base ya hechos → docs/AUDIT-2026-12-07.md. Sin mirar ningún dato de precio posterior a T0.
- Por cada entidad: quién es el fondeador (¿servicio, exchange, bot?), cuántas wallets fondeó y cuándo, cómo son los relays, y si los fondeadores de distintos tokens comparten origen un salto más arriba.
- Por cada token con hidden = 0 y reparto igual: por qué no hubo vínculo (fondeador desconocido, marcado como servicio por fan-out, relay fuera de la ventana de 10 min, tope de créditos).
- Explicación alternativa: ¿es un airdrop a wallets que ya existían? Mira antigüedad y actividad previa de una muestra.
- Balances: ¿son idénticos? ¿Cuántos holders tiene el token y cómo llegó a esas wallets (compras de lanzamiento o transferencias)? Usa UBF 6Yn92EP2RUysmYU8Rh1CRXuJ7nhn2rhn4sstxsH5pump como caso de prueba de S2 y S3: 40 wallets con 1,0 % exacto deberían disparar alguna de las dos. Si no lo hacen, averigua si es un fallo del pipeline o un límite de los datos y documéntalo.
- Conclusión: precisión estimada de los vínculos, falsos negativos detectados y sus causas.

A2. Datos que faltan en cada informe, sin cambiar el motor de T0: desglose de cobertura por wallet (trazada / fondeador desconocido / fondeada por servicio / no persona), versión del motor (hash del commit de T0) y evidencia cruda guardada para recalcular entidades sin volver a llamar a ninguna API. Si los escaneos ya hechos no guardaron algo, complétalo desde caché.

A3. Enmienda al PREREG, fechada, con el título "after freeze, before any outcome data". No cambia H1 ni H2 tal como están registradas. Añade:
- Exposición desconocida: cobertura del token = wallets de persona trazadas / wallets de persona del top 40. Con cobertura < 50 % la exposición es "unknown", no 0. Los tests registrados se publican de dos formas: como estaban y restringidos a cobertura ≥ 50 %.
- Exposición secundaria E2, "linked wallet share": proporción de wallets de persona del top 40 que pertenecen a entidades de ≥ 2 wallets. Flag "synthetic holder base": una sola entidad con ≥ 20 de las wallets de persona del top 40.
- H3 (secundaria): los tokens con el flag tienen más muertes a 7 días (Fisher unilateral) y peor retorno a 7 días (Mann-Whitney unilateral). Familia Holm propia, separada de H1 y H2.
- Familias de tokens: dos tokens son de la misma familia si sus entidades comparten wallets, fondeadores o relays, directos o un salto más arriba. Robustez obligatoria de H1–H3: una observación por familia (mediana) y bootstrap por clúster de familia. Se publican el nº de familias y su tamaño.
- Tabla por launchpad: solo se ordenan estratos con N ≥ 20 escaneados; el resto aparece como "insufficient sample".
- Motor: los tests confirmatorios usan el motor del commit de T0. Cualquier mejora posterior lleva versión nueva y sus resultados se publican aparte como robustez.

A4. Jobs a prueba de despliegues: cada deploy mata el proceso (esta mañana hubo 5 reinicios en 12 minutos). Los jobs deben ser idempotentes, retomar al arrancar y recuperar un snapshot diario o un cálculo de resultados perdido. No despliegues mientras corre el snapshot diario ni en la hora anterior y posterior a las 11:53 UTC.

## B. Producto (8–11 dic), en este orden

B1. Segundo eje del producto, junto al Real top-10: holders independientes. En /t/{mint}, primer bloque en dos columnas:
- "What a checker sees": top-10 % y nº de holders tal como los da CoinGecko, y lo que concluiría cualquier checker.
- "What X-Ray sees": Real top-10, linked wallet share del top 40 y, si aplica, el aviso "Synthetic holder base: N of the top 40 wallets are one entity".
Texto neutral y evidencia a un clic.

B2. Deep X-ray para tokens con el flag: lista completa de holders por RPC (solo si el token tiene ≤ 20.000 holders), muestra aleatoria con semilla fija de wallets fuera del top 40, traza de su fondeo y estimación, con intervalo de confianza, de qué parte de los holders y del supply está bajo la misma entidad. Se muestra como "estimated", separado de la cota inferior probada, y nunca entra en la exposición del estudio. Comprueba el plan de Helius: si es de pago, muestra de 100 wallets y sube HELIUS_DAILY_CREDIT_CAP para terminar hoy los escaneos base con el mismo método; si es gratuito, muestra de 60 wallets y solo para los 30 tokens más relevantes.

B3. Operadores: página /operator/{id} con todos los tokens de la cohorte donde aparece la misma familia, y en cada /t/{mint} la línea "This entity also appears in N other tokens". En la home, bloque "Serial operators" con el nº de familias y cuántos de los 250 tokens cubren.

B4. Los datos de CoinGecko tienen que mover el producto; hoy los vínculos salen solo de RPC:
- PnL por holder (include_pnl_details) agregado por entidad: precio medio de entrada, PnL no realizado, compras y ventas; overhang.
- Precio, liquidez, FDV, volumen y holders en el informe y en la API JSON.
- S2, S3 y S4 funcionando y con tests contra el caso real de A1.
- "Entities on the move" con los saldos diarios.

B5. /t/{mint} renderizado en servidor cuando el informe está en caché: hoy el HTML llega vacío y los datos cargan después.

B6. Arreglos:
- /report: texto de H1, H2 y H3 visible; histograma con 7 valores y 6 etiquetas; tokens sin escanear como "pending scan", no "unknown"; secciones de cobertura y de familias; titular con cuántos de los 250 tienen "synthetic holder base".
- Home: tickers repetidos distinguibles (nombre, mint corto, launchpad, liquidez), fecha de actualización y ranking por linked wallet share además de por hidden concentration.
- /method: umbrales exactos de S2 ("several") y S3, origen de la lista de exchanges, regla de fan-out y una sección de validación que enlace la auditoría.
- API JSON: campo method con URL absoluta, dirección del fondeador sin duplicar y porcentajes redondeados.

## C. Calendario corregido
- F3 se hace el 12–13 dic con los resultados a 5 días y plantillas listas para los de 7.
- 14-dic desde las 12:00 UTC: tests de 7 días y actualización de /report, README, capturas y vídeo con las cifras finales. Entrega ese día antes de las 20:00 UTC. El 15 queda de margen.

Informe final en español como siempre, y además: precisión estimada de la auditoría, nº de familias encontradas, cobertura media, créditos de Helius y llamadas de CoinGecko consumidos.
