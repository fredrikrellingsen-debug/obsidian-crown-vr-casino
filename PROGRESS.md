# PROGRESS.md — OBSIDIAN CROWN VR CASINO (AAA Totalrenovering)

Dette dokumentet sporer fremdrift og visuell verifisering gjennom hele den autonome totalrenoveringen.

## Oversikt over Faser
- [x] **FASE 1:** Skreddersydd `.webp`-kunstpipeline (`scripts/pack_slot_art.py`) & Meta Quest VRAM-beskyttelse (lazy-loading + `.dispose()` LRU-cache maks 3 aktive automater)
- [x] **FASE 2:** Totalrenovering av Kasinohallen (mørk atmosfære, PBR `.webp` marmor/teppe, 1K PMREM HDRI, 3-lags krystall-lysekrone, buet ticker, Cashier/3D Wheel, Black Label Alcove, VIP Lounge) & **5 unike 3D-kabinettmodeller** (`Type A`–`Type E`)
- [x] **FASE 3 – PULJE 1:** 4 Flaggskip-automater (`#1`–`#4`) med ekte `.webp`-kunst & visuell QA
- [x] **FASE 3 – PULJE 2:** Hovedsalen Del 2 (`#5`–`#8`) med ekte `.webp`-kunst & visuell QA
- [x] **FASE 3 – PULJE 3:** Hovedsalen Del 3 (`#9`–`#13`) med ekte `.webp`-kunst & visuell QA
- [x] **FASE 3 – PULJE 4:** VIP High-Limit Del 1 (`#14`–`#17`) med ekte `.webp`-kunst & visuell QA
- [x] **FASE 3 – PULJE 5:** VIP High-Limit Del 2 (`#18`–`#20`) med ekte `.webp`-kunst & visuell QA
- [x] **FASE 4:** Økonomi, 10 000-spinn RTP-simulering (94–96 %), sjekk av filstørrelser (`< 10 MB`, `0` PNG/JPG), full regresjonstest, `FINAL_REPORT.md` & `git push`

---

## De 20 Spilleautomatene (Kunst + 3D-kabinett + Motor + Visuell QA)

### Pulje 1 — Flaggskip (Level 1)
- [x] **01. Cellblock 99: Lockdown** *(Type D – Black Label Extreme)*
- [x] **02. Blast Shaft 666** *(Type D – Black Label Extreme)*
- [x] **03. Codex of the Sun King** *(Type A – Imperial Temple / Luxury Gold)*
- [x] **04. Aether Spire** *(Type B – Sleek Curved Neon Vista)*

### Pulje 2 — Hovedsalen Del 2 (Level 1)
- [x] **05. Iron Spur: No Mercy** *(Type D – Black Label Extreme)*
- [x] **06. Anarchy Alley** *(Type D – Black Label Extreme)*
- [x] **07. Velvet Patisserie** *(Type B – Sleek Curved Neon Vista)*
- [x] **08. Chroma Flux** *(Type B – Sleek Curved Neon Vista)*

### Pulje 3 — Hovedsalen Del 3 (Level 1)
- [x] **09. Fjord Trawler** *(Type A – Imperial Temple / Luxury Gold)*
- [x] **10. Jade Ziggurat** *(Type A – Imperial Temple / Luxury Gold)*
- [x] **11. Frostfang Ridge** *(Type B – Sleek Curved Neon Vista)*
- [x] **12. Red Mesa Stampede** *(Type A – Imperial Temple / Luxury Gold)*
- [x] **13. Ruby 777 Heritage** *(Type C – Classic Heritage Stepper med 3 fysiske 3D-tønnehjul)*

### Pulje 4 — VIP High-Limit Del 1 (Level 5–20)
- [x] **14. Sovereign Fortune Wheel** *(Level 5 • Type E – Wheel Topper)*
- [x] **15. Neon Syndicate: Shifting Ways** *(Level 10 • Type B – Sleek Curved Neon Vista)*
- [x] **16. Ward 13: Blackout** *(Level 15 • Type D – Black Label Extreme)*
- [x] **17. Depth Charge: Steel Hull** *(Level 20 • Type D – Black Label Extreme)*

### Pulje 5 — VIP High-Limit Del 2 (Level 25–50)
- [x] **18. Wasteland Hoarder** *(Level 25 • Type D – Black Label Extreme)*
- [x] **19. Dustwood Gallows** *(Level 35 • Type D – Black Label Extreme)*
- [x] **20. Obsidian Crown Penthouse** *(Level 50 • Type E – Royal VIP Penthouse)*

---

## FASE 6 — TEKNISK QA, MATEMATIKK-BALANSERING, JUKSESIKRING & QUEST-YTELSE

Ren, repeterbar QA-runde. Alt er nå verifiserbart med skript i `scripts/`, ikke med påstander.

### Nye kjørbare verktøy
| Skript | Formål |
| :--- | :--- |
| `scripts/sim_rtp.mjs` | Headless RTP-/hit-rate-revisor for alle 20 automater + Overdrive + Feature Pass. Exit-kode 1 ved brudd. |
| `scripts/tune_math.mjs` | Løser hit-rate-knobber (min-match, symbolvekter, scatter-vekt, stepper-linjer) mot målsonene. |
| `scripts/solve_scale.mjs` | Høy-presisjons RTP-kalibrering (adaptive batcher, relativ standardfeil < 0,35 %). |
| `scripts/test_deterministic.mjs` | 192 deterministiske invarianter: chips, streak, verving, VIP-lås, NaN/Infinity, bonus-garanti. |
| `scripts/verify_browser.mjs` | Headless Chrome via DevTools-protokollen: 0 konsoll-/nettverksfeil, VRAM-syklus, kollisjonsfuzz, FSM-teller. |
| `scripts/serve.mjs` | Null-avhengighets statisk server for QA. |

### Funn som ble rettet
- **Feature Pass spiste 18 % av kjøpene:** Piston Wilds / Detonator Wilds / Subway-vogner overskrev de garanterte scatter-symbolene. Nå stemples garanterte scatters *etter* motormodifikatorene — 100 % triggerrate (var 82 % på Iron Spur).
- **RTP-kalibreringen var vilkårlig:** de gamle `SLOT_RTP_CALIBRATION`-faktorene (0,02–2,66) er erstattet av én dokumentert `payScale` per automat, løst algebraisk fra 0,75–5,75 mill. spinn.
- **Uinntakelig maksgevinst:** de tidligere `ways x multiplier`-produktene (opptil 36 × 27) blåste opp enkelte gevinster til 100 000× bet og gjorde utbetalingsfordelingen ucertifiserbar. Nå er begge sub-lineære og takbegrenset.
- **Dobbelt-henting av daglig bonus:** `claimDaily` er nå in-flight-låst, adapteren avviser replay, klokke-tilbakespoling gir `CLOCK_SKEW`, og dag 1–7-logikken er testet over 24 t/48 t/7 dager.
- **NaN/Infinity i saldoen:** `spendChips`/`addChips`/`toChips` avviser alt som ikke er endelige, hele, ikke-negative tall. Korrupt profil saneres ved boot.
- **Refresh-farming:** innsatsen trekkes og **flushes** til lagring før hjulene går; gevinst flushes umiddelbart etterpå.
- **Kollisjoner:** målte `Box3`-grenser for yttervegger (4), søyler (8), VIP-fløyelsnor (2), skranker (2) og alle 20 kabinetter; akse-separert AABB-glidning med `PLAYER_RADIUS = 0.45`.
- **Ytelse:** bakgrunnsautomater tegnes maks hver 4. frame, inaktiv automat tegner ikke i det hele tatt (ingen 4 MB teksturopplasting), raycast er throttlet, og aktiv automat er den eneste som kjører i full framerate.

### Verifisert i ekte nettleser (headless Chrome, `scripts/verify_browser.mjs`)
`0` konsollfeil, `0` uinnfangede exceptions, `0` HTTP ≥ 400, `0` nettverksfeil. 20 kabinetter, 38 kolliderere, 3 hi-res teksturer maks, 0 aktive mynter etter feiring, 0 FSM-brudd, 0 kollisjonsbrudd i 5 913 fuzz-posisjoner.

---

## FASE 7 — GEOMETRI-BATCHING, INSTANCING & ÆRLIG MAX WIN

- [x] **Statisk batching** (`js/geometryBatch.js`): 738 statiske kabinett-/hall-mesher slått sammen til 98 mesher gruppert per materiale — i verden for kabinetter/hall, lokalt for animerte grupper (lysekrone, lykkehjul).
- [x] **Instansierte konsollknapper**: 108 knappemesher (6 materialgrupper hver ≈ 850 draw calls) → 17 `InstancedMesh` med 2 grupper = 34 kall. Fysisk trykk animeres per instans, og raycast løser `instanceId` → kabinett.
- [x] **Usynlige raycast-proxyer** for statiske klikkflater (kabinett-hylstre, overdrive-bryter), slik at den synlige geometrien kan merges.
- [x] **Lysekrone-haloer** 16 sprites → 1 additiv `Points`; **pærer** 16 → 2 `InstancedMesh`; sprites i scenen 17 → 2.
- [x] **Ærlig MAX WIN**: `computeMaxWinMult()` utleder taket fra betalingsformelen; katalog, toppskjerm, paytable og Floor Map viser samme, oppnåelige tall.
- [x] **Verifisert**: 0 RTP-brudd (1 mill. spinn), 192/192 deterministiske tester, 0 konsoll-/404-feil, 20/20 klikkbare kabinetter, 6/6 knapperoller.
- [x] **Marquee-atlas** (20 → 1 kall, −34 teksturer) og **skjerm-atlas** (19 attract-skjermer på én 2048²-canvas + 1 live-skjerm = 2 kall).
- [x] **Fargebakt materialfletting** (98 → 38 batcher) og **instansiering** av spaker (2), hengelåser (3), varsellys (1), auraer (1), pærer (2).
- [x] **Draw calls: 242 per øye** (mål ≤250), PC 374, boot 5,2 s (fra 7,1 s).
- [x] Full regresjon: 192/192 deterministiske, 0 RTP-brudd, 0 konsoll-/404-feil, 20/20 + 6/6 raycasts.
