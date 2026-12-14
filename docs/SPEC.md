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

---

## Addendum 8-dic

Lee docs/SPEC.md y docs/PROGRESS.md y añade este prompt a SPEC.md como "Addendum 8-dic". No dependas de esperas programadas dentro de la sesión: si hay que esperar a una hora, trabaja en local mientras tanto y despliega al final.

Contexto (revisión externa de producción, 8-dic a mediodía UTC):
- 6LY1JzAFVZsP2a2xKrtU6znQMQ5h4i7tocWdgrkZzkzF es el hot wallet de Kraken (etiqueta pública de Solscan). La portada lo lista en "Serial operators" (19 tokens, 69 wallets) y /operator/6LY1… le atribuye entidades en WIF, Bonk, JUP, TRUMP, ORCA, PYTH, RAY y en ANTx (xStock, 25 wallets, 99,93 %), que además cuenta entre las 42 bases sintéticas.
- 27HFmP7ccLadGswvQfvea4o3juLw75cPF4V6jWpHM3MX (22 tokens) parece una wallet de trading muy activa, no un operador de tokens.
- "Entities on the move" muestra seis filas y todas son −100,0 %.
- En /t/sinp3F… (UBF), Deep X-ray está en "Not available: checking…" y el PnL de la entidad es "unknown".
- 23zMzpgotJwhh7RTNZ82HnEsxhdxESgwtTLgjcnnEPd8 (qrBTC, Blip, QI, JOB, CBUCKS; 32–39 wallets enlazadas en cada uno) sí parece un operador real. Úsalo como caso de prueba junto a la familia de pump.fun (ACR, UBF, USFF, ABR, USOV, NOAF, USAR, GOTF, UOX, DOF, WOFI).

### 0. Push pendiente
Si ya pasaron las 12:53 UTC, haz push de 09d26e7 y 3c97cbc. Comprueba que el horizonte de 1 día se calculó a las 11:53 UTC; si no, recupéralo y explica por qué falló.

### 1. Hotfix de producción (primer despliegue de hoy)
- Quita de la portada "Serial operators" y "Entities on the move", y haz que /operator/* devuelva una página "under review".
- Rankings de la portada: solo tokens de la cohorte (los 30 de control nunca) y solo entidades unidas por relays o por ≥ 2 señales.
- /report: bajo el titular de 42, una línea visible con la precisión 0,78 de S1 en el motor registrado, que la cifra incluye vínculos a través de wallets de exchange y que la cifra corregida está en camino.
- Verifica el −100 % de las seis filas contra la cadena (saldo actual de cada wallet, cuentas de token cerradas) y contra top_holders de hoy. Regla general: un saldo que no se pudo leer es "unknown", nunca 0. Esto alimenta el flag de H2, que se lee mañana a las 10:53 UTC: tiene que estar verificado y con test antes.

### 2. Motor v1.1 (hoy)
Se diseña solo con propiedades de fondeadores y wallets. No consultes ninguna tabla de precios ni de resultados.
- Registro de servicios (data/services.json): etiqueta todos los fondeadores, relays y fondeadores raíz que aparezcan en ≥ 3 tokens o fondeen ≥ 20 wallets. Fuentes: etiquetas públicas (Solscan, labels de CoinGecko en top_holders, identidad de Helius si el plan lo permite) y heurística de servicio (antigüedad, nº de transacciones, fan-out global) con umbrales fijados a partir de las categorías de la auditoría.
- Un servicio nunca une wallets, en ningún salto. Las wallets que pertenecen a un exchange o emisor etiquetado son "no persona".
- S1 por fondeo directo solo fusiona si el fondeador no es servicio, las wallets fondeadas eran nuevas (ese fondeo fue su primera actividad) y los fondeos caen en una ventana de 24 h. Si no, es vínculo débil: se dibuja y no fusiona. S1 por relays queda igual.
- Wallets presentes en el top 40 de muchos tokens: etiqueta "multi-token trader". Pueden formar entidad dentro de un token si hay evidencia, pero nunca conectan tokens entre sí.
- Operador (exploratorio): tokens cuyas bases sintéticas comparten fondeadores, relays, distribuidores o wallets miembro que no sean servicios ni multi-token traders.
- Recalcula todo desde la evidencia guardada, sin llamadas nuevas, y sella cada informe con engine v1.1. Los informes v1 de T0 no se tocan.
- Reaudita v1.1 con el mismo método más una muestra manual de 30 vínculos por tipo, incluidos S2 y S3 si existen. Objetivo ≥ 0,9. Publica lo que salga.
- Nota fechada en el PREREG: qué cambia v1.1 y por qué (ejemplo de Kraken); que se definió sin consultar resultados aunque los precios de 1 día ya existían en la base de datos; que los tests confirmatorios siguen en v1; que H1–H3 se publicarán también con v1.1 como robustez; que la robustez por familia registrada queda como está; y que la agrupación por operador es exploratoria.

### 3. Producto sobre v1.1
- /t/{mint}, rankings, portada y /operator usan v1.1 y lo indican. /report muestra v1 (registrado) y v1.1 lado a lado: bases sintéticas, linked share, tabla por launchpad y grupo de control. El titular usa v1.1 y cita la cifra de v1.
- "Serial operators" vuelve solo con operadores v1.1, cada uno con su evidencia (relays, horas, wallets compartidas) y enlaces a Solscan.
- Deep X-ray funcionando y precalculado para todas las bases sintéticas v1.1: nunca "checking…" en una página en caché. Comprueba el plan de Helius con un endpoint solo de pago (funded-by devuelve 403 en el gratuito). De pago: muestra de 100 wallets. Gratuito: 60 wallets y solo las 30 bases más grandes.
- Señales de CoinGecko: dime cuántos vínculos de los 250 salen de S1, S2, S3 y S4. Prueba S2 y S3 sobre UBF 6Yn92E… y sinp3F…. Si las wallets no tienen compras en DEX según include_pnl_details, enséñalo como evidencia ("no DEX buys recorded: tokens arrived by transfer") y busca el remitente con wallet transfers. Si el endpoint no lo ve, dilo en /method.
- En /t/{mint}: desglose de cobertura (trazada / desconocida / servicio / no persona), versión del motor y una nota que explique por qué el top-10 de CoinGecko (0,6 %) y el naive (0,5 %) difieren.
- /method: precisión por tipo de vínculo de v1 y v1.1, cómo se midió, registro de servicios y definiciones de linked wallet share, base sintética, Deep X-ray y operador.

Informe final en español: precisión de v1.1 por tipo de vínculo, bases sintéticas v1 frente a v1.1 (cuáles cayeron y por qué), nº de operadores v1.1 y tokens que cubren, vínculos por señal, resultado de la verificación del −100 %, créditos de Helius y llamadas de CoinGecko.

## Addendum 8-dic (2)

## 1. Decisión sobre v1.2: sí, con esta regla, y congelado después
- Regla: una señal solo fusiona wallets por sí sola si su precisión auditada es ≥ 0,9. Hoy eso es S1 (relays, y directo con wallets nuevas en 24 h). S2 y S3 solas pasan a vínculo débil: se dibujan y no fusionan. S3 nunca cuenta si alguna de las wallets es multi-token trader.
- Dos señales independientes: audita 30 vínculos que fusionen sin S1. Si dan ≥ 0,9 siguen fusionando; si no, tampoco fusionan. S3 y S4 no cuentan como independientes entre sí.
- Recalcula desde la evidencia guardada. v1.2 es el motor del producto y el último: no se cambia ninguna regla más hasta después de la entrega.
- Nota en el PREREG con la verdad completa: v1.2 se definió el 8-dic cuando la tabla de resultados a 1 día ya estaba publicada en /report; la regla sale solo de la auditoría de precisión de enlaces; los tests confirmatorios siguen en v1; v1.1 y v1.2 se publican como robustez, cada una con su fecha y lo que se conocía al definirla.

## 2. Plan de análisis exploratorio (commit hoy, antes del horizonte de 3 días)
docs/EXPLORATORY.md, fechado, declarando que se escribe después de ver los resultados a 1 día (muertes Q1 34/50 frente a Q5 7/50, en sentido contrario a H1) y antes de los de 3, 5 y 7 días. Todo se publicará marcado como exploratorio, salga lo que salga:
- E1. Muertes a 7 días por decil de naive top-10.
- E2. Flag "uniform balances": ≥ 20 de las wallets de persona del top 40 con saldos dentro de ±1 % del saldo modal. Sale solo de top_holders de CoinGecko en T0, sin RPC. Muertes y retorno a 7 días con y sin flag.
- E3. Proporción de wallets del top 40 sin compras en DEX según include_pnl_details, y muertes a 7 días por tercil.
- E4. Supervivencia de las bases sintéticas con v1.2.
Fija hoy umbrales y tests. No añadas análisis después.
H1, H2 y H3 se publican tal como están registradas aunque fallen, arriba y con el mismo tamaño que lo exploratorio.

## 3. Ficha de token
- Bloque "Since this scan" justo debajo de checker / X-Ray, con datos de los snapshots diarios y sin llamadas nuevas: precio, liquidez y holders en el escaneo y ahora, y qué hizo cada entidad con su saldo. Caso real: sinp3F… pasó de 0,291 $ a 0,00000143 $ y de 2.011 a 52 holders en un día, y la cabecera sigue mostrando FDV 283 M$.
- La barra de mercado enseña el valor actual y, al lado, el del escaneo con su fecha absoluta. Nada de "27 h ago" sin fecha.
- Clasifica cada salida de entidad con wallet trades y wallet transfers de CoinGecko: vendido en DEX, transferido a otras wallets (¿fondeadas por los mismos relays?) o liquidez retirada. "Entities on the move" vuelve a la portada con esa clasificación. No digas "sold" si fue una transferencia.
- Jerarquía: en una base sintética, el número grande es "39 of 39 top wallets: one entity" y el linked wallet share. "+1.4 pts" pasa a secundario.
- Fuera los "unknown" en cadena. Si CoinGecko no registra compras, la ficha de la entidad lo dice en una sola frase y oculta las filas de PnL y overhang. En la tabla de holders, "no DEX buys" en vez de "unknown".
- Evidencia nueva de CoinGecko en la ficha: saldos idénticos (E2) y "token sender = SOL relay" cuando coincidan, presentadas como corroboración de S1 con datos de CoinGecko.
- Enlace al operador cuando el token pertenezca a uno. Leyenda de "synthetic".

## 4. Portada
- Primera pantalla: titular, buscador y un ejemplo real en vivo con el contraste checker / X-Ray / qué pasó después, más la cifra del estudio. Hoy solo hay titular y una línea pequeña.
- Un solo ranking con pestañas en vez de dos listas casi iguales. Nombre y ticker sin repetir cuando son iguales.
- Tipografía más grande y más contraste en el texto secundario.

## 5. /report
- Todas las cifras llevan su motor. Hoy el titular dice 41 (v1.1) y la tarjeta de debajo 42 sin decir que es v1.
- Sección propia del grupo de control: qué son sus grupos enlazados (custodia, tesorerías, exchanges sin etiquetar) y revisión manual de los 2 controles marcados como sintéticos y de PRIZE. Si son wallets de exchange o del emisor, van al registro de servicios y se explica.
- Tabla final prevista: filas H1–H3, columnas motor registrado / v1.2, y debajo el bloque exploratorio.

## 6. Helius
El plan es gratuito y esta key la comparten mis bots. Calcula cuántos créditos gastará holder-xray hasta el 22-dic con el precálculo de Deep X-ray y baja HELIUS_DAILY_CREDIT_CAP a lo necesario para no pasar de 350.000 en total en diciembre. Prioriza el Deep X-ray de sinp3F… y 6Yn92E….

## 7. Verificación antes de publicar en X
Confirma con CoinGecko el estado actual de sinp3FLUBfTbB95YbpErcaWMhseckaaP9Z2LYjxpump (precio, liquidez, holders) y la hora de fondeo de sus 39 wallets (primera y última). Dame esas cifras en el informe.

Informe final en español, con capturas de Playwright de /, /t/sinp3F… y /report a 1440 px y a 390 px guardadas en docs/screens/. Incluye: bases sintéticas y nº de entidades con v1.1 frente a v1.2, precisión de los vínculos de dos señales, resultado de la revisión de los controles, cifras verificadas de sinp3F… y consumo.

## Addendum 9-dic

Lee docs/SPEC.md y docs/PROGRESS.md y añade este prompt a SPEC.md como "Addendum 9-dic". El motor v1.2 está congelado: nada de este addendum cambia reglas de enlace. Despliega fuera de 10:53–12:53 UTC.

## 1. Corrección del grupo de control (la instrucción anterior era un error)
Las 5 direcciones de PRIZE y OZA entraron en data/services.json como "issuer allocation" por inferencia y solo en el control. Eso limpia el control a mano y no se aplicó a la cohorte.
- Regla del registro: una dirección solo cambia el resultado del motor si tiene etiqueta pública con fuente (URL guardada) o un criterio objetivo en cadena (cuenta de programa, pool, regla de alta actividad). Lo inferido queda como anotación visible ("issuer-like allocation pattern, inferred") y no cambia nada.
- Quita el efecto de esas 5 direcciones, recalcula el control con v1.2 y corrige /report: el control muestra las bases sintéticas que salgan (PRIZE), con el texto de la revisión manual como explicación.
- Revisa si hay más entradas inferidas en el registro. Si las hay, mismo trato, y dime cuáles afectaban a la cohorte.
- Nota fechada en AUDIT-v1.2.md y en el PREREG.

## 2. Antes de publicar en X (hoy)
- Imagen Open Graph de /t/{mint}: en una base sintética enseña "2,022 holders · top 10 0.6%" frente a "39 of 39 top wallets: one entity" y, si existe, qué pasó después. Hoy enseña "0.5% → 1.9%, +1.4 pts". Tarjetas equivalentes para la portada y /report.
- /report tarda varios segundos en responder: calcula una vez por tick y sirve el resultado cacheado. Objetivo < 1 s.
- Dominio: si está libre, cambia el dominio de Railway a holder-xray.up.railway.app y actualiza README, PREREG, enlaces internos y OG. Si no está libre, déjalo como está.

## 3. Producto
- Deep X-ray: dame la tabla de los precalculados (token, holders en cadena, muestra, trazadas, vinculadas, estimación con intervalo, vivo o muerto). En un token que colapsó después del escaneo, la sección lo dice y no presenta la estimación como si describiera la base original. Elige el mejor ejemplo vivo para la demo.
- Tokens de la cohorte: la ficha enseña por defecto el escaneo base de T0, con un selector "baseline / latest". Un rescan se guarda aparte, nunca sustituye la vista base, y está limitado por IP.
- Presupuesto de Helius: los escaneos que pide un visitante tienen prioridad sobre los trabajos de fondo; reserva al menos 6.000 créditos diarios para ellos. Si el presupuesto se agota, la ficha lo dice ("funding trace paused: daily RPC budget reached") y nunca presenta el resultado como "sin vínculos".
- /bags: botón "Connect wallet" con selector de wallets de Solana (hoy pone "Connect MetaMask"), un botón "Try an example wallet" que cargue un resultado real sin conectar nada, y una frase que explique qué se obtiene.
- Barra de mercado de /t/{mint}: el volumen 24 h muestra el valor del escaneo como si fuera el actual.

## 4. F3 empieza hoy
- README en inglés con todo lo del SPEC: hallazgo, enlaces, 2–4 capturas, setup de un comando, .env.example, secciones "How Coingecko API is used" (tabla endpoint → para qué: top_holders con PnL, wallet transfers, wallet trades, wallet balances, megafilter, OHLCV, holders_chart) y "How Solana is used", metodología, precisión auditada por señal, versiones del motor, limitaciones y la nota de que se construyó desde el 7-dic con Claude Code.
- Prueba del juez: clon limpio en una carpeta temporal, seguir el README al pie de la letra con solo COINGECKO_API_KEY y anotar cada tropiezo.
- docs/VALIDATION.md: resumen de las tres auditorías con cifras y casos (Kraken, bots sniper, PRIZE y OZA), más ≥ 12 tokens revisados a mano.
- e2e con Playwright contra producción, Lighthouse ≥ 90 en /t/{mint}, cero errores de consola, y capturas a 390 px de /, /t/{mint}, /report y /bags.
- Vídeo demo ≤ 2:50 con Playwright y subtítulos incrustados, montado como plantilla que se regenera con un comando cuando lleguen las cifras del día 14. Guion:
  0:00 "2,022 holders, top-10 0.6%, $283M FDV: every holder checker says well distributed."
  0:15 X-Ray: 39 de 39 wallets fondeadas en 75 segundos por relays de una wallet; ninguna compró. Grafo de la entidad y evidencia.
  0:40 Dos días después: FDV por debajo de 2.000 $, unos 50 holders.
  0:55 El estudio: cohorte de 250 prerregistrada, bases sintéticas, resultados a 7 días de H1–H3 tal como salgan y el bloque exploratorio (muertes por decil de top-10).
  1:35 Recorrido: buscar un token vivo, checker frente a X-Ray, evidencia, since this scan, operadores, /bags.
  2:05 Cómo se usan CoinGecko y Solana.
  2:30 Rigor: precisión auditada, motores, límites. Cierre con el titular.
- SUBMISSION.md con título, descripción, track, URL, repo y los borradores de posts.

Informe final en español: efecto de la corrección del control, URL final, captura de la tarjeta OG nueva, tabla de Deep X-ray, resultado de la prueba del juez y consumo.

## Addendum 9-dic (vídeo y hilo)

El motor sigue congelado. Despliega solo fuera de 10:53–12:53 UTC. No contrates nada de pago. Todas las cifras del vídeo y de la web salen de la base de datos al generar: las de este prompt son orientativas y ninguna se inventa.

### 0. Comprobación
Comprueba en producción que los jobs diarios se han ejecutado (snapshots del 9-dic y lectura de H2 del 9-dic 10:53 UTC). Arréglalo si falló.

### 1. Documentación (hilo publicado)
- SUBMISSION.md: añade bajo "Repo" la línea "- **X thread (build in public):** https://x.com/rmendezz__/status/2130707379432153373" y borra la sección "Post drafts for X".
- README.md: añade "· **X thread:** https://x.com/rmendezz__/status/2130707379432153373" a la línea de enlaces de arriba y pon docs/screens/og-token-sinp3F.png como imagen de cabecera, justo debajo de esa línea.
- docs/PROGRESS.md: anota "9-dic: hilo publicado en X" con el enlace.

### 2. Vídeo v2 (prioridad)
Revisión externa del vídeo actual, fotograma a fotograma: no tiene audio, es una grabación de la web con letra muy pequeña, casi todo son planos fijos de 6–10 s sobre tablas densas y el arranque no engancha. Rehaz la plantilla de `npm run video`.

Forma
- Narración en inglés mezclada en el mp4, generada desde el guion con un TTS local y gratuito cuya licencia permita uso público (por ejemplo Kokoro-82M; si no, Piper), con la voz más natural disponible. Comprueba la licencia y dímela en el informe.
- Subtítulos quemados y sincronizados con la voz. Sin música.
- Deja una carpeta video/voice/ para sustituir la voz por una grabación mía, segmento a segmento.
- Tamaño: ningún texto por debajo de unos 28 px a 1080p. Graba la web con viewport estrecho y deviceScaleFactor alto, y haz zoom al bloque del que se habla, con resaltado y cursor visible.
- Ritmo: ningún plano fijo de más de 5 s. Duración total ≤ 2:45.
- Tarjetas a pantalla completa con el diseño de la web, tipografía grande y animación (líneas que aparecen, contadores).
- En las escenas 2 y 4, mantén en pantalla la nota "probable common control, not identity".

Guion base (ajusta las cifras a los datos; lo que va entre corchetes depende del momento de generar)
1. 0:00 Tarjeta de apertura. "On December 7th, a Solana token had 2,022 holders, a top ten holding 0.6 percent, and a 283 million dollar valuation. Every holder checker called it well distributed."
2. 0:12 Ficha real de UBF, con el grafo dibujándose radio a radio. "Holder X-Ray looked at who funded those wallets. The 39 largest holders all got their first SOL within 75 seconds, each through its own relay, from one wallet. CoinGecko shows no DEX buy for any of them: each received its tokens by transfer."
3. 0:30 Tarjeta. "37 hours later, the valuation was 1,532 dollars. Wallets aren't people."
4. 0:38 Demo real con un token vivo: pegar el mint en el buscador, ficha, entidad, evidencia con sus transacciones y Deep X-ray. "Paste any Solana token. X-Ray pulls the top holders and their trades from the CoinGecko API, then traces each wallet's first funding on Solana. Wallets that share a funder become one entity, and every link shows its evidence. This token is still trading: a checker sees [0.8 percent] in the top ten. X-Ray sees [39 of 39] top wallets in one entity, and estimates that [94 to 100 percent] of the smaller holders share a funder too."
   Token: el sintético vivo con más liquidez en el momento de generar (hoy USOV FBZjKf…).
5. 1:20 Estudio: tarjeta de titular y un gráfico de barras grande (no una tabla). "Is this rare? On December 7th I froze 250 new launchpad tokens and pre-registered three hypotheses before any outcome existed. In 30 of them, one entity holds 20 or more of the 40 largest wallets. [Una frase por resultado a 7 días: H1–H3 con su veredicto y el bloque exploratorio, dicho tal como salga.]"
   En pantalla: "engine v1.2 · registered engine v1: 42". Hasta el 14-dic esta escena usa los datos de 1 día, rotulados "1-day, preliminary".
6. 2:00 Tarjeta de datos, la actual pero más grande. "CoinGecko's on-chain API does the heavy lifting: top holders with profit and loss, wallet transfers, trades and balances, the megafilter that defined the cohort, and price and holder history for the outcomes. Solana RPC adds first-funder tracing and the full holder list."
7. 2:20 Una sola tarjeta de rigor. "Links were audited by hand: relay funding, 30 of 30. Signals that failed the audit are shown but never merge wallets on their own."
8. 2:32 Cierre: titular, URL, repo, "Data by Coingecko API" y @rmendezz__. "Holder X-Ray. Open source, live now. Wallets aren't people."

Entrega
- El guion vive en un único archivo con marcadores para las cifras, de modo que el 14-dic `npm run video` regenere el vídeo con los resultados a 7 días.
- Teaser para X: video/out/teaser.mp4, 20–30 s, 1080×1080, sin voz y con texto grande, con las escenas 1, 2 y 3.
- GIF de 6–8 s (≤ 5 MB) de la escena 2 en docs/screens/reveal.gif, añadido a la sección "Screens" del README.
- Deja video/out/holder-xray-demo.mp4, video/out/teaser.mp4 y 6 fotogramas clave en video/out/frames/. No subas los mp4 al repo.

### 3. Producto
- Deep X-ray: súbelo al bloque "What X-Ray sees" cuando exista ("Beyond the top 40: an estimated 94–100% of 2,729 smaller holders share a first funder") y añádelo a la tarjeta OG de esos tokens y a "The finding" del README.
- Portada: debajo del ejemplo de UBF, una segunda fila "Still live" con el mejor token vivo (hoy USOV FBZjKf…) y su Deep X-ray.
- /bags: el ejemplo actual lista posiciones de 0 $ con "+0.0 pts". Usa una wallet de ejemplo con posiciones de valor en tokens escaneados, y muestra por token el linked wallet share y la etiqueta synthetic, ordenado por valor.
- /report: prepara la sección de resultados finales que se rellenará sola el 14-dic a las 11:53 UTC: un veredicto en una frase por hipótesis (supported / not supported, con su p ajustada), el bloque exploratorio con un gráfico de barras por decil y una frase resumen que alimente también la portada y la tarjeta OG. Pruébala en local con los datos de 1 día marcados como "dry run", sin publicarla.
- README: enlace directo al vídeo arriba (marcador hasta el día 14) y `engines` relajado si el proyecto funciona con Node 20 y 22.

Informe final en español: duración del vídeo, voz usada y su licencia, qué cambió en producción y qué queda para el día 14.

## Addendum 10-dic

El motor sigue congelado. Despliega solo fuera de 10:53–12:53 UTC. Haz primero el bloque 1 y despliégalo antes de las 10:53 UTC del 10-dic si es posible.

### 1. Estudio: dos aclaraciones antes de los resultados (prioridad)
Contexto: revisión externa de /report y de video/out/facts.json.

1.1 Empates en los grupos por cuantiles
En la tabla "by quintile of hidden concentration", Q1 y Q2 tienen el mismo rango (0.00–0.00): 115 de los 250 tokens tienen concentración oculta 0, así que el reparto de esos empates entre Q1, Q2 y Q3 depende del orden de la lista y no del dato. Las cifras "34/50" y "19/50" son arbitrarias, y el test de Fisher de H1 (quintil superior contra inferior) también lo sería.
- Averigua y anota con qué criterio se ordenan hoy los empates.
- Regla para todos los grupos por cuantiles (quintiles de H1, deciles de E1, terciles de E3): los cortes se calculan sobre los valores y un empate nunca se parte. Todos los tokens con el mismo valor van al mismo grupo, aunque los grupos queden de distinto tamaño.
- H1, Fisher: grupo inferior = todos los tokens con valor ≤ percentil 20 (hoy, los 115 con 0); grupo superior = valores > percentil 80. Spearman no cambia; comprueba que ya trata los empates con rangos medios.
- /report: la tabla y los gráficos usan los grupos nuevos, con su N. Debajo, una nota con el reparto antiguo (34/50, 19/50…) y por qué se sustituye.
- PREREG.md y EXPLORATORY.md: aclaración con fecha y hora UTC que diga qué se sabía al escribirla (resultados de 1 día públicos; di si los de 3 días existían ya) y que no cambian hipótesis, métricas ni umbrales.
- Corrige cualquier frase de la web, del README y del vídeo que cite "34 of 50" o "Q1 34/50".
- Añade a los tests de estadística un caso con empates.

1.2 Veredictos
En tu informe dices que "H1 se decide por su Spearman primario" y que "H3 se apoya si lo hace cualquiera de sus dos tests".
- Si esa regla estaba escrita en PREREG.md antes de T0, cítame la línea y déjala.
- Si no estaba, quítala: /report, la portada, la tarjeta OG y el vídeo dan el resultado de cada uno de los 5 tests registrados, con su p ajustada por Holm, y no un veredicto único por hipótesis. Frase resumen: cuántos de los 5 tests resultan significativos y cuáles. Anótalo en PREREG.md con fecha.

### 2. Vídeo v2.1
Revisión externa del v2 (2:24): la estructura, el ritmo y el diseño están bien. Corrige esto y regenera holder-xray-demo.mp4, teaser.mp4 y reveal.gif.

2.1 La voz lee mal las cifras (grave)
Con phonemizer + espeak-ng y preserve_punctuation, "2,022" sale "tˈuː,zˈiəɹoʊ twˈɛnti tˈuː" (two, zero twenty-two), "1,532" sale "one, five hundred thirty-two" y "0.6 percent" sale "zero. six percent".
- En el campo `say`, escribe todas las cifras en palabras con un normalizador propio: miles, decimales ("zero point six"), porcentajes, ordinales, dinero y expresiones como "34 of 50".
- Añade una comprobación que falle si a la voz le llega algún dígito.
- Vuelca los fonemas de cada segmento en video/out/voice/phonemes.txt.
- El texto de los subtítulos no cambia (sigue con cifras).

2.2 Arranque
- Los primeros 3–4 s están casi vacíos y el primer fotograma es negro con un rótulo. "2,022 holders" tiene que verse desde el fotograma 0.
- En 1:10–1:12 pasa lo mismo: pon "Is this rare?" en grande.
- Genera video/out/thumbnail.png (1280×720) con la tarjeta de apertura completa.

2.3 Escena 4
Se enseñan dos veces el panel del checker y el de X-Ray. En la primera pasada ("X-Ray pulls the top holders and their trades from the CoinGecko API, then traces each wallet's first funding on Solana") enseña la tabla Holders, con zoom y resaltado en las columnas de CoinGecko (Avg entry, Buys/Sells con "no DEX buys") y en "First SOL from".

2.4 Subtítulos
En las escenas de web el texto de la página asoma por detrás de los subtítulos. Reserva una franja inferior opaca.

2.5 Tarjeta de rigor
El rótulo "EVERY LINK TYPE AUDITED BY HAND" no es exacto, porque S4 no está auditada. Pon "MERGING LINKS AUDITED BY HAND · 30 PER TYPE".

2.6 Escena 5
- Gráfico y frase de H1 con los grupos del punto 1.1.
- El gráfico principal pasa a ser el de H3: muertes con base sintética frente al resto (motor registrado v1), con la cifra de v1.2 al lado rotulada como exploratoria. El de deciles queda como segundo gráfico. Se dice tal como salga.
- Resultado por test registrado, según el punto 1.2.

2.7 Fuentes
Cárgalas en local, sin Google Fonts, para que el render no dependa de la red.

Informe final en español: criterio con el que se ordenaban los empates, tabla nueva de 1 día por grupos, qué decía PREREG.md sobre los veredictos, fonemas de las frases con cifras y duración del vídeo.

## Addendum 11-dic

Lee docs/SPEC.md y docs/PROGRESS.md y añade este prompt a SPEC.md como "Addendum 11-dic". El motor y los tests registrados siguen congelados. Despliega solo fuera de 10:53–12:53 UTC. Las cifras de la web y del vídeo salen de la base de datos; las de este prompt son orientativas.

### 0. Fallo: /report no enseña los resultados a 3 días (prioridad)
Comprobado el 11-dic a las 06:30 UTC desde fuera:
- Log de Railway: "2026-12-10T12:02:51Z outcomes h3: 280 rows", y "study caches recomputed" cada hora desde entonces.
- /api/study/results: el horizonte h=3 tiene ready: true y datos (grupos G1 76/115, G3 17/35, G4 22/50, G5 15/50; sintéticas 33/42 frente a 97/208).
- /report: "3 days — Available after 2026-12-10 11:53 UTC" y guiones en la columna "3 d" de E1–E4, aunque la línea "Daily snapshots" ya incluye el 2026-12-11.
Haz esto:
- Encuentra la causa y corrígela.
- Test de regresión: todo horizonte con ready: true en la API se pinta en /report (tabla por grupos y columnas de E1–E4). Añádelo también al e2e de producción.
- Ensayo general del 14-dic en local, con una copia de la base de datos de producción y el reloj puesto después del 2026-12-14 11:53 UTC, usando los resultados a 3 días como si fueran los de 7 con el rótulo "DRY RUN". Debe cubrir la sección de resultados finales de /report (los 5 tests con su p de Holm y la versión de H1b sin partir empates), la frase resumen en portada y tarjeta OG, la API y la escena 5 de `npm run video`. Nada del ensayo se despliega ni se guarda como resultado. Dime qué falló y qué corregiste.
- Aviso: si un horizonte ha vencido hace más de 30 minutos y la página no lo pinta, escribe una línea de error en el log.

### 1. Vídeo final
1.1 Ancla fija de UBF
La escena 3 y el teaser dicen ahora "61 hours later… 2,040 dollars" porque leen el último snapshot. Fíjalos al snapshot del 2026-12-09 00:09 UTC, el mismo del hilo publicado: "37 hours later, the valuation was 1,532 dollars", 2,022 → 52 holders. La web puede seguir enseñando el dato del día.

1.2 Escena nueva tras la 3: el segundo caso
Token: USOV, FBZjKfyDuWRBHqfq93w3WmCAvJGJCkPnueQ8Vtgppump. Datos de los snapshots guardados: escaneado el 7-dic con FDV $98.9M; el 9-dic la portada lo enseñaba como "Still live" con FDV $141.6M (despliegue b4b2126, 17:13 UTC); 10-dic $173.1M; 11-dic $2.51M.
- Imagen: el gráfico de precio de su ficha dibujándose, con una marca en el 9-dic ("shown on the home page as still live"), y después el bloque "Since this scan".
- Voz: "It happened again. On December ninth, this site's home page showed a second token as still live, at a hundred forty-one million dollars. Two days later it was down ninety-eight percent."
- La demo de la escena 4 sigue con el token vivo que toque por la regla (hoy ABR).

1.3 Escena 5, versión final a 7 días
La actual encadena cuatro frases de fracciones y no se sigue. Voz en porcentajes redondeados y con estas frases fijas (elige la variante según el dato; no añadas otras):
- a. "Is this rare? On December seventh I froze 250 new launchpad tokens and pre-registered five tests before any outcome existed."
- b. "The registered engine flagged {N} of them: one entity holding twenty or more of the forty largest wallets."
- c. "Seven days later, {A} percent of the flagged tokens were dead, against {B} percent of the rest."
- d. Si H3a es significativa tras Holm: "That is a registered test, and it holds." Si no: "In the registered test, that difference is not significant."
- e. Si ningún test de H1 es significativo y mueren más los de concentración oculta 0 que el grupo superior: "My first hypothesis failed: tokens with more hidden concentration did not die more. They died less." Si ninguno es significativo sin esa inversión: "My first hypothesis was not confirmed." Si alguno lo es: "My first hypothesis held: more hidden concentration, more deaths."
- f. Solo si en E1 muere más el décimo menos concentrado que el más concentrado: "One exploratory finding: by plain top-ten share, the tokens that looked best distributed died most."
- g. "{K} of the five registered tests reached significance. Every result is on the site, as registered."
En pantalla:
- La tarjeta de la escena enseña primero el número del motor registrado ("42 / 250 · product engine v1.2: 30").
- Gráfico de H3 en porcentaje (v1 registrado; v1.2 al lado como exploratorio), gráfico de H1 por grupos y tabla de los 5 tests con su p.
- El gráfico de deciles solo si se dice la frase f.
Hasta el 14-dic la escena usa el último horizonte disponible con el rótulo "{h}-day, preliminary", y las frases d, e y g se sustituyen por "The registered tests run at seven days, on December fourteenth."

1.4 Miniatura
No la tarjeta de apertura, sino el contraste: "2,022 holders · top 10: 0.6%" en gris frente a "39 of 39 top wallets: one entity" en naranja, con el grafo.

1.5 Arregla la décima fila cortada de la tabla Holders. Duración total ≤ 2:55.

### 2. Producto
2.1 Portada, fila "Still live": añade debajo el historial de los tokens que esa fila ha enseñado, reconstruido con la misma regla sobre los snapshots diarios. Para cada uno: desde qué día se mostró, FDV de ese día y FDV actual. Hoy: USOV (9–10 dic, $141.6M) → $2.51M.
2.2 Portada y tarjeta OG: una frase con el último horizonte disponible del estudio, rotulada como preliminar: "Of the {N} tokens flagged on 7 Dec (registered engine), {X} were dead after {h} days ({A}%), against {Y} of {M} of the rest ({B}%). Registered tests at 7 days." El 14-dic la sustituye la frase resumen final.
2.3 README, "The finding": añade el caso USOV con sus fechas y cifras.

Informe final en español: causa del fallo de /report, resultado del ensayo general, duración del vídeo y qué queda para el 14-dic.

## Addendum 11-dic (b)

La interrupción fue accidental. Sigue con el Addendum 11-dic donde lo dejaste y añade lo siguiente a docs/SPEC.md como "Addendum 11-dic (b)". Despliega solo fuera de 10:53–12:53 UTC.

### A. Ensayo general: separado de los entregables (prioridad)
Comprobado desde fuera a las 07:15 UTC:
- video/out/facts.json tiene base "http://127.0.0.1:3100", study.final true y los datos de 3 días en el hueco de 7.
- video/out/subs.srt dice "Seven days later, 79% of the flagged tokens were dead… Two of the five registered tests reached significance."
- video/out/timeline.json no contiene "DRY RUN" y la tarjeta de cierre lleva "127.0.0.1:3100".
- video/out/video-only.mp4 es de las 07:00 UTC. holder-xray-demo.mp4 y teaser.mp4 siguen siendo los del 10-dic.
Haz esto:
1. El servidor del ensayo expone dryRun: true en /api/study/results. Con dryRun, /report, la frase de portada, la tarjeta OG y todos los fotogramas del vídeo llevan la marca "DRY RUN · NOT REAL RESULTS".
2. Los interruptores del ensayo no funcionan en producción: en el contenedor de Railway se ignoran y escriben una línea de error en el log. Test.
3. El servidor del ensayo arranca con los jobs apagados: solo lee la copia de la base de datos, sin peticiones a CoinGecko ni a Solana RPC. Dime cuántas peticiones externas ha hecho hasta ahora.
4. `npm run video` con el interruptor de ensayo escribe en video/out-dryrun/ (en .gitignore). Sin él, falla si la base no es https://holder-xray.up.railway.app, si la API devuelve dryRun, o si study.final es true antes de due7 según el reloj real.
5. La tarjeta de cierre enseña siempre holder-xray.up.railway.app.
6. Ensayo de la transición, con el servidor compilado (next start) y en un solo proceso: /report servido antes del vencimiento; después vence el horizonte y entra el outcome; /report lo pinta tras el recálculo sin reiniciar. Es el caso que falló el 10-dic.
7. Termina el ensayo completo (web local, API, tarjeta OG y vídeo) y apunta qué falló y qué corregiste.
8. Al acabar: para el servidor del puerto 3100 (solo el proceso que arrancaste tú) y comprueba que ni la copia de la base de datos de producción ni ningún fichero del ensayo están en git (git status y los commits de hoy).
9. Dime qué comandos ejecutaste por SSH en el contenedor de producción entre las 06:36 y las 06:42 UTC y confirma que fueron solo de lectura.

### B. Vídeo real (después del ensayo)
1. `npm run video` contra producción, a video/out/. Al terminar no puede quedar en video/out/ ningún fichero del ensayo.
2. En el informe: base, study.final y latestH de facts.json; el texto de subs.srt de la escena 5; duración.
3. Subtítulos: el mismo formato de cifras en todo el vídeo, con símbolos ("0.6%", "$283 million", "$1,532", "94–100%"). No cortes una línea tras "a", "the", "of" o "to".
4. Gráfico de H3: debajo, en una línea, la definición literal de "death" de /report.
5. Duración ≤ 2:55. Deja los mp4 en video/out/, no los subas al repo.

### C. Producto
1. Portada, frase preliminar: el titular dice "30 of 250" (v1.2) y la frase "42" (v1) sin explicar la diferencia. Texto nuevo: "Of the {N} tokens the registered engine (v1) flagged on 7 Dec, {X} were dead after {h} days ({A}%), against {Y} of {M} of the rest ({B}%). Product engine (v1.2): {X2} of {N2} ({A2}%), against {Y2} of {M2} ({B2}%). Registered tests at 7 days." La palabra "dead" enlaza a su definición en /report.
2. /report: tabla descriptiva "Deaths with and without a synthetic holder base · engine v1 (registered)" por horizonte (1 d, 3 d, 5 d, 7 d), junto a la tabla por grupos, con la nota de que los tests son a 7 días. Hoy la portada da 33/42 y 97/208 y /report no los enseña.
3. /report, junto a "Nothing is computed early": nota fechada el 11-dic que diga que la publicación se ensayó en local con los outcomes de 3 días en el hueco de 7, que nada de ese ensayo se publica y que motor, tests y umbrales estaban congelados antes.
4. Frase final del 14-dic en portada y tarjeta OG, en lugar de "2 of 5 registered tests significant after Holm correction: H3a…":
   - Si H3a es significativa: "Registered result, 7 days: {X} of the {N} flagged tokens were dead ({A}%), against {Y} of {M} of the rest ({B}%). Fisher exact, Holm p {p}. {K} of 5 registered tests significant."
   - Si no: "Registered result, 7 days: {X} of the {N} flagged tokens were dead ({A}%), against {Y} of {M} of the rest ({B}%). Not significant after Holm (p = {p}). {K} of 5 registered tests significant."
   Inclúyela en el ensayo.
5. e2e en producción después de desplegar.

Informe final en español: resultado del ensayo (incluida la transición), respuestas de A.3 y A.9, comprobaciones de B.2 y qué queda para el 14-dic.

## Addendum 11-dic (c)

El motor y los tests registrados siguen congelados. Despliega solo fuera de 10:53–12:53 UTC. Revisados desde fuera producción (commit 98accd2) y el vídeo de las 08:13 UTC: lo del (b) está bien. Queda esto.

### 1. Vídeo
1.1 Pronunciación (voice/phonemes.txt):
- s3b-b: "still live" sale como el verbo ("stˈɪl lˈɪv"). Debe sonar "lˈaɪv", como en s8-b.
- s4-e: "estimates" sale como el nombre ("ˈɛstᵻməts"). Es verbo: "ˈɛstᵻmˌeɪts".
- Añade al build una lista de homógrafos (live, estimate(s), read, lead, close, record, present, separate, use) y falla si alguno llega al TTS sin pronunciación fijada en script.mjs.

1.2 Escena 3b (USOV):
- Al final de la línea del gráfico, la etiqueta "11 Dec · FDV $2.51M · −98%", que aparece con la frase "Two days later…".
- Quita el plano de 2 s de la ficha ("Since this scan"): enseña "−97%" (desde el escaneo) mientras la voz dice 98% (desde el 9-dic). El gráfico se queda hasta el final de la escena.
- Fija la escena al snapshot del 2026-12-11, igual que el ancla de UBF.

1.3 Escena 5, variante preliminar: el gráfico de H1 dura 1,9 s y la tabla de tests 1,9 s. Quita el gráfico de H1 de esa variante y deja la tabla durante toda la frase "The registered tests run at seven days…". La variante final no cambia.

1.4 Escena 6 ("Under the hood"): media pantalla vacía durante 12 s y nombres genéricos. Enseña las rutas reales (abreviadas, las del README) en el orden de la voz, cada una con su uso, y el número real de endpoints de CoinGecko que usa el código:
- tokens/{mint}/top_holders (PnL) · who bought, at what cost
- wallets/{wallet}/transfers · how tokens arrived and left
- wallets/{wallet}/trades, /balances · DEX buys and sells
- pools/megafilter · defined the cohort
- tokens/{mint}/ohlcv, /holders_chart · the outcomes
- Solana RPC: getTransactionsForAddress · first SOL funder, through relays; getProgramAccounts · every holder on chain
La voz no cambia.

1.5 Escena 4 sin token vivo. Hoy liveCandidates solo tiene ABR.
- Dime qué tokens con base sintética (v1.2) siguen operando, con su liquidez, y cuáles tienen Deep X-ray.
- Lanza Deep X-ray en los dos con más liquidez que no lo tengan, si cabe en el presupuesto de RPC de hoy sin acercarse al tope.
- Un Deep X-ray lanzado hoy solo cuenta para la fila "Still live" desde hoy: "Earlier in this row" no puede cambiar hacia atrás. Test.
- Si ningún token cumple la regla: la portada enseña solo el historial, sin fila "Still live", y la escena 4 usa el último token que mostró la fila con la voz en pasado: "On December seventh, a checker saw {x} percent in the top ten. X-Ray saw {k} of {n} top wallets in one entity, and estimated that {lo} to {hi} percent of the smaller holders shared a funder too." Pruébalo en el ensayo.

1.6 Corte para X: en la misma ejecución, video/out/x-cut.mp4 con las escenas 1–5 y el cierre, sin las escenas 6 y 7, ≤ 2:18 en las dos variantes (X sin Premium admite 2:20).

1.7 Regenera vídeo, teaser, miniatura y corte. Vídeo completo ≤ 2:55 en las dos variantes (la final, con VIDEO_DRY_RUN=1).

### 2. Tarjeta OG de la portada
La frase preliminar ocupa tres líneas de letra pequeña y no se lee al tamaño de una tarjeta de X. La frase larga se queda en la portada; en la tarjeta:
- "Wallets aren't people."
- "Launchpad tokens where one entity holds 20+ of the 40 largest wallets:"
- Dos cifras grandes: "{A}%" en naranja con "dead after {h} days" y "{B}%" en gris con "of the rest".
- Línea pequeña: "{N} of 250 tokens flagged on 7 Dec · registered engine v1 · preliminary: registered tests at 7 days".
- El 14-dic, la línea pequeña pasa a "Registered test (Fisher exact): Holm p {p} · {K} of 5 registered tests significant", o "not significant after Holm (p = {p})" si no lo es.
Cifras de la base de datos. Inclúyela en el ensayo.

### 3. Capacidad para la semana del jurado (solo números, no cambies nada)
Créditos de RPC que gastan al día los jobs del estudio, tope diario, y cuántos escaneos nuevos de un token cualquiera caben al día con lo que sobra.

### 4. Copia de la base
Conserva ../hx-prodcopy/ hasta la entrega para repetir el ensayo. No la subas a ningún sitio.

Informe final en español: fonemas de s3b-b y s4-e, duración de las dos variantes y del corte para X, tokens vivos y Deep X-ray lanzados, y los números del punto 3.

## Addendum 11-dic (d)

El motor y los tests registrados siguen congelados. Despliega solo fuera de 10:53–12:53 UTC. Revisado desde fuera lo del (c): vídeo, corte para X, fonemas y producción están bien. Queda preparar el día de entrega y la semana del jurado.

### 1. Que nada opcional tumbe la ejecución del 14-dic
- Si x-cut.mp4 supera su límite, `npm run video` no termina con error: el vídeo completo, la miniatura, el teaser y run.json se generan igual, el corte se rehace sin la escena 3b y el aviso sale al final. Límite del corte: 139 s (X admite 140).
- Lo mismo para el GIF, las capturas y el teaser: un fallo ahí se avisa al final y no impide el vídeo completo.
- Pruébalo con VIDEO_DRY_RUN=1 forzando un texto final más largo.

### 2. Despliegues
- Los commits que solo tocan README.md, SUBMISSION.md, docs/ o video/ no redespliegan la app (watch paths de Railway). Compruébalo con un commit de prueba en docs/.
- Cada despliegue deja la web unos segundos caída y después recalcula las cachés durante unos 22 s. Dime cuánto tardan la portada y /report en la primera visita tras un reinicio. Si es más de 3 s, que sirvan la última caché guardada mientras se recalcula.

### 3. Capturas
La ejecución real regenera docs/screens (home, report, token y bags a 1440 y 390; hoy son del 9-dic) y añade docs/screens/og-home.png con la tarjeta OG de la portada.

### 4. Vídeo, escena 6
- El rótulo dice "CoinGecko on-chain API · 15 endpoints in the code", pero 2 de los 15 son de /coins. Pon "CoinGecko API · 15 endpoints in the code · 13 on-chain".
- La mitad derecha del cuadro queda vacía los 19 s. Usa el ancho completo: CoinGecko a la izquierda y Solana RPC a la derecha.

### 5. Números para la semana del jurado (no cambies nada)
- CoinGecko: llamadas gastadas este mes, límite del plan, llamadas de un escaneo nuevo de 100 carteras y cuántos escaneos nuevos caben al día.
- Deep X-ray: quién puede lanzarlo (cualquier visitante o solo los jobs), si se guarda por token y qué ve el visitante si el tope de RPC se agota a mitad.
- Escaneo nuevo: duración p50 y p90 de los últimos del log y qué la limita (peticiones por segundo de RPC, CoinGecko u otra cosa).
- Qué ve un visitante que pega un token nuevo cuando el tope diario de RPC ya está agotado.

Informe final en español: resultado de las pruebas de 1 y 2 y los números de 5.

## Addendum 11-dic (e)

Respuesta a tu pregunta y trabajo siguiente. Sustituye a cualquier "(e)" anterior. No se contrata ningún plan de pago de Helius: el tope de 12.000 créditos de RPC al día no cambia. El motor y los tests registrados siguen congelados. Despliega solo fuera de 10:53–12:53 UTC.

### 0. Tu pregunta
- Watch paths: sí. Ponlos como configuración en el repo (fichero de configuración de Railway, build.watchPatterns; confirma la clave en su documentación): "/**", "!/README.md", "!/SUBMISSION.md", "!/docs/**", "!/video/**". Antes comprueba que la app no lee nada de docs/ ni de video/ al compilar ni en ejecución; lo que lea no se excluye.
- Súbelo junto con 2a5c3ca después de las 12:53 UTC. Después, un commit solo de docs/ tiene que quedar sin despliegue, y el healthcheck, el volumen y las variables del servicio tienen que seguir igual.
- Espera del health: el log del arranque dice "warm-up 10767 ms (study 818, live 1, listing 4, history 9934)". Guarda también el historial en SQLite. Si con eso el arranque completo baja de 6 s, deja la espera; si no, quítala y pinta en segundo plano.

### 1. Cachés guardadas (prioridad: mañana a las 11:53 UTC vence el horizonte de 5 días)
- Repite el ensayo de transición con las cachés en SQLite: caché guardada sin el horizonte, entra el outcome, y la portada, /report, la tarjeta OG y la API lo pintan sin reiniciar y también después de un reinicio.
- Ninguna caché guardada puede servirse si es anterior al último outcome o al último snapshot. Test.
- La elección guardada de "Still live" se invalida cuando entra el snapshot diario, no por tiempo.

### 2. Escaneo a demanda más barato
- Un token nuevo se escanea con las 40 carteras mayores, como el estudio. Las carteras 41–100 se trazan solo si el visitante lo pide con un botón, y el botón solo aparece si después quedan al menos 3.000 créditos del día.
- La ficha dice cuántas carteras se han analizado y que las cifras son un mínimo.
- Las llamadas pequeñas de RPC que hoy no miran el tope (ampliar al top 100, contrastar saldos) lo miran y cuentan.
- Mide y dime los créditos y los segundos de un escaneo nuevo de 40 carteras.

### 3. Deep X-ray
- Un Deep X-ray guardado no caduca: se sirve con su fecha. Hoy caduca a los 7 días y el de ABR, del 9-dic, caducaría el 16.
- A demanda solo se lanza o se recalcula si después quedan al menos 3.000 créditos del día para escaneos. Si no, la ficha enseña el guardado, si existe, o el texto "Deep X-ray is paused for today to keep scans available. It resets at 00:00 UTC."

(Resto del addendum (e) recibido el 11-dic ~15:00 UTC. Despliegue: no antes de las 18:00 UTC del 11-dic (post en X enlazando a la web) ni entre 10:53 y 12:53 UTC. Watch paths: no hacer nada; se configuran desde fuera, sin update-service ni panel.)

### 4. Jobs del estudio después del resultado final
- Regla en el código, sin tocar variables de Railway. Desde que se guarde el outcome de 7 días (14-dic), la lectura diaria de saldos se limita a los tokens con base sintética (v1 o v1.2) y a los que enseña la portada, y el techo de los jobs baja de 6.000 a 1.500 créditos. Hasta entonces no cambia nada.
- La nota de "Entities on the move" en la portada dice desde qué día se siguen solo esos tokens.
- Test con el reloj del ensayo.

### 5. Tope agotado
Al aviso actual de "Funding trace paused" añádele la hora de reinicio ("It resets at 00:00 UTC") y enlaces a tres tokens ya escaneados: UBF, el de la fila "Still live" y otro de la cohorte. Nunca "no links".

### 6. Aviso
Una línea en el log cuando el gasto del día pase del 50 % y otra al 90 %, con los créditos gastados por los jobs y por los visitantes.

### 7. Vídeo real
Después del último despliegue, ejecuta `npm run video` real para dejar al día video/out y docs/screens (escena 6 en dos columnas, og-home.png).

Informe final en español: resultado del ensayo de transición con cachés guardadas (punto 1), tiempo de arranque y de caída por despliegue, créditos y segundos del escaneo de 40 carteras, cuántos escaneos nuevos caben al día y qué queda sin hacer.

## Addendum 12-dic

El motor y los tests registrados siguen congelados. Trabajo en local; no se sube nada hasta que el usuario escriba "sube": hoy a las 11:53 UTC vence el horizonte de 5 días y quiere verlo pasar con el código actual. Sin temporizadores largos.

### 1. Correcciones (comprobadas hoy desde fuera)
1.1 Portada, pie del bloque del estudio: decía "281 tokens scanned · last scan 2026-12-11 17:23 UTC" y hoy contará uno más, porque se escaneó POPCAT. Los escaneos a demanda no pueden entrar en ninguna cifra ni lista del estudio. El pie vuelve a "280 study tokens scanned (250 cohort + 30 control) · baseline scans finished 2026-12-08 00:56 UTC". Test: un escaneo a demanda no cambia la portada, /report, /api/study/results ni los rankings.
1.2 Pantalla de escaneo: el texto dice "A cold scan reads up to 100 holders…". Ahora son las 40 mayores: corregirlo.
1.3 Ficha de un token: hay dos coberturas distintas en la misma página. En POPCAT salen "First funder found for 32 of 36 person wallets (89% coverage)", "Coverage 28 / 32 traced" y "36 largest person wallets", de las que 4 son "non-person (service registry)". Una sola definición y las mismas cifras en los tres sitios, sin cambiar ninguna métrica del motor ni del estudio.
1.4 En POPCAT la cartera #4 (4xLp…9Qdg) es el primer fondeador de la #1 (51yZ…QU5j) y la ficha dice "0 linked". Decir qué regla lo deja fuera. Si hoy no se enseña, que aparezca como enlace débil dibujado, con su evidencia y sin fusionar. Sin tocar el motor v1.2 ni ninguna cifra del estudio; test que lo garantice.

### 2. Supervivencia por launchpad (la primera idea que proponen los organizadores)
2.1 /report: tabla descriptiva "Survival by launchpad": por launchpad y para toda la cohorte, tokens muertos a 1, 3, 5 y 7 días (n/N y %), con la definición de muerte ya publicada. Los launchpads con N < 20 siguen como "insufficient sample".
2.2 Portada, bloque del estudio: primera línea "{X} of 250 new launchpad tokens were dead after {h} days ({P}%)", con el último horizonte disponible, y debajo la frase preliminar que ya está.
2.3 Si los snapshots diarios guardan lo necesario para aplicar esa misma definición: gráfico "Share of tokens dead, by day since T0" con dos líneas (base sintética v1 y el resto), rotulado como descriptivo y con los puntos registrados de 1, 3, 5 y 7 días marcados. Si no cuadra con los outcomes registrados en esos días, decirlo y no publicarlo.

### 3. Espera del escaneo (hoy 60 s en POPCAT)
3.1 Mientras se escanea, enseñar el panel "What a checker sees" (holders, top 10 de CoinGecko, FDV, liquidez) en cuanto llegue el dato de mercado, junto a la lista de pasos.
3.2 Buscador: cada resultado enseña liquidez o FDV, ordenados de mayor a menor liquidez, para distinguir el token real de las copias.
3.3 Solo si es un cambio pequeño: lanzar a la vez el trazado de fondeadores (RPC) y las transferencias y trades (CoinGecko). Si toca demasiado, no hacerlo y dar el desglose de tiempos.

### 4. Entrega
4.1 SUBMISSION.md con un apartado por campo del formulario de Superteam Earn, en inglés: Link to Your Submission; Tweet Link; Public GitHub repository; Demo video; Project name and one-line pitch; What role does Coingecko API play in your project?; How does your project use Solana?; Team members' X handles; Any feedback on building with Coingecko API?; Anything Else? Partir de estos borradores y corregir lo que no sea exacto según el código:
- Pitch: "Holder X-Ray: wallets aren't people. Paste a Solana token and see how many of its top holders are really one entity, with on-chain evidence for every link, backed by a pre-registered study of 250 launchpad tokens."
- Coingecko: "Coingecko API is the data layer: 15 endpoints, 13 of them on-chain. top_holders with per-wallet PnL gives the 40 largest holders and shows which of them ever bought on a DEX. Wallet transfers and trades show how each wallet got its tokens and how an entity exits. megafilter defined the 250-token study cohort. OHLCV, holders_chart and token info give the price, liquidity and holder history behind the 1, 3, 5 and 7-day outcomes. Every call is server-side, cached and budgeted, and every screen is attributed."
- Solana: "On-chain reads through Solana RPC. For every top-holder wallet we find the first transaction that funded it with SOL and who paid, following relay wallets up to two hops: that is the main evidence that links wallets into one entity. Address profiling keeps programs, pools and high-volume services from counting as people. Full holder lists from chain power Deep X-ray, a sampled estimate of how many smaller holders share a funder. /bags connects any Wallet Standard wallet read-only."
4.2 README: las bases piden "two to four screenshots or GIFs". Dejar cuatro: la imagen de cabecera, reveal.gif, la ficha del token y el estudio.

Cuando el usuario escriba "sube": desplegar fuera de 10:53–12:53 UTC, pasar el e2e en producción y lanzar el `npm run video` real.

Informe final en español: respuesta de 1.4, si el gráfico de 2.3 cuadra, desglose de tiempos del escaneo y qué queda sin hacer.

## Addendum 12-dic (b)

Si ya se recibió una versión anterior de este addendum, esta la sustituye: no repetir lo que ya esté hecho. El motor y los tests registrados siguen congelados. Sigue en local: ni commit, ni push, ni despliegue hasta que el usuario escriba "sube". Sin temporizadores largos.

### 1. Gráfico con los outcomes registrados (sustituye al 2.3, que no cuadraba)
1.1 Gráfico "Share of tokens dead, by days since T0": eje X con los horizontes registrados (1, 3, 5 y 7 días), eje Y de 0 a 100 %. Tres líneas: base sintética según el motor registrado v1 (n = 42), resto de la cohorte (n = 208) y grupo de control (n = 30). Solo los outcomes registrados, es decir, los mismos números que las tablas de /report; nada de snapshots diarios. Cada punto lleva su porcentaje rotulado y n/N al pasar el ratón. Empieza en el día 0 con 0 % solo si la cohorte, por construcción, estaba viva en T0; si no, empieza en el día 1.
1.2 Los horizontes que no han vencido no se dibujan: el eje llega hasta 7 y el hueco lleva la fecha en que vence. Mientras falte el de 7 días, el gráfico va rotulado "preliminary".
1.3 Dónde: en /report, encima de la tabla "Deaths with and without a synthetic holder base"; y en la portada, dentro del bloque del estudio, debajo de las frases. Mismo componente en los dos sitios, legible en móvil, sin librerías nuevas.
1.4 El gráfico no cambia ninguna cifra del estudio ni /api/study/results. Test: sus puntos salen de la misma fuente que las tablas y coinciden con /api/study/results.

### 2. Recálculo horario (visto hoy en los logs de producción)
2.1 Cada hora sale "study caches recomputed in ~15000 ms". Medir en local si durante ese recálculo se quedan esperando las peticiones web: lanzar peticiones a la portada y a una ficha mientras dura y dar la latencia.
2.2 Si se quedan esperando: que no se recalcule cuando no ha cambiado ningún dato del que dependen esas cachés y que la web no esté nunca más de 1 s sin responder. El cambio más pequeño que lo consiga, sin tocar ninguna cifra. Después volver a pasar el ensayo de transición de horizonte (con y sin reinicio). Si toca demasiado, no hacerlo y decir qué haría falta.

### 3. Vídeo, escena 3b (USOV)
3.1 USOV ha seguido cayendo: el snapshot del 12-dic (00:07 UTC) da FDV $1,377, liquidez $787 y 115 holders. Fijar la escena en ese snapshot en lugar del del 11-dic.
3.2 En lugar de "Two days later it was down 98%.": "55 hours later, the valuation was $1,377.", con la misma forma que la escena 3. Las horas van desde que la portada lo enseñó (9-dic 17:13 UTC) hasta ese snapshot; sacar las dos cifras de los datos, no escribirlas a mano. Rótulo final del gráfico: "12 Dec · FDV $1,377".
3.3 Comprobar los fonemas de la frase nueva y que el corte para X sigue por debajo de 139 s. Ensayarlo con VIDEO_DRY_RUN=1, que además comprueba que el vídeo sigue saliendo con la portada nueva.

### 4. README y docs
4.1 Línea del vídeo: https://youtu.be/Rt02R7FIMuw, rotulado como corte preliminar con los resultados a 3 días; el 14-dic se cambia por el definitivo. Conservar el marcador <!-- VIDEO_URL -->. El mismo enlace en el apartado del vídeo de SUBMISSION.md.
4.2 "The finding", caso UBF: dice "Two days after the scan" y "an FDV under $2,000 and about 50 holders". Poner lo mismo que el vídeo, con las cifras del snapshot ancla: 37 horas después del escaneo, FDV $1,532 y 52 holders.
4.3 "The finding", caso USOV: añadir el snapshot del 12-dic (FDV $1,377 y 115 holders).
4.4 "How this was built": añadir el autor, @rmendezz__ en X, con enlace.
4.5 El número de endpoints (14, 12 on-chain) tiene que ser el mismo en todos los sitios donde aparezca: README, SUBMISSION.md, la web y el vídeo.
4.6 docs/SPEC.md: quitar las líneas "Carpeta de trabajo: C:\Users\..." (ruta local).

### 5. Prueba de clon limpio (criterio "Execution": un juez lo arranca desde el README)
5.1 Repetir la prueba del juez con lo de hoy: en una carpeta temporal fuera del repo dejar exactamente lo que se va a subir, sin node_modules, sin .env y sin base de datos. Seguir el README al pie de la letra, con un .env creado desde .env.example (valores de las claves del .env del proyecto sin mostrarlos en pantalla). Arrancar, abrir la portada, /report y /method, y escanear un solo token, sin gastar más RPC que el de ese escaneo.
5.2 Corregir en el README cada paso que falte o falle. Si alguna página falla o queda rota con la base vacía, que enseñe un estado vacío claro que explique que el estudio vive en la app pública y enlace a ella.
5.3 Borrar la carpeta temporal entera al terminar y confirmarlo en el informe.

### 6. Capturas para revisar antes de subir
Copiar en video\out\review\ (fuera de cualquier commit): s12-home-study.png, s12-survival.png y s12-pop-ent.png. Capturas nuevas de la portada completa con el gráfico (escritorio y móvil), de /report con el gráfico y la tabla por launchpad, de la pantalla de escaneo con el panel "What a checker sees", del buscador con los resultados de "popcat" y el fotograma de la escena 3b del ensayo.

Cuando el usuario escriba "sube": desplegar fuera de 10:53–12:53 UTC, pasar el e2e en producción y lanzar el `npm run video` real.

Informe final en español: texto completo de cada apartado de SUBMISSION.md; latencia medida en 2.1 y qué se cambió; resultado de la prueba de clon limpio (pasos que faltaban, qué ve un juez con la base vacía y cuánto tarda); cuánto tiempo se sirve desde lo guardado un escaneo a demanda ya hecho y qué ve un visitante que abre un token ya escaneado; qué queda sin hacer.

## Addendum 12-dic (c)

He revisado el informe del (b) y las capturas de video\out\review\. El motor y los tests registrados siguen congelados. No uses temporizadores largos.

### 1. Gráfico "Share of tokens dead" (portada y /report)
1.1 Las etiquetas del día 1 ("40%" y "33%") se pisan con las líneas. Coloca cada etiqueta donde no toque ninguna línea ni otro punto (encima del punto en la serie de arriba, debajo en la de abajo), también con los puntos de 5 y 7 días.
1.2 El texto del gráfico escala con el ancho: en escritorio sale mucho más grande que el de la página y en móvil apenas se lee. Que mida lo mismo que el texto pequeño de la página (12–13 px) en cualquier ancho, y nunca menos de 11 px en móvil.
1.3 Nota del gráfico: añade que cada horizonte es una foto independiente (un token puede contar como muerto en un horizonte y no en el siguiente: el control pasa de 4/30 a 2/30 entre los días 3 y 5) y cuántos tokens de cada serie cumplían ya la definición en T0.

### 2. Retorno mediano con y sin base sintética
/api/study/results ya da, para cada horizonte, la mediana del retorno de los dos grupos de H3 (a 5 días en producción: base sintética −99,9 % [−100,0 %, −94,3 %], resto −34,6 % [−50,1 %, −18,0 %]), pero la web solo enseña las muertes.
2.1 /report, tabla "Deaths with and without a synthetic holder base": añade a cada celda la mediana del retorno con su intervalo y cambia el título para que diga muertes y retorno. Es descriptivo, igual que las muertes: el test registrado de H3 sobre retornos sigue siendo solo a 7 días.
2.2 Portada, frase preliminar: añade al final "Median return since T0: −99.9% against −35%.", con las cifras del último horizonte disponible.
2.3 Sin cambiar ninguna cifra, la API ni la tarjeta OG. Test: las medianas pintadas coinciden con /api/study/results.

### 3. Escaneos guardados
3.1 Hoy una petición de escaneo sin forzar devuelve el informe guardado solo durante 6 h. Súbelo a 14 días: el visitante ve el informe al instante con su fecha, cuánto hace de ella y el enlace Rescan. Así un token ya escaneado no gasta RPC ni hace esperar 55 s.
3.2 Confirma con un test que un Rescan o un escaneo a demanda de un token de la cohorte (por ejemplo UBF, USOV o ABR) no cambia lo que enseñan su ficha del estudio, la portada ni el vídeo: el escaneo base del 7-dic es fijo. Si hoy lo cambia, arréglalo: el reescaneo se guarda aparte y la ficha sigue enseñando el base, con un enlace al último.

### 4. Ficha sin wallets enlazadas (POPCAT)
El mapa de entidades ocupa unos 680 px casi vacíos. Ajusta su alto al contenido cuando no hay grupos enlazados.

### 5. Ensayo general del paso a 7 días con el código nuevo
Has cambiado cuándo y cómo se recalcula el estudio, y el 14-dic no puede fallar. En una copia de la base, mete el outcome de 7 días con los interruptores de ensayo y comprueba, sin reiniciar y tras reiniciar: /report pinta la tabla de 7 días, los tests registrados y la columna de 7 días por launchpad; la API da registered y final; la portada y la tarjeta OG pasan a la versión final; el gráfico dibuja el punto de 7 días y pierde "preliminary"; y VIDEO_DRY_RUN=1 genera la variante final del vídeo. Nada de este ensayo llega a producción.

### 6. Subir
Si todo pasa (tsc, eslint, tests, e2e local y el ensayo del punto 5), sube sin esperar a que te lo diga: ya estamos fuera de 10:53–12:53 UTC. Commit y push, e2e en producción y `npm run video` real. Deja en video\out\review\ capturas de producción: portada (escritorio y móvil), /report con el gráfico y la tabla, y la ficha de POPCAT. Si algo falla, no subas y dímelo.

Informe final en español:
- Qué has cambiado y el resultado del ensayo de 7 días.
- Respuesta a 3.2: qué pasaba y qué pasa ahora con un Rescan de un token de la cohorte.
- Hora del despliegue, resultado del e2e en producción y duraciones del vídeo.
- Qué queda sin hacer.

## Addendum 12-dic (d)

He comprobado producción tras el despliegue de las 15:30 UTC y está todo correcto. Esto es preparación del 14-dic; el motor y los tests registrados siguen congelados. No uses temporizadores largos.

### 1. Vídeo final: margen en el corte para X
En el ensayo, el corte para X de la variante final mide 138,5 s con un límite de 139 s. El 14-dic no puede depender de medio segundo.
1.1 En el corte para X (no en el vídeo completo) quita la frase del hallazgo exploratorio y su gráfico. Objetivo: 132 s o menos en la variante final y en la preliminar.
1.2 El vídeo completo de la variante final no debe pasar de 175 s.

### 2. Vídeo completo, escena 5: retorno mediano
2.1 Después de la frase de las muertes añade una frase con el retorno mediano de los dos grupos de H3 en el último horizonte, sacada de los datos, con esta forma: "The median flagged token was down 99.9%; the median of the rest, 35%." En pantalla, las dos cifras junto a las barras.
2.2 Solo en el vídeo completo, en las dos variantes (preliminar y final). El corte para X no la lleva.
2.3 Comprueba los fonemas y los límites del punto 1 con VIDEO_DRY_RUN=1 en las dos variantes.

### 3. Tokens muertos en T0
En el informe del (b) dijiste que en T0 ya había 20 de 250 tokens de la cohorte "muertos"; la nota del gráfico en producción dice 0 de la base sintética y 18 del resto. Dime cuál es la cifra correcta y por qué difieren. Si la nota está mal, corrígela y sube solo ese cambio, fuera de 10:53–12:53 UTC y con el e2e en producción.

### 4. Guion de la escena 5 final
Pega en el informe el texto completo de la narración de la escena 5 en la variante final del ensayo, tal como queda después de estos cambios.

Informe en español: duraciones de las dos variantes (vídeo completo y corte para X), respuesta al punto 3 y el guion del punto 4.

## Addendum 13-dic

Producción no se toca antes del horizonte de 7 días: el commit 7c845c2 y lo de hoy se quedan en local y se suben mañana, después de las 12:53 UTC, con la entrega. El motor y los tests registrados siguen congelados. No uses temporizadores largos.

### 1. Escena 5, variante final: qué test "holds"
1.1 H3 son dos tests registrados: H3a (muertes, Fisher) y H3b (retornos, Mann–Whitney). En el vídeo completo, "That is a registered test, and it holds." va detrás de la frase de la mediana y se entiende como el test de retornos. Que la frase salga de los dos resultados tras Holm:
- los dos: "Both are registered tests, and both hold."
- solo muertes: "Both are registered tests: the one on deaths holds, the one on returns does not."
- solo retornos: "Both are registered tests: the one on returns holds, the one on deaths does not."
- ninguno: "Both are registered tests, and neither holds."
1.2 En el corte para X, que solo lleva la frase de las muertes, la frase sale de H3a: "That is a registered test, and it holds." o "…and it does not hold."
1.3 La frase de H1 ("My first hypothesis failed…") y el recuento final ("Two of the five…") también tienen que salir de los datos. Enséñame las variantes que existen (H1 se cumple; falla con el signo contrario; falla con el signo esperado) y el recuento para 0, 1 y 5 tests, con singular y plural correctos.
1.4 Test unitario de todas las combinaciones. Ningún caso puede pasar de 177 s en el vídeo completo ni de 132 s en el corte para X; si alguno se pasa, acorta la frase final.

### 2. Contingencia del 14-dic
El outcome de 7 días es lo único que no se puede repetir.
2.1 Confirma, leyendo el código desplegado (3dc3206) y con un test con reloj simulado, que el job de outcomes del horizonte de 7 días se lanza a su hora. Dime qué temporizador lo lanza y qué pasa si el servicio se reinicia antes o justo después de esa hora.
2.2 Dime el procedimiento exacto si a las 12:10 UTC no ha salido "outcomes h7" en los logs de Railway: si basta con reiniciar el servicio, qué más se puede hacer sin desplegar y cuánto margen de hora admite el pre-registro.
2.3 Dime qué datos del outcome no se podrían reconstruir si se calculara tarde.

Informe en español: las frases de cada combinación del punto 1 con sus duraciones, y las respuestas del punto 2.

## Addendum 14-dic (entrega)

Hoy se entrega: no amplíes el alcance y no uses temporizadores largos. Los resultados a 7 días están publicados y los he comprobado desde fuera: "outcomes h7: 280 rows" a las 12:01 UTC; base sintética 38/42 muertos (90 %) y resto 120/208 (58 %); medianas −99,97 % y −51,3 %; H3a y H3b significativos tras Holm; H1a, H1b y H2 no; 2 de 5. El motor, los tests y las cifras no se tocan.

### 1. Dos cambios pequeños antes de subir
1.1 /report: el bloque "Final results · 7 days" va el primero. El de exposición pasa debajo y su rótulo deja de decir "Headline so far · exposure only, no outcomes": pon "Exposure at T0 · before any outcome". Sin tocar cifras ni la API.
1.2 Vídeo, frase de la mediana: la de la base sintética es −99,97 % y no puede sonar como "down 100%". Cuando el redondeo dé 100, di "down more than 99.9%" y enseña en pantalla "median −99.97%". Vuelve a medir la frase y pasa el test de combinaciones.

### 2. Subir
Commit y push de todo, incluidos 7c845c2 y 4078697. Habrá un redespliegue: pasa el e2e en producción y comprueba que /report, la portada, la tarjeta OG y /api/study/results siguen dando los resultados finales.

### 3. Vídeo final
3.1 Con el despliegue ya comprobado, lanza el `npm run video` real. Comprueba: study.final true y latestH 7 en facts.json, sin avisos, vídeo completo de 177 s o menos y corte para X de 132 s o menos.
3.2 El token vivo de la escena 4 es ahora GOTF: ABR se hundió ayer (de $126.4M a $1.6K) y la portada lo enseña en "Earlier in this row". Comprueba que la escena usa las cifras de GOTF y que ABR no aparece como token vivo en ningún sitio.
3.3 Guarda una copia de los tres vídeos en video\out\final\.

### 4. README final
4.1 "The finding", con los resultados a 7 días tal como salen en /report y /api/study/results:
- Resultado registrado: H3a y H3b, con sus cifras, el estadístico, p y p de Holm.
- Lo que no se cumplió, dicho igual de claro: H1a, H1b (24/50 muertos en el quintil de más concentración oculta frente a 47/50 en el de menos: el sentido contrario) y H2. Total: 2 de 5.
- Descriptivo: 158 de 250 muertos a 7 días; por launchpad (pump.fun 95/167, Meteora DBC 33/38, other 29/38); control 5/30.
- Exploratorio, rotulado como tal: deciles de top-10 (24/25 frente a 7/25) y saldos uniformes (51/53 frente a 98/188).
- Los tres casos que ha enseñado la portada, con el snapshot de hoy: UBF, USOV y ABR.
4.2 Quita "preliminary" donde ya no aplique. Las cuatro imágenes, con las capturas nuevas que deja el vídeo.
4.3 El enlace del vídeo se queda como está hasta que te pase el definitivo.

### 5. SUBMISSION.md final
Los mismos apartados, con las cifras finales en "Anything Else?" y la frase del resultado en "Project name and one-line pitch" si cabe en una línea.

### 6. Subir la documentación
Commit y push de README.md, SUBMISSION.md y docs/. Comprueba en Railway que sale SKIPPED.

Informe final en español: hora del despliegue y resultado del e2e; las frases exactas de la escena 5 y las duraciones de los tres vídeos; el texto completo de "The finding" y de SUBMISSION.md; y la ruta de los vídeos.
