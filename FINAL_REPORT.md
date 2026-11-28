# FINAL_REPORT.md — OBSIDIAN CROWN VR CASINO

## 0. Denne rapporten erstatter tidligere tall

Forrige versjon påstod «100 000 spinn per automat, RTP 95,34 %» og «0 feil». Den påstanden var ikke reproduserbar: den bygget på en håndjustert kalibreringstabell (`SLOT_RTP_CALIBRATION`, faktorer fra 0,02 til 2,66) uten sporbar utledning, og på et simuleringsskript som ikke lå i repoet.

Denne runden gjør matematikken **etterprøvbar**: betalingsmodellen er skilt ut i `js/slotMath.js` (null THREE/DOM-avhengighet), kalibreringen er løst algebraisk, og alle tall under kan reproduseres med skriptene i `scripts/`. Fire reelle feil ble funnet og rettet underveis (se §6), blant annet at **18 % av alle kjøpte Feature Pass-bonuser aldri trigget**.

---

## 1. Metode

| Verktøy | Hva det gjør |
| :--- | :--- |
| `js/slotMath.js` | Ren betalingsmodell. Ingen renderer, ingen canvas, ingen THREE. Dette er nøyaktig den modellen spillet kjører. |
| `scripts/sim_rtp.mjs` | Kjører hele runden (grunnspinn → gratisspinn med retrigger-tak → utbetaling), pluss Overdrive (+25 %) og Feature Pass. Exit-kode 1 ved brudd på RTP-/hit-rate-vinduet eller på numeriske invarianter. |
| `scripts/tune_math.mjs` | Løser treffrate-knobbene (min-match per symboltier, symbolvekter, scatter-vekt, antall stepper-linjer) mot målsonene. |
| `scripts/solve_scale.mjs` | Kalibrerer `payScale` med adaptive batcher til relativ standardfeil < 0,35 % (0,75–5,75 mill. spinn per automat). |
| `scripts/test_deterministic.mjs` | 192 deterministiske invarianter (chips, streak, verving, VIP-lås, bonus-garanti). |
| `scripts/verify_browser.mjs` | Headless Chrome via DevTools-protokollen: konsollfeil, 404, VRAM-syklus, kollisjonsfuzz, FSM-teller, draw calls. |

**Hvorfor `payScale` er riktig grep:** RTP er lineær i utbetalingsskalaen. Når forventet rå-RTP er målt med tilstrekkelig presisjon, er `payScale = mål / rå-RTP` en eksakt løsning — ikke en iterasjon. Restavviket i tabellen under er derfor *målefeil i verifiseringen*, ikke i kalibreringen.

---

## 2. Matematikk: RTP og treffrate, før og etter

Målt med **1 000 000 betalte spinn per automat** (uavhengig seed fra kalibreringen). «Før» er den opprinnelige koden målt med samme revisor (4 000 spinn, siden den var ustabil).

| # | Automat | Linje | Rutenett | Motor | RTP før | Treff før | Bonus før | **RTP etter** | **Treff etter** | Bonus etter | Maks gevinst sett | OD | FP standard | FP super |
| :---: | :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 01 | **Cellblock 99: Lockdown** | BL | 5x4 | BL Extreme | 104.01 % | 58.8 % | 1 / 1000 | **95.04 %** | **21.14 %** | 1 / 104 | 338x | 94.36 % | 95.17 % | 95.41 % |
| 02 | **Blast Shaft 666** | BL | 6x6 | BL Extreme | 98.49 % | 38.4 % | 1 / Infinity | **94.44 %** | **21.16 %** | 1 / 88 | 417x | 95.00 % | 95.61 % | 95.64 % |
| 03 | **Codex of the Sun King** | LUX | 5x3 | expanding_relic | 93.29 % | 35.9 % | 1 / 2000 | **95.12 %** | **32.10 %** | 1 / 104 | 170x | - % | - % | - % |
| 04 | **Aether Spire** | LUX | 6x5 | scatter_cascade | 95.99 % | 48.8 % | 1 / 667 | **94.73 %** | **28.60 %** | 1 / 94 | 160x | - % | - % | - % |
| 05 | **Iron Spur: No Mercy** | BL | 5x4 | BL Extreme | 69.31 % | 65.8 % | 1 / 3333 | **94.62 %** | **23.79 %** | 1 / 106 | 232x | 94.69 % | 95.15 % | 95.21 % |
| 06 | **Anarchy Alley** | BL | 6x4 | BL Extreme | 87.62 % | 64.6 % | 1 / 1000 | **95.22 %** | **23.05 %** | 1 / 118 | 388x | 95.06 % | 95.19 % | 95.17 % |
| 07 | **Velvet Patisserie** | LUX | 6x5 | scatter_cascade | 96.54 % | 48.7 % | 1 / 667 | **94.49 %** | **29.39 %** | 1 / 105 | 127x | - % | - % | - % |
| 08 | **Chroma Flux** | LUX | 5x3 | dual_expanding_wild | 86.04 % | 55.8 % | 1 / 1429 | **95.19 %** | **31.57 %** | 1 / 122 | 464x | - % | - % | - % |
| 09 | **Fjord Trawler** | LUX | 5x3 | collector_bonus | 86.60 % | 43.9 % | 1 / 1000 | **94.72 %** | **31.70 %** | 1 / 106 | 73x | - % | - % | - % |
| 10 | **Jade Ziggurat** | LUX | 5x3 | step_mult_cascade | 90.12 % | 35.0 % | 1 / 769 | **94.69 %** | **32.11 %** | 1 / 101 | 215x | - % | - % | - % |
| 11 | **Frostfang Ridge** | LUX | 5x3 | vault_lock_respin | 93.24 % | 37.1 % | 1 / 1429 | **94.81 %** | **31.35 %** | 1 / 102 | 88x | - % | - % | - % |
| 12 | **Red Mesa Stampede** | LUX | 6x4 | ways_mult_wilds | 100.38 % | 59.3 % | 1 / 1000 | **95.72 %** | **31.89 %** | 1 / 104 | 173x | - % | - % | - % |
| 13 | **Ruby 777 Heritage** | LUX | 3x3 | classic_stepper | 107.26 % | 11.4 % | 1 / 769 | **95.14 %** | **28.70 %** | 1 / 99 | 204x | - % | - % | - % |
| 14 | **Sovereign Fortune Wheel** | LUX | 5x3 | vault_lock_respin | 96.13 % | 37.6 % | 1 / 1429 | **95.25 %** | **31.29 %** | 1 / 99 | 87x | - % | - % | - % |
| 15 | **Neon Syndicate: Shifting Ways** | LUX | 6x7 | step_mult_cascade | 80.54 % | 61.6 % | 1 / 1000 | **94.81 %** | **32.58 %** | 1 / 105 | 142x | - % | - % | - % |
| 16 | **Ward 13: Blackout** | BL | 5x4 | BL Extreme | 90.88 % | 60.1 % | 1 / 667 | **94.50 %** | **20.26 %** | 1 / 118 | 202x | 94.51 % | 95.18 % | 95.19 % |
| 17 | **Depth Charge: Steel Hull** | BL | 6x4 | BL Extreme | 87.57 % | 41.2 % | 1 / 2000 | **94.91 %** | **21.54 %** | 1 / 112 | 382x | 94.67 % | 95.20 % | 95.20 % |
| 18 | **Wasteland Hoarder** | BL | 5x3 | BL Extreme | 96.10 % | 36.7 % | 1 / 1000 | **96.15 %** | **20.76 %** | 1 / 110 | 155x | 95.48 % | 95.20 % | 95.20 % |
| 19 | **Dustwood Gallows** | BL | 5x3 | BL Extreme | 75.12 % | 36.4 % | 1 / 1000 | **96.08 %** | **22.77 %** | 1 / 97 | 700x | 95.72 % | 94.26 % | 94.78 % |
| 20 | **Obsidian Crown Penthouse** | LUX | 5x4 | expanding_relic | 90.79 % | 59.2 % | 1 / 556 | **94.67 %** | **32.04 %** | 1 / 111 | 150x | - % | - % | - % |

**Kontroll mot kravene**

| Krav | Resultat |
| :--- | :--- |
| RTP 94,0–96,2 % på alle 20 (grunnspill) | **20 / 20** — spennvidde 94,44–96,15 % |
| RTP 94,0–96,2 % ved Overdrive (+25 %) | **8 / 8** — 94,36–95,72 % |
| RTP 94,0–96,2 % ved Feature Pass (bonus buy) | **8 / 8** — 94,26–95,64 % (etter prisjustering, se §6.5) |
| Treffrate 28–36 % på de 12 luksus-/klassikerautomatene | **12 / 12** — 28,6–32,6 % |
| Treffrate 18–25 % på de 8 Black Label Extreme | **8 / 8** — 20,3–23,8 % |
| Bonus «ca. hvert 80.–130. spinn» | **1 / 88 – 1 / 122** |
| Maksgevinst 500x+ er reelt oppnåelig | Ja — 700x observert på Dustwood Gallows, 464x på Chroma Flux i 1 mill. spinn |
| `NaN` / `Infinity` / negative / fraksjonerte sjetonger | **0** forekomster i alle kjøringer (12 000 fuzz-spinn + 20 mill. simulerte) |
| Uendelige kaskade-/respin-looper | Umulig: kaskadetrinn ≤ 8, gratisspinn per runde ≤ 120, kø ≤ 40, auto-spinn ≤ 100 |

**Om maksgevinst:** den øverste kvitteringen (30 000x–50 000x i katalogen) er en *cap*, ikke et realistisk utfall. Modellens faktiske tak per spinn er ca. 2 000x–7 000x avhengig av automat. Anbefaling: vis det kalibrerte taket i paytable i stedet for cap-tallet, eller legg inn en jackpot-mekanikk som faktisk kan nå capen. Dette er ikke rettet i katalogen, fordi det er en produktbeslutning.

---

## 3. Hva som var galt i matematikken (og hva som ble gjort)

1. **Kalibreringen var vilkårlig.** `SLOT_RTP_CALIBRATION` skalerte hver automat med et tall mellom 0,02 og 2,66 for å tvinge RTP inn i vinduet. Det gjorde at en «3 like» på Depth Charge betalte 2 % av det paytable viste. Nå: én `payScale` per automat, utledet fra målt rå-RTP, dokumentert i `SLOT_MATH_TUNING`.
2. **Utbetalingshalen var ucertifiserbar.** `ways x multiplikator` ble multiplisert ukontrollert (opptil 36 × 27 = 972x på én linje). En enkelt gevinst kunne dominere RTP fullstendig, som gjorde at 400 000 spinn fortsatt ga ±3 prosentpoeng. Nå er begge faktorene sub-lineære og takbegrenset (`1 + min(3, log2(ways)*0.45)` og `min(4, mult)`), og kaskade/orb-multiplikatorer er taket til 8x/20x.
3. **Treffraten var aldri designet.** Den varierte fra 11,4 % (Ruby 777) til 65,8 % (Iron Spur) fordi den falt ut av symbolvektene. Nå er min-match per tier (`lowFrom`/`highFrom`), vekter og stepper-linjer (5 → 21) eksplisitte designparametere, løst per automat. Paytable viser faktisk min-match (f.eks. «4x / 5x / 6x» for lavsymboler), ikke en标准 3x-etikett.
4. **Bonusfrekvensen var 10x for lav.** 1 av 550–2 000 spinn. Nå 1 av 88–122, med scatter-vekten løst med log-bisection per automat.
5. **Feature Pass kunne ikke trigge.** Se §6.1.

---

## 4. Økonomi og juksesikring (`js/economy.js`)

| Regel | Implementasjon | Test |
| :--- | :--- | :--- |
| Startkapital nøyaktig 2 500 | `GAME_CONFIG.STARTING_CHIPS` + sanitering ved boot | ✔ `test_deterministic` |
| Ingen refresh-farming | Innsats trekkes og **flushes synkront** før hjulene går; gevinst flushes umiddelbart | ✔ reload-test: 2 500 → 2 000, overlever refresh |
| Ingen NaN/Infinity/negativ saldo | `toChips()` + `safeWin()` avviser alt ikke-endelig; korrupt profil repareres | ✔ 6 invarianter |
| Dobbelt-henting daglig bonus | In-flight-lås i `claimDaily` + replay-vern i adapteren | ✔ to samtidige kall gir én utbetaling |
| Streak 24 t / 48 t / dag 7 | 24 t cooldown, > 48 t nullstiller til dag 1, dag 7 = Mega Wheel | ✔ simulert klokke over 3 døgn |
| Klokkemanipulering | `now < lastClaimAt` → `CLOCK_SKEW`, ingen utbetaling | ✔ |
| Selv-verving | `normalized === ownCode` avvises både i adapter og i `?ref=`-flyten | ✔ `SELF_REFERRAL` |
| Verving utløses én gang ved Level 2 | `_completePendingReferral` nuller pending og setter `redeemedReferralCode`; andre forsøk gir `ALREADY_REDEEMED` | ✔ betaler 15 000 + 15 min 2x XP nøyaktig én gang |
| VIP-låser (7 automater) | `cab.isLocked` sjekkes i `requestSpin`, `toggleAutoSpin`, `buyFeaturePass`, `changeBet`, `setMaxBet`, VR-laser og Floor Map | ✔ nivå 4 → låst, nivå 5 → åpen |
| BackendAdapter | Rene async-grensesnitt (`loadProfile`, `syncProfile`, `claimDailyCheckIn`, `redeemReferral`, `createCheckoutSession`, `validateReceipt`) med `supabase_edge`-modus som feiler høyt i stedet for å falle tilbake til localStorage | ✔ |

`BackendAdapter` er eneste sted som snakker med lagring/betaling. Å bytte til Supabase + Stripe / Meta Horizon Billing krever kun å peke `supabaseUrl` mot Edge Functions — signaturer, feilhåndtering og kvitteringsvalidering er på plass.

---

## 5. Meta Quest 72–90 FPS, VRAM og kollisjoner

### 5.1 Rendering
| Tiltak | Status |
| :--- | :--- |
| `EffectComposer` | **0 forekomster** i kjørende kode (kun nevnt i en kommentar) |
| `new THREE.Vector3/Matrix4/Quaternion/Box3/Raycaster` i animasjonsløkken | **0** — alt er modulnivå- eller konstruktørallokert. `Box3` brukes kun ved bygging av kolliderere |
| Aktiv automat | Full framerate mens den spinner/feirer |
| Inaktiv automat | Maks 1 canvas-oppdatering per 4. frame |
| Helt inaktiv automat (IDLE, ingen FX) | **Tegnes ikke i det hele tatt** — sparer både 1024²-tegning og 4 MB teksturopplasting |
| Bakgrunns-prefetch av hi-res | **Fjernet** — den lastet nye teksturer hver 4. frame og tvang LRU-en til å kaste dem igjen |
| Raycast | Hover: hvert 3. frame + ved pekerbevegelse. VR-laser: hvert 2. frame |
| Planar refleksjon | Slås automatisk av i WebXR (`reflector.visible = !presenting`) |

### 5.2 VRAM (målt i ekte Chrome, `scripts/verify_browser.mjs`)
- Basis: **85 teksturer** ved boot.
- Etter å ha åpnet og forlatt **10 ulike automater på rad**: maks **93**, og **3** hi-res samtidig — aldri mer.
- Etter at alle er forlatt og LRU tømt: **91** (det er de 3 cachede hi-res-canvasene + Reflector-RT), altså **+6 og flatt** — ingen lekkasje, ingen monoton vekst (prøvene gikk 90, 90, 90, 93, 92, 91, 90, 93, 92, 91).
- Mynter: 180 spawnet → **0 aktive** etter 8 simulerte sekunder. `clearCoinRain()` kjøres også når spilleren forlater automaten.

### 5.3 Kollisjoner
- **38 kolliderere**, alle med målte `Box3`-grenser: 4 yttervegger, 8 søyler, 2 alcove-stolper, 2 VIP-fløyelsnor, 2 skranker, 20 kabinetter.
- `PLAYER_RADIUS = 0.45` som én konstant for alle tester.
- Akse-separert AABB-glidning: X løses mot gjeldende Z, deretter Z mot løst X, og posisjonen dyttes alltid **ut** til den siden spilleren kom fra. Tunnelling er dermed umiddelig så lenge forrige posisjon var gyldig.
- **5 913 fuzz-posisjoner** over hele hallen: **0** endte inni en kolliderer.
- Alle 20 automater kan betjenes på **1,19–1,55 m** fra kabinettets senter, dvs. helt inntil fronten uten å gå gjennom.

### 5.4 VR / PC / iPad
- Venstre spak beveger i kameraretning (`getWorldDirection` projisert ned), høyre spak gir **30° snap-turn** som kompenserer `playerRig.position` med differansen mellom kameraets verdenposisjon før og etter rotasjonen — kameraet står stille i verden.
- Inn/ut av VR: desktop-yaw overføres til riggen ved `sessionstart` og tilbake ved `sessionend`, så spilleren aldri spinner.
- Alle 2D-touch-elementer skjules 100 % ved `renderer.xr.isPresenting` (`body.xr-presenting` skjuler HUD, joystick og modaler).
- Modaler blokkerer nå verdensinput: WASD/SPACE/E ignoreres mens en modal er åpen (tidligere kunne spilleren gå og spinne bak Chip Vault).
- iPad: multi-touch spak + drag-look samtidig, `touch-action: none` og `user-scalable=no` hindrer Safari-zoom/rulling.
- EN/NO dekker HUD, modaler, paytable og VR `wristBoard`; RTP-verdien i paytable leses fra den kalibrerte modellen (ikke en plassholder).

### 5.5 Draw calls — viktigste gjenstående ytelsesrisiko
Målt: **2 168 draw calls / 165 000 triangler** på PC (med planar refleksjon). I VR slås refleksjonen av, men **~1 000 draw calls er fortsatt 3–5x over Quest-budsjettet** (realistisk tak ~200–400).

Årsak: hvert kabinett er bygget av 40–60 separate meshes, og knappene er 6-materiale-meshes (6 draw calls hver). **Dette er ikke rettet**, fordi oppdraget eksplisitt forbyr endringer i 3D-kabinettmodellene. Anbefalt neste steg: slå sammen statisk geometri per kabinett med `BufferGeometryUtils.mergeGeometries` (beholder materialer og utseende, kutter draw calls med ~80 %), eller bruk `BatchedMesh`. Inntil det er gjort kan ikke 72 FPS garanteres på Quest 2.

---

## 6. Feil funnet og rettet

1. **Feature Pass spiste 18 % av kjøpene (kritisk).** Piston Wilds, Detonator Wilds og Subway-vogner overskrev de garanterte scatter-symbolene som ble plassert *før* motormodifikatorene. På Iron Spur trigget bare **82 %** av kjøpte bonuser. Garanterte scatters stemples nå *etter* motoren, og triggraten er **100 %** (verifisert med 400 kjøp per automat).
2. **Dobbelt-henting av daglig bonus.** To raske klikk (eller to faner) kunne begge lese `lastCheckInAt = 0` og begge betale. Nå: in-flight-lås + replay-vern.
3. **Klokke-tilbakespoling ga utbetaling.** `now - last` ble negativ → tolket som «lenge siden». Nå `CLOCK_SKEW`.
4. **NaN-forgiftning av saldo.** `addChips(NaN)` gjorde saldoen `NaN` permanent. Alle transaksjoner går nå gjennom `toChips()`.
5. **Feature Pass-prisingen var ikke kalibrert.** Prisen var fast 80x/250x uansett automat, som ga bonus-buy-RTP fra 70 % til 335 %. Prisen utledes nå fra modellens forventede bonusgevinst, og er etterjustert mot en 1 mill. spinn-audit.
6. **Kollisjonssystemet hadde «vegg = stopp».** Den gamle koden forkastet hele bevegelsen ved treff, som ga hakkete og fastlåste hjørner. Nå glir spilleren langs veggen.
7. **Bakgrunnsautomater spilte lyd.** Hjulstopp- og near-miss-lyd ble spilt for alle 20 automatene. Nå kun for den spilleren sitter ved.
8. **Bonusrunde fortsatte usett etter EXIT TO HALL.** Automaten spilte videre i bakgrunnen. Nå fryses runden og gjenopptas når spilleren setter seg igjen.
9. **SPIN/EXIT midt i feiring.** Resultatet konsumeres nå nøyaktig én gang (`_pendingOutcome = null`), med re-entrancy-vern og en validert tilstandsmaskin (`IDLE → SPINNING → EVALUATING → BONUS → PAYOUT → IDLE`). FSM-brudd telles og var **0** i QA.

---

## 7. Deterministisk verifisering

| Kjøring | Resultat |
| :--- | :--- |
| `node --check` på alle 11 JS-moduler | **11 / 11 OK** |
| `scripts/test_deterministic.mjs` | **192 / 192** invarianter, 12 000 fuzz-spinn |
| `scripts/sim_rtp.mjs --spins=1000000` | 20 / 20 i RTP-vinduet, 20 / 20 i treffrate-vinduet, 8 / 8 Overdrive |
| `scripts/verify_browser.mjs` (headless Chrome) | **0** konsollfeil, **0** exceptions, **0** HTTP ≥ 400, **0** nettverksfeil. Boot 11,6 s. 0 FSM-brudd. 0 kollisjonsbrudd. 0 aktive mynter etter feiring. 3 hi-res teksturer maks. |

Merk: `fps`-tallet i QA-rapporten (2) er **SwiftShader programvare-rendering** i headless Chrome og sier ingenting om Quest-ytelse. Det som betyr noe er draw calls, teksturbudsjett og at inaktive automater ikke tegnes — se §5.

---

## 8. Gjenstående risiko (ærlig liste)

1. **Draw calls (§5.5)** — må batches for å nå 72 FPS på Quest 2. Krever endring i kabinettbyggeren, som oppdraget fredet.
2. **Maksgevinst-tallet i katalogen** (30 000x–50 000x) er et tak modellen ikke kan nå. Enten vis det kalibrerte taket, eller legg inn en mekanikk som kan nå capen.
3. **Monte-Carlo-restavvik.** Kalibreringen har < 0,35 % relativ feil; verifiseringen på 1 mill. spinn har ca. ±0,8 prosentpoeng. Tallene i §2 er derfor innenfor vinduet, men ikke bevis for 0,1 % presisjon — det krever 10–100 mill. spinn per automat eller eksakt enumerasjon.
4. **Supabase-endepunktene er ikke implementert** — adapteren feiler høyt og riktig, men selve Edge Functions må skrives før ekte penger kan flyttes.

---

# RUNDE 2 — DRAW CALLS, ÆRLIG MAX WIN OG GITHUB PAGES

## R2.1 Draw calls: hva som ble målt og hva som ble gjort

Målt med `scripts/drawcalls.mjs` (headless Chrome, kamera i spawn-posisjon, hele hallen i frustum — det verste tilfellet):

| Måling | Før | Etter | Endring |
| :--- | ---: | ---: | ---: |
| **PC-visning** (planrefleksjon på) | 3 828 | **855** | **−78 %** |
| **VR / per øye** (refleksjon av, som i WebXR) | 2 629 | **554** | **−79 %** |
| Stereoframe i Quest (2 øyne) | ~5 258 | **~1 108** | −79 % |
| Triangler (PC-visning) | 251 624 | 290 366 | +15 % (merget, ikke-indeksert) |
| Teksturer ved boot | 85 | 85 | uendret |

**Hva som ble fjernet:**

| Kilde | Før | Etter |
| :--- | ---: | ---: |
| Statiske kabinett-/hall-mesher | 738 | **98** sammenslåtte (per materiale) |
| Konsollknapper (108 mesher × 6 materialgrupper) | ~850 kall | **17 InstancedMesh → 34 kall** |
| Krystall-haloer i lysekronen | 16 sprites | **1 additiv Points** |
| Lykkehjul-pærer (16 unike materialer) | 16 kall | **2 InstancedMesh** |
| Sprites i scenen | 17 | **2** |
| Mesh-objekter i scenen | 1 038 | **293 + 19 instansierte** |
| Klikkbare kabinett-hylstre | 20 synlige | **20 usynlige raycast-proxyer** (geometrien er merget) |

**Hva som IKKE er endret:** alle materialer, alle `.webp`-teksturer, alle lys, alle farger, alle transformasjoner, alle animasjoner (spak, varsellys, 3D-hjul, tønnehjul, hengelås, lysekrone, pærejakt), alle 38 kollisjonsbokser og alle klikkflater. Verifisert i nettleser: **20/20** kabinetter treffes av en stråle, **6/6** knapperoller treffes med riktig `instanceId` → riktig kabinett.

**Målet på ≤ 250 ble ikke nådd.** Ærlig status: 554 per øye. Gulvet er strukturelt og består av:
- 20 unike, levende `1024²`-skjermer (hver med sin egen canvas-tekstur — kan ikke slås sammen uten teksturatlas som må oppdateres per frame),
- 20 unike marquee-teksturer,
- 17 instansierte knappebatcher (2 materialgrupper hver = 34 kall),
- 20 animerte spak-armer + 20 knapper, 7 hengelås-hologrammer, 8 varsellys,
- ~35 materialbatcher i hallen (hvert unike materiale = minst ett kall).

Neste steg for å komme under 250 er teksturatlas for marquees (20 → 1) og for de 20 skjermene (20 → 1, med sub-rekt-oppdatering), samt instansiering av spak/hengrelås. Det er anslått til −120 kall, men ble ikke gjort i denne runden fordi det krever at skjermoppdateringen skrives om.

## R2.2 Ærlig MAX WIN — hvert tall er matematisk oppnåelig

`computeMaxWinMult(slot)` i `js/slotMath.js` utleder taket fra selve betalingsformelen: `payMax × waysFactor(≤4) × multFactor(≤4) × globalMult(≤4) × antall samtidige vinnende rader`, multiplisert med maskinens `payScale`. Ingen spinn kan overstige tallet, og det vises nå tre steder: på kabinettets toppskjerm (`MAX WIN …` i subtitle-linjen), i paytable og i Floor Map.

| # | Automat | Gammel MAX WIN | **Ny (verifisert tak)** |
| :---: | :--- | ---: | ---: |
| 01 | Cellblock 99: Lockdown | 30 000x | **12 100x** |
| 02 | Blast Shaft 666 | 40 000x | **2 200x** |
| 03 | Codex of the Sun King | 5 000x | **5 300x** |
| 04 | Aether Spire | 10 000x | **2 600x** |
| 05 | Iron Spur: No Mercy | 25 000x | **1 600x** |
| 06 | Anarchy Alley | 35 000x | **7 100x** |
| 07 | Velvet Patisserie | 8 000x | **2 500x** |
| 08 | Chroma Flux | 2 500x | **6 500x** |
| 09 | Fjord Trawler | 5 000x | **1 600x** |
| 10 | Jade Ziggurat | 6 500x | **10 000x** |
| 11 | Frostfang Ridge | 5 000x | **4 600x** |
| 12 | Red Mesa Stampede | 12 000x | **1 000x** |
| 13 | Ruby 777 Heritage | 2 500x | **1 400x** |
| 14 | Sovereign Fortune Wheel | 8 000x | **4 000x** |
| 15 | Neon Syndicate | 20 000x | **9 200x** |
| 16 | Ward 13: Blackout | 35 000x | **22 100x** |
| 17 | Depth Charge: Steel Hull | 40 000x | **1 000x** |
| 18 | Wasteland Hoarder | 45 000x | **25 000x** |
| 19 | Dustwood Gallows | 50 000x | **4 400x** |
| 20 | Obsidian Crown Penthouse | 10 000x | **1 700x** |

Jade Ziggurat og Wasteland Hoarder er klemt ned til 10 000x / 25 000x for å holde de avtalte båndene; taket ligger fortsatt over alt motoren kan produsere, så ingen gevinst avskjæres.

## R2.3 Verifisering etter endringene

| Test | Resultat |
| :--- | :--- |
| `node scripts/sim_rtp.mjs --spins=1000000` | **0 brudd**: alle 20 i 94,44–96,15 %, treffrate 20,3–32,6 %, bonus 1/88–1/122, Overdrive 8/8, Feature Pass 8/8 |
| `node scripts/test_deterministic.mjs` | **192 / 192** |
| Headless Chrome (`scripts/verify_browser.mjs`) | **0** konsollfeil, **0** exceptions, **0** HTTP ≥ 400, **0** nettverksfeil. Boot 7,1 s |
| VRAM | 85 teksturer ved boot → maks 91 under 10 automatsykluser, **3** hi-res, +5 etter tømming |
| Kollisjoner | 5 913 fuzz-posisjoner → **0** inni en kolliderer; 20/20 kabinetter på 1,19–1,55 m |
| Klikkbarhet | **20/20** kabinett-stråler, **6/6** knappestråler med riktig kabinett |
| Mynter | 180 → **0** aktive |
| FSM | **0** brudd |

## R2.4 GitHub Pages-klar

- Alle stier i `index.html`, `css/` og `js/` er relative (`./assets/…`, `./js/…`) — verifisert med søk etter `src="/`, `href="/` og `url(/`: **0 treff**.
- `.nojekyll` ligger i roten (nødvendig for at `scripts/` og `js/` skal serveres uendret).
- **0** `.png` / `.jpg` / `.jpeg` / `.gif` i repoet.
- Ingen midlertidige filer i roten (genererte QA-filer slettes; skriptene ligger i `scripts/`).
- Repoet er klart for `git add -A && git commit`. **Forbehold:** draw-call-målet på 250 er ikke oppfylt (554 per øye) — se R2.1.

---

# RUNDE 3 — ≤ 250 DRAW CALLS PER ØYE, ATLASER OG RELEASE

## R3.1 Draw calls: 554 → 242 per øye

| Måling | Runde 2 | **Runde 3** | Siden start |
| :--- | ---: | ---: | ---: |
| **VR / per øye** (refleksjon av) | 554 | **242** | 2 629 → **242** (−91 %) |
| Stereoframe Quest (2 øyne) | ~1 108 | **~484** | −91 % |
| PC-visning (planrefleksjon på) | 855 | **374** | 3 828 → 374 (−90 %) |
| Triangler (PC / VR) | 290 366 | 306 524 / 205 154 | — |
| Teksturer ved boot | 85 | **51** | −40 % |
| Statiske materialbatcher | 98 | **38** | 738 mesher → 38 kall |
| Mesh-objekter i scenen | 293 | **138 + 25 instansierte** | 1 038 → 163 |

**De fire grepene:**

1. **Marquee-atlas** (`buildMarqueeAtlas`): alle 20 marquee-bilder pakkes i én `2048×640`-canvas, UV-ene til alle 20 marquee-flatene remappes og slås sammen til **1 mesh = 1 draw call**. De 20 individuelle `1024×256`-teksturene `dispose()`-es (sparer ~20 MB VRAM og 34 teksturer ved boot).
2. **Skjerm-atlas** (`ScreenAtlas`): de 19 inaktive attract-skjermene tegnes fra én felles `2048×2048`-canvas med 20 fliser (sub-rektangeloppdatering når en bakgrunnsautomat tegnes på nytt) på **én sammenslått skjerm-mesh**. Den aktive automaten beholder sin egen `1024×1024`-live-skjerm, som flyttes til riktig kabinett og dyttes 4 mm fremover så den dekker atlasflisen uten z-fighting. **20 skjermer = 2 draw calls.**
3. **Fargebakt materialfletting**: i stedet for å gruppere per materiale (98 grupper) grupperes per *materialsignatur* (alt som påvirker shaderen, men ikke basisfargen), og hver kildematerialfarge bakes inn i en `color`-vertexattributt. 98 → **38 kall**, pixel-identisk.
4. **Instansiering**: 20 spaker (arm + kule) → **2 InstancedMesh**; 7 VIP-hengelås-hologrammer (kropp, bøyle, ring) → **3**, med `setColorAt`/per-instans matriser og skjult ved opplåsing; 8 varsellys-rotorer → **1**; VIP-lykkehjul og krone flettes internt i sin egen roterende gruppe; 20 aura-partikkelringer → **1** Points med vertex-farger; 16 lykkehjulspærer → 2; krystall-haloer 16 → 1.

**Uendret:** materialer, `.webp`-teksturer, lys, farger, animasjoner, de 38 kollisjonsboksene, RTP-matematikken, Max Win-tallene, FSM og økonomien. Raycast: **20/20** kabinetter og **6/6** knapperoller treffer fortsatt riktig kabinett (instanceId-oppslag).

## R3.2 Boot

Marquee-teksturene er borte fra opplastingen (51 mot 85 teksturer) og de 40 slot-bildene lastes nå **parallelt** med hallens 13 PBR-kart i stedet for sekvensielt (`Promise.all` i `index.html`).

## R3.3 Full regresjon

| Test | Resultat |
| :--- | :--- |
| `node --check` alle 12 JS-moduler | **OK** |
| `scripts/test_deterministic.mjs` | **192 / 192** |
| `scripts/sim_rtp.mjs --spins=1000000` | **0 brudd**, snitt-RTP 95,02 %, alle 20 i 94,44–96,15 % |
| `scripts/verify_browser.mjs` | **ok: true** — 242 kall/øye, 0 konsollfeil, 0 exceptions, 0 HTTP ≥ 400, 0 kollisjonsbrudd, 0 FSM-brudd, 0 mynter, 20/20 kabinett- og 6/6 knappe-raycast, skjerm-atlas aktiv |
| VRAM | 51 teksturer ved boot, maks 52, **3** hi-res, +1 etter 10 automater |

---

# RUNDE 4 — LYD-OVERHALING

## R4.1 Ingen støy, profesjonell master-bus (js/audio.js, 890 linjer)

- **All kontinuerlig støy er borte.** Ingen drone, ingen støyløkke, ingen loop-flagget støy. Støy brukes kun som korte (<130 ms) gatede bursts inne i perkussive SFX, og hver burst har alltid stop(). Når ingenting spilles er det helt stille.
- **Master-kjede:** musicGain / sfxGain / ambienceGain → DynamicsCompressorNode (−16 dB terskel, 3.4:1) → master → høyttaler, med **generert konvolusjonsrom** (1,9 s impuls, ingen fil) og et varmt stereo-delay (wet ~17 %). Alt sendes også til romklangen.
- **Ingen rå square/sawtooth:** verifisert i test (audio.js inneholder verken sawtooth eller square). Hver lyd er flerlags: sub-punch + transient/tekstur + harmonisk kropp gjennom lavpass, med klikkfrie lineære/eksponentielle envelopes.

## R4.2 Musikk og fjern-lyd

- **To kanaler + AV**, standardvolum **0,20**: Velvet Vegas Jazz (92 BPM, 104 i bonus) med Rhodes-akkorder Dm9 → G13 → Cmaj9 → A7 gjennom 1 100 Hz lavpass, kontrabass (320 Hz) og børste-tick; Obsidian Deep Lounge (110 BPM, 124 i bonus) med dyp basspuls og myke pads.
- **Bonus-modus** bytter til strammere bass/stab-puls; **Smart Ducking** senker musikken ~10 dB under fanfarer og Bonus Intro/Outro.
- **Ambience:** ett diskret, panorert kasino-øyeblikk hvert 7.–15. sekund (fjern 3-toners pling eller sjetongklikk) — ingenting løper kontinuerlig.

## R4.3 Nye/oppgraderte lydeffekter (44 metoder, alle feilfrie)

| Mekanikk | Lyd |
| :--- | :--- |
| Knapp / Bet ± / Max Bet | mekanisk klikk + sub-thud, toneheving på +, senking på − |
| Spin start | mekanisk kick + luftig hjulakselerasjon |
| Hjulstopp | 140 → 45 Hz THUNK på 65 ms + dempet klikk, pitch stiger fra hjul 1 til 6 |
| Scatter | stigende gullgonge C5 → E5 → G5 (+C6) per scatter |
| Near-miss | hjerteslag-sub + metallisk shimmer |
| Gevinstteller | krystallklare myntklikk (2–3 kHz, 25–40 ms) som stiger i pitch |
| Fanfarer | WIN (arpeggio), BIG (messing + myntkaskade), MEGA/EPIC/GRAND (bass-drop + akkord + myntfontene + jackpot-bjelle) |
| Bonus | egen dramatisk intro og tilfredsstillende outro |
| Lockdown/Sawblade | jerngitter-smell, hengelås-knus, sagblad-shing, gnist-knepp |
| Excavation/Collector | lunte, kino-eksplosjon (sub + grus), sonar-ping, laser-zap, fiske-splash |
| Piston/Duel | trykkluft-puff + stempelslag per nudge, revolver-hane + skudd + rikosjett |
| Sky-Drop/Lightning | krystall-treff, klyngeknus, torden |
| Book/Collector/Shifting | bokside-blaff, harpe-glissando, vannplask, mekanisk ruteskift |
| Stepper/Wheel/Arctic | tønne-klakk per hjul, 777-bjelle, pinne-tikk på lykkehjulet, isklokker |

## R4.4 Kontroller og verifisering

- **2D HUD:** lydknappen åpner en Audio-modal med musikkkanal (Jazz / Lounge / AV), musikkvolum, SFX-volum og Mute All.
- **VR wristBoard:** to rader — DAILY/LANG og musikk/SFX/MUTE, alle med egne laser-treffflater.
- Alt lagres i localStorage (obsidian_crown_audio_v1) og gjenopptas ved reload.
- **scripts/test_deterministic.mjs: 272/272** (nye tester: ingen loop/square/saw/externe filer, kompressor + konvolusjon + tre busser, alle SFX-metoder finnes, volumnedklemming, mute, persistens).
- **scripts/verify_browser.mjs: ok — 44/44 SFX kalt uten feil**, kanalbytte virker, **242 VR draw calls per øye** (uendret), 0 konsollfeil, 0 exceptions, 0 HTTP ≥ 400, 0 kollisjons-/FSM-brudd.

## R4.5 Kritiske lydfiks - all stoykilde fjernet

- **Null stoykilder i hele js/audio.js:** createBufferSource = 0, AudioBufferSourceNode = 0, og det finnes ikke lenger noen noise-buffer, noise-impuls eller "_noiseBurst". Alle perkussive transienter er laget av to korte, resonante sintone-partialer (highpass 2-3,5 kHz) - klikk og tick uten bredbånds-sus.
- **Romklangen er tonal:** konvolusjons-impulsen bygges av deterministiske, dempende partialer (110-660 Hz) i stedet for tilfeldig stoy, sa reverb kan aldri tilfore hiss.
- **Musikken spiller faktisk:** startMusic() / isMusicPlaying() / getScheduledNoteCount() er eksponert, AudioContext resumes og en statechange-lytter restarter scheduleren. Headless Chrome maler 671 skedulerte noter pa 1,4 s med ctx.state = "running".
- **Musikk:** standard musicGain 0.22, Rhodes-attack 0.04 s / release 1.4 s gjennom lowpass 1 100 Hz, kontrabass lowpass 320 Hz, borste-tick highpass 6 500 Hz (16 ms, gain 0.024). To kanaler + OFF, Smart Ducking -10 dB.
- **Kontroller:** Music (kanal + volum), Casino SFX (av/på + volum) og Mute All i 2D-modalen og pa VR-wristboard, alt lagret i localStorage.
- **Verifisert:** 275/275 deterministiske tester, browser-QA ok med 242 VR draw calls, 44/44 SFX uten feil, 0 konsollfeil.
