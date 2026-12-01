# PLAN.md — OBSIDIAN CROWN VR CASINO

## Arkitektur & Leveransekontrakt
- **Plattform & Mål:** Statisk AAA WebXR / Desktop / iPad 3D Social Casino Web-applikasjon på **GitHub Pages** (`https://fredrikrellingsen-debug.github.io/obsidian-crown-vr-casino/`), bygget på modulære ES-filer + lokalt vendret **Three.js r170** (`/mrdoob/three.js` verifisert med Context7) og `Reflector.js` (`0` eksterne CDN-avhengigheter, `0` hotlinks).
- **Verktøy-radar (Fase 0):** `github-mcp-server` (`push_files`, `list_commits`), `context7_context7` (`resolve-library-id`, `query-docs` for `/mrdoob/three.js`), headless Chromium CDP (`scripts/verify_browser.mjs`, `visual_qa.mjs`), `check_assets_and_links.py`, `watchdog_check.py`, `node v26.13.1` og `Python 3.12.10`. `0` hemmeligheter eksponert.
- **Ufravikelige rammer:**
  - **246 VR draw calls per øye** (`< 250`) og `0` `EffectComposer` skal bevares uendret (ingen nye 3D-mesher eller ekstra `Light`-noder i scenen).
  - **Sertifisert ~95 % RTP-matematikk (`js/slotMath.js`)** og `.webp`-kunstfiler røres ikke.
  - Pre-allokerte `Vector3`, `Matrix4`, `Quaternion`, `Euler` og `Raycaster` uten per-frame allokeringer (`0` GC-spikes).

## Selvstendige valg og antagelser (Runde 5 — Lys, Kamerahøyde, Musikk & 20 Maskin-lydverdener)
1. **Stående kamerahøyde & gangfølelse (`js/engine.js`):** Kabinettene i hallen er `2,92–4,20 m` høye (`marquee` på `2,52 m`, skjerm-senter på `1,52–1,75 m`). `eyeHeight` løftes fra `1.66` til `2.08` m på PC/nettbrett (og `+0.34 m` rig-offset i WebXR `local-floor`), FOV åpnes fra `62°` til `68°`, start-`pitch` settes til `0.0`, `exitCabinetFocus()` nullstiller alltid `pitch` til horisonten, og jevn ganghastighet (`5.2` / `7.6 m/s`) med diskret menneskelig steg-bevegelse (`prefers-reduced-motion`-sikret, kun utenfor VR) fjerner følelsen av å krabbe på gulvet.
2. **Varm Vegas-luksusbelysning (`js/engine.js`, `js/casinoHall.js`):** Uten å legge til nye lyskilder økes `toneMappingExposure` (`1.12 -> 1.48`), `environmentIntensity` (`1.28 -> 1.90`), `HemisphereLight` (`0.24 -> 1.15`), fysikalsk `PointLight`-candela (`68–145`, `distance 25–40`, `decay 1.18–1.28`), lysere 1K PMREM-softbokser, løftet lysekrone (`y = 9.18`) og opplyste marmor-/teppe-/veggmaterialer, mens `FogExp2` reduseres fra `0.025` til `0.009`.
3. **Umiddelbar og hørbar kasinomusikk (`index.html`, `js/engine.js`, `js/audio.js`):** Første brukerhandling uansett type (`WASD`-tastetrykk, musedrag på canvas, touch eller VR-kontroller) kaller `audio.startMusic()` umiddelbart. Standard musikkvolum settes til `0.50` (med skjemamigrering `schema: 2` fra eldre `0.20`/`0.22`-profiler i `localStorage`) og fyldig 8-takters FM-Rhodes, akustisk kontrabass, vibramellomspill og Deep Lounge-groove.
4. **20 unike maskin-lydverdener (`js/audio.js`, `js/slotEngine.js`):** Alle 20 `slot.id` i `SLOT_CATALOG` får egen dedikert akustisk profil i `MACHINE_PROFILES` (egen grunntone `rootMidi`, musikalsk skala, FM-klangfarge/waveshaper, mekanisk spinn-start, fysisk hjulstopp-materiale, scatter-klokker, velkomstmotiv `playMachineSelect` og tematiske gevinstfanfarer), utelukkende bygget på rene `sine`/`triangle`/FM-stemmer (`0` støy-buffere, `0` loops, `0` rå square/sawtooth).

## Modulstruktur (`owned_files`)
- `js/engine.js`, `js/casinoHall.js` — Ticket `T1` (Kamerahøyde `2.08`, FOV `68`, horisontal blikk-reset, stegfølelse, `onUserGesture` og varm Vegas-belysning med 242 VR draw calls).
- `js/audio.js` — Ticket `T2` (Hørbar 2-kanals Vegas-musikk `0.50`, `schema: 2` lydmigrering og 20 unike maskin-lydprofiler i `MACHINE_PROFILES`).
- `index.html`, `js/slotEngine.js` — Ticket `T3` (Global første-gestus musikkstart ved `WASD`/peker/touch/VR og `playMachineSelect` + profilsynk per automat).
- `scripts/test_deterministic.mjs`, `scripts/verify_browser.mjs` — Ticket `T4` (`/opt`-sjekk og utvidet QA for lys, kamerahøyde, gestus-opplåsing og 20 unike lydprofiler).

## Sjekkliste & Arbeidslogg
- [x] **Fase 1–4:** Grunnarkitektur, 20 automater, `242` VR draw calls og sertifisert ~95 % RTP.
- [x] **Fase 5 (`/sjef`):** Stående kamerahøyde (`2.08 m`), varm Vegas-belysning, umiddelbar kasinomusikk ved gang/blikk, 20 unike maskin-lydprofiler, uavhengig 4-plattforms visuell QA (`PASSED`, `0` feil) og live GitHub Pages-deploy.
