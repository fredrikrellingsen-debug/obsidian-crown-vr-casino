# PLAN.md — OBSIDIAN CROWN VR CASINO

## Arkitektur & Leveransekontrakt
- **Plattform:** Komplett, produksjonsklar AAA WebXR / Desktop / iPad 3D Social Casino Web-applikasjon (modulære ES-filer + lokalt vendret `Three.js r170` og `Reflector.js`, 0 eksterne CDN-avhengigheter, 0 hotlinks).
- **Ytelses- og VRAM-beskyttelse (Meta Quest WebXR 72–90 FPS):**
  - **Ingen `EffectComposer`** (100 % kompatibel med Meta Quest WebXR stereo framebuffer).
  - `THREE.ACESFilmicToneMapping` (`exposure = 1.12`) + 1K interiør-HDRI via `THREE.PMREMGenerator` i `scene.environment`.
  - Pre-allokerte `Vector3`, `Matrix4`, `Quaternion`, `Euler` og `Raycaster` uten per-frame allokeringer i `setAnimationLoop` (`0` GC-spikes).
  - **`SlotVRAMManager` (`js/symbolArt.js`):** Lazy-loader høyoppløst `1024x1024` `bg.webp` og `symbols.webp` ved fokus/nærhet og frigjør GPU-teksturer med `.dispose()` (med skarpt `256x256` `previewTex`-øyeblikksbilde for avstandsvisning) straks spilleren har flere enn **3 aktive automater** i VRAM-cache.
  - **Smart Canvas-oppdatering:** Aktiv automat oppdateres i `60–90 FPS`; øvrige 19 automater oppdateres rullerende (maks 1 bakgrunnsmaskin per 4. frame).
  - **Instanced 3D-gullmyntregn:** Pre-allokert `THREE.InstancedMesh` med fast pool på 180 fysiske 3D-gullmynter.

## Modulstruktur (`owned_files`)
- `index.html` — Inngangspunkt, lokal importmap, 2D HUD, spillepanel, modaler, iPad touch-kontroller og WebXR-oppstartsflyt.
- `css/style.css` — Obsidian/24K Gull/Karmosin Vegas-grensesnitt, responsiv layout for PC/iPad, skjules automatisk i aktiv VR (`xr-presenting`).
- `scripts/pack_slot_art.py` — Skreddersydd `.webp`-kunstpipeline som produserer `marquee.webp` (`1024x512`), `bg.webp` (`1024x1024`) og pikselpresist `4x3` `symbols.webp` (`1024x1024`, 12 ruter à `256x256` px med `0` blødning), verifiserer skarphet/sentrering og sletter rå `.png`/`.jpg`-filer umiddelbart.
- `js/config.js` — Konstanter, nivåtabell (Level 1–60), VIP-krav (`5, 10, 15, 20, 25, 35, 50`), økonomi, sjetongpakker og komplette EN/NO-oversettelser.
- `js/economy.js` — Startsaldo (`2 500 Chips`), XP/Level, 7-dagers sjekk-inn + Dag 7 Mega Bonus Wheel (`25 000–100 000` Chips), toveis venneverving (`CROWN-XXXX` + `?ref=`), Chip Vault (`3x First Purchase Bonus`) og produksjonsklar `BackendAdapter` (Supabase + Stripe / Meta Horizon Billing).
- `js/audio.js` — Romlig syntetisk WebAudio-motor med maskinspesifikke klangprofiler, metalliske hjulstopp, kaskadeskala, sirener, hjerterytme, eksplosjoner, sagkutt, myntklirr og fanfarer.
- `js/symbolArt.js` — `SlotVRAMManager` (`.webp`-lasting + maks-3 LRU `.dispose()` VRAM-vern) og `drawAtlasSymbol` (`4x3` `256x256` sprite-atlas).
- `js/slotCatalog.js` — Alle 20 originale, varemerkefrie spilleautomater (13 åpne fra Level 1 + 7 VIP-låste fra Level 5 til 50, fordelt på 5 unike kabinettarkitekturer `Type A`–`Type E`).
- `js/cabinetBuilder.js` — **5 unike skulpturerte 3D-kabinettmodeller** (`Type A` Imperial Temple, `Type B` Curved Neon Vista, `Type C` Classic Heritage Stepper med 3 ekte fysiske roterende 3D-tønnehjul, `Type D` Black Label Extreme Industrial med våpenstål `0.85/0.32`, nagler, metallgitter, 3D-kjettinger, varsellampe, Overdrive-vippebryter og Feature Pass, samt `Type E` Royal VIP Penthouse / 3D Fortune Wheel Topper + knuselig gullhengelås-hologram).
- `js/slotEngine.js` — Alle 10 spillmotorer kalibrert til **~95 % RTP** over 2 000 000 simulerte spinn (`100 000` per automat), hjulfysikk, Near-Miss Tease, Overdrive, Feature Pass og 3D-myntregn.
- `js/casinoHall.js` — Mørk, atmosfærisk Obsidian Crown Grand Hall med `.webp` PBR-marmor, planar gulvrefleksjon (`Reflector`), vevd teppe, 3-lags krystall-lysekrone, lyskjegler, buet Global Jackpot Ticker, Black Label Extreme Alcove, VIP High-Limit Lounge og Grand Cashier & 3D Daily Bonus Wheel.
- `js/engine.js` — WebXR/PC/iPad-renderer, PMREM HDRI, kontroller/laser/haptikk, snap-turn, kameraglidning og solide AABB-vegg/kabinettkollisjoner.
- `js/ui.js` — 2D HUD, spillekontroller, VR `wristBoard` på venstre håndledd, Butikk-, Daglig bonus-, Verve-, Paytable-, Feature Pass- og Owner Demo-modaler + øyeblikkelig EN/NO-bytte.

## Sjekkliste & Arbeidslogg
- [x] **Fase 1:** `.webp`-kunstpipeline (`scripts/pack_slot_art.py`) og Meta Quest LRU VRAM-beskyttelse (`SlotVRAMManager`, maks 3 aktive full-res automater)
- [x] **Fase 2:** Totalrenovering av Grand Hall (PBR `.webp`, `Reflector`, PMREM HDRI, lysekrone, buet ticker, VIP-losje, Black Label Alcove) og 5 unike 3D-kabinettmodeller (`Type A`–`Type E`)
- [x] **Fase 3 (Pulje 1–5):** Alle 20 originale spilleautomater med skreddersydd `marquee.webp`, `bg.webp` og `symbols.webp` (`< 148 KB` per fil) + visuell nettleser-QA på samtlige 20 maskiner
- [x] **Fase 4:** 2 000 000-spinn matematisk RTP-revisjon (`94,55 %–95,93 %`), sjekk av filhygiene (`0` PNG/JPG, totalt `8,58 MB` i `assets/`), full ende-til-ende regresjonstest (`0` konsollfeil, `0` 404), `FINAL_REPORT.md` og GitHub `main`-push
