// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/symbolArt.js
// Meta Quest WebP Texture Loader & LRU VRAM Guard (Max 3 Active Full-Res Slots)
// Lazy-loads 1024x1024 `bg.webp` + `symbols.webp` on proximity/focus and
// calls `.dispose()` + `.close()` when leaving & exceeding 3 cached machines!
// ============================================================================

import * as THREE from 'three';

const MAX_ACTIVE_SLOTS_IN_VRAM = 3;

export class SlotVRAMManager {
  constructor(maxAnisotropy = 8) {
    this.maxAnisotropy = maxAnisotropy;
    this.texLoader = new THREE.TextureLoader();

    // slotId -> { marqueeTex, previewCanvas, previewTex, hiResLoaded, loadingPromise,
    //             bgImg, symbolsImg, hiResCanvas, hiResCtx, hiResTex, lastUsedAt, cab }
    this.entries = new Map();
  }

  async initCatalogMarqueesAndPreviews(slotCatalog) {
    const tasks = slotCatalog.map(async (slot) => {
      const marqueeUrl = `./assets/slots/${slot.id}/marquee.webp`;
      const previewUrl = `./assets/slots/${slot.id}/preview.webp`;
      let marqueeTex = null;
      let marqueeImg = null;
      let previewSourceTex = null;

      if (slot.hasWebPArt) {
        const [marqueeRes, previewRes] = await Promise.allSettled([
          this.texLoader.loadAsync(marqueeUrl),
          this.texLoader.loadAsync(previewUrl)
        ]);
        if (marqueeRes.status === 'fulfilled' && marqueeRes.value) {
          marqueeTex = marqueeRes.value;
          marqueeTex.colorSpace = THREE.SRGBColorSpace;
          marqueeTex.anisotropy = this.maxAnisotropy;
          marqueeImg = marqueeTex.image;
        }
        if (previewRes.status === 'fulfilled' && previewRes.value) {
          previewSourceTex = previewRes.value;
        }
      }
      if (!marqueeTex) {
        // Fallback dark canvas marquee while slot batch is not yet generated
        const mc = document.createElement('canvas');
        mc.width = 512;
        mc.height = 256;
        const mctx = mc.getContext('2d');
        mctx.fillStyle = slot.palette.bgTop || '#0b0f1a';
        mctx.fillRect(0, 0, 512, 256);
        mctx.strokeStyle = slot.palette.primary || '#fbbf24';
        mctx.lineWidth = 6;
        mctx.strokeRect(8, 8, 496, 240);
        mctx.font = '900 30px "Cinzel", Georgia, serif';
        mctx.textAlign = 'center';
        mctx.fillStyle = '#ffffff';
        mctx.fillText(slot.name.toUpperCase(), 256, 134, 460);
        marqueeTex = new THREE.CanvasTexture(mc);
        marqueeTex.colorSpace = THREE.SRGBColorSpace;
        marqueeImg = mc;
      }

      // Lightweight 256x256 distant preview texture (only 256 KB VRAM!)
      const previewCanvas = document.createElement('canvas');
      previewCanvas.width = 256;
      previewCanvas.height = 256;
      if (previewSourceTex && previewSourceTex.image) {
        const pctx = previewCanvas.getContext('2d');
        pctx.drawImage(previewSourceTex.image, 0, 0, 256, 256);
        previewSourceTex.dispose();
        previewSourceTex = null;
      } else {
        this._drawInitialDistantPreview(previewCanvas, slot, marqueeImg);
      }

      const previewTex = new THREE.CanvasTexture(previewCanvas);
      previewTex.colorSpace = THREE.SRGBColorSpace;
      previewTex.anisotropy = Math.min(4, this.maxAnisotropy);

      this.entries.set(slot.id, {
        slot,
        marqueeTex,
        previewCanvas,
        previewTex,
        hiResLoaded: false,
        loadingPromise: null,
        bgImg: null,
        symbolsImg: null,
        bgGpuTex: null,
        symGpuTex: null,
        hiResCanvas: null,
        hiResCtx: null,
        hiResTex: null,
        lastUsedAt: 0,
        cab: null
      });
    });

    await Promise.all(tasks);
  }

  _drawInitialDistantPreview(canvas, slot, marqueeImg) {
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, slot.palette.bgTop || '#13182a');
    g.addColorStop(1, slot.palette.bgBot || '#05070e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    if (marqueeImg) {
      ctx.drawImage(marqueeImg, 4, 4, 248, 52);
    }

    // Crisp fallback reel grid preview (only used if preview.webp fails to load)
    const cols = slot.grid.cols || 5;
    const rows = slot.grid.rows || 3;
    const rowMask = Array.isArray(slot.grid.rowMask) ? slot.grid.rowMask : null;
    const gw = 236;
    const gh = 166;
    const cw = gw / cols;
    const ch = gh / rows;

    ctx.fillStyle = 'rgba(4, 6, 12, 0.86)';
    ctx.fillRect(10, 60, gw, gh);
    ctx.strokeStyle = slot.palette.primary || '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 60, gw, gh);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontPx = Math.max(9, Math.min(16, Math.floor(Math.min(cw, ch) * 0.42)));
    ctx.font = `800 ${fontPx}px system-ui, sans-serif`;

    for (let c = 0; c < cols; c++) {
      const colRows = rowMask ? rowMask[c] : rows;
      const yShift = ((rows - colRows) * ch) * 0.5;
      for (let r = 0; r < colRows; r++) {
        const x = 10 + c * cw;
        const y = 60 + yShift + r * ch;
        const sym = slot.symbols[(c * 2 + r + 4) % slot.symbols.length];
        const symColor = sym?.color || slot.palette.primary || '#fbbf24';
        ctx.fillStyle = 'rgba(10, 14, 26, 0.94)';
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
        ctx.strokeStyle = symColor + 'aa';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
        const label = (sym?.nameEn || '7').slice(0, 1).toUpperCase();
        ctx.fillStyle = symColor;
        ctx.fillText(label, x + cw * 0.5, y + ch * 0.52);
      }
    }

    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 235, 256, 21);
    ctx.fillStyle = slot.palette.primary || '#fbbf24';
    ctx.fillRect(0, 235, 256, 2);
  }

  bindCabinet(slotId, cab) {
    const entry = this.entries.get(slotId);
    if (!entry) return;
    entry.cab = cab;
    if (cab.screenMat) {
      cab.screenMat.map = entry.previewTex;
      cab.screenMat.needsUpdate = true;
    }
  }

  getEntry(slotId) {
    return this.entries.get(slotId) || null;
  }

  getMarqueeTexture(slotId) {
    return this.entries.get(slotId)?.marqueeTex || null;
  }

  async ensureHighResLoaded(slotId, onReadyCallback = null) {
    const entry = this.entries.get(slotId);
    if (!entry) return null;
    entry.lastUsedAt = performance.now();

    if (entry.hiResLoaded) {
      return entry;
    }
    if (entry.loadingPromise) {
      return entry.loadingPromise;
    }

    const bgUrl = `./assets/slots/${slotId}/bg.webp`;
    const symUrl = `./assets/slots/${slotId}/symbols.webp`;

    entry.loadingPromise = (async () => {
      if (entry.slot.hasWebPArt) {
        try {
          const [bgTex, symTex] = await Promise.all([
            this.texLoader.loadAsync(bgUrl),
            this.texLoader.loadAsync(symUrl)
          ]);
          bgTex.colorSpace = THREE.SRGBColorSpace;
          symTex.colorSpace = THREE.SRGBColorSpace;
          bgTex.anisotropy = this.maxAnisotropy;
          symTex.anisotropy = this.maxAnisotropy;

          entry.bgGpuTex = bgTex;
          entry.symGpuTex = symTex;
          entry.bgImg = bgTex.image;
          entry.symbolsImg = symTex.image;
        } catch {
          entry.bgImg = null;
          entry.symbolsImg = null;
        }
      }

      const hiCanvas = document.createElement('canvas');
      hiCanvas.width = 1024;
      hiCanvas.height = 1024;
      const hiTex = new THREE.CanvasTexture(hiCanvas);
      hiTex.colorSpace = THREE.SRGBColorSpace;
      hiTex.anisotropy = this.maxAnisotropy;

      entry.hiResCanvas = hiCanvas;
      entry.hiResCtx = hiCanvas.getContext('2d');
      entry.hiResTex = hiTex;
      entry.hiResLoaded = true;
      entry.loadingPromise = null;
      entry.lastUsedAt = performance.now();

      if (entry.cab && entry.cab.screenMat) {
        entry.cab.screenMat.map = hiTex;
        entry.cab.screenMat.needsUpdate = true;
      }
      if (onReadyCallback) onReadyCallback(entry);
      return entry;
    })();

    return entry.loadingPromise;
  }

  /**
   * Enforces max 3 full-res 1024x1024 slot machines in VRAM simultaneously.
   * Snapshots 256x256 preview and calls .dispose() on evicted GPU textures!
   */
  enforceVRAMLruLimit(protectedIds = new Set()) {
    const loaded = [];
    for (const [id, entry] of this.entries.entries()) {
      if (entry.hiResLoaded) loaded.push({ id, entry });
    }
    if (loaded.length <= MAX_ACTIVE_SLOTS_IN_VRAM) return;

    loaded.sort((a, b) => a.entry.lastUsedAt - b.entry.lastUsedAt);

    for (const item of loaded) {
      if (loaded.filter((x) => x.entry.hiResLoaded).length <= MAX_ACTIVE_SLOTS_IN_VRAM) break;
      if (protectedIds.has(item.id)) continue;
      this.evictSlotVRAM(item.id);
    }
  }

  evictSlotVRAM(slotId) {
    const entry = this.entries.get(slotId);
    if (!entry || !entry.hiResLoaded) return;

    // Capture crisp 256x256 snapshot into distant previewCanvas before freeing 1024x1024 resources
    if (entry.hiResCanvas) {
      const pctx = entry.previewCanvas.getContext('2d');
      pctx.clearRect(0, 0, 256, 256);
      pctx.drawImage(entry.hiResCanvas, 0, 0, 256, 256);
      entry.previewTex.needsUpdate = true;
    }

    if (entry.cab && entry.cab.screenMat) {
      entry.cab.screenMat.map = entry.previewTex;
      entry.cab.screenMat.needsUpdate = true;
    }

    if (entry.hiResTex) {
      entry.hiResTex.dispose();
      entry.hiResTex = null;
    }
    if (entry.bgGpuTex) {
      entry.bgGpuTex.dispose();
      entry.bgGpuTex = null;
    }
    if (entry.symGpuTex) {
      entry.symGpuTex.dispose();
      entry.symGpuTex = null;
    }

    entry.bgImg = null;
    entry.symbolsImg = null;
    entry.hiResCanvas = null;
    entry.hiResCtx = null;
    entry.hiResLoaded = false;
  }

  getActiveHiResCount() {
    let n = 0;
    for (const e of this.entries.values()) {
      if (e.hiResLoaded) n++;
    }
    return n;
  }
}

/**
 * Draws symbol `atlasIndex` (0..11) from a 1024x1024 4x3 WebP sprite atlas
 * (each cell exact 256x256 px) onto target 2D canvas context.
 */
export function drawAtlasSymbol(ctx, symbolsImg, atlasIndex, dx, dy, dw, dh) {
  if (!symbolsImg) return false;
  const idx = Math.max(0, Math.min(11, atlasIndex | 0));
  const sx = (idx % 4) * 256;
  const sy = Math.floor(idx / 4) * 256;
  ctx.drawImage(symbolsImg, sx, sy, 256, 256, dx, dy, dw, dh);
  return true;
}