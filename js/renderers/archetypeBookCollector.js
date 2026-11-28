// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypeBookCollector.js
// ARCHETYPE E: GOLDEN BOOK, CAPTAIN COLLECTOR & SHIFTING CYBER WAYS
//   - `#03 Codex of the Sun King`: Giant 3D-shaded Open Golden Book Ceremony
//     flipping pages to pick the Special Expanding Symbol + sequential
//     left-to-right bottom-to-top solid gleaming 24K gold reel expansions!
//   - `#09 Fjord Trawler`: Braided rope & Nordic pine frame, 4-stage Captain
//     Trail (+10 Spins & 2x -> 3x -> 10x), and sequential glowing fishing lines!
//   - `#15 Neon Syndicate`: Dynamic 2–7 variable-height cells per column +
//     horizontal right-to-left sliding top Cyber Tracker reel!
//   - `#08 Chroma Flux`: Iridescent rainbow wave expansion + Crystal Sticky Respin!
//   - `#12 Red Mesa Stampede`: Stacked Mustangs + compounding 2x × 3x Wild slams!
// ============================================================================

import { formatCompact } from '../config.js';
import { drawAtlasSymbol } from '../symbolArt.js';
import {
  drawArchetypeHeaderAndFrame,
  drawStorySymbol,
  drawWinConnectorBeamsAndTicker,
  drawNearMissSpotlight
} from './sharedFX.js';

function drawOpenGoldenBookCeremony(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  const lang = m._lang || 'en';
  const prog = Math.min(1, 1 - m.bookCeremonyTimer / 1.9);
  const locked = prog >= 0.70;
  const relicSym = slot.symbols.find((s) => s.id === m.chosenRelicId) || slot.symbols[6];
  const flipSymIdx = locked ? relicSym.atlasIndex : (Math.floor(elapsed * 18) % 8);

  ctx.save();
  ctx.fillStyle = 'rgba(6, 4, 2, 0.88)';
  ctx.fillRect(28, 122, S - 56, 748);

  // Radiant solar rays behind the open 3D Golden Book
  ctx.save();
  ctx.translate(512, 475);
  for (let r = 0; r < 16; r++) {
    const a = (r / 16) * Math.PI * 2 + elapsed * 0.8;
    ctx.fillStyle = r % 2 === 0 ? 'rgba(253, 224, 71, 0.16)' : 'rgba(245, 158, 11, 0.06)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 440, Math.sin(a) * 440);
    ctx.lineTo(Math.cos(a + 0.16) * 440, Math.sin(a + 0.16) * 440);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Giant 3D-shaded Open Golden Codex Book (left & right parchment pages + jeweled gold cover)
  const bx = 152;
  const by = 225;
  const bw = 720;
  const bh = 460;

  // Heavy 24K Gold Cover & Spine
  ctx.fillStyle = '#78350f';
  ctx.fillRect(bx - 16, by - 14, bw + 32, bh + 32);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 6;
  ctx.strokeRect(bx - 16, by - 14, bw + 32, bh + 32);

  // Left Page (Ancient Solar Hieroglyphs)
  const leftG = ctx.createLinearGradient(bx, by, bx + bw * 0.5, by);
  leftG.addColorStop(0, '#fef3c7');
  leftG.addColorStop(0.88, '#fde68a');
  leftG.addColorStop(1, '#b45309');
  ctx.fillStyle = leftG;
  ctx.fillRect(bx, by, bw * 0.5 - 4, bh);

  // Right Page (Symbol Selector!)
  const rightG = ctx.createLinearGradient(bx + bw * 0.5, by, bx + bw, by);
  rightG.addColorStop(0, '#b45309');
  rightG.addColorStop(0.12, '#fde68a');
  rightG.addColorStop(1, '#fef3c7');
  ctx.fillStyle = rightG;
  ctx.fillRect(bx + bw * 0.5 + 4, by, bw * 0.5 - 4, bh);

  // Animated flipping parchment page leaf!
  if (!locked) {
    const flipW = Math.cos((elapsed * 18) % Math.PI) * (bw * 0.44);
    ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
    ctx.fillRect(bx + bw * 0.5, by + 8, flipW, bh - 16);
  }

  // Left page sacred text & sun emblem
  ctx.textAlign = 'center';
  ctx.font = '900 28px "Cinzel", Georgia, serif';
  ctx.fillStyle = '#78350f';
  ctx.fillText('SACRED CODEX', bx + bw * 0.25, by + 90);
  ctx.font = '800 21px Georgia, serif';
  ctx.fillStyle = '#92400e';
  ctx.fillText(`${m.freeSpinsTotal || 10} FREE SPINS`, bx + bw * 0.25, by + 145);
  drawAtlasSymbol(ctx, vramEntry.symbolsImg, 9, bx + bw * 0.25 - 85, by + 185, 170, 170);
  ctx.font = '800 18px Georgia, serif';
  ctx.fillText('EXPANDS FULL REEL', bx + bw * 0.25, by + 402);

  // Right page flipping / locked Special Expanding Symbol!
  const symScale = locked ? 1 + 0.1 * Math.sin(elapsed * 16) : 0.94;
  const rs = 210 * symScale;
  const rx = bx + bw * 0.75 - rs * 0.5;
  const ry = by + 115 + (210 - rs) * 0.5;
  drawAtlasSymbol(ctx, vramEntry.symbolsImg, flipSymIdx, rx, ry, rs, rs);

  if (locked) {
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 5;
    ctx.strokeRect(rx - 8, ry - 8, rs + 16, rs + 16);
  }

  const chosenName = lang === 'no' ? relicSym.nameNo : relicSym.nameEn;
  ctx.font = '900 23px "Cinzel", Georgia, serif';
  ctx.fillStyle = locked ? '#b45309' : '#78350f';
  ctx.fillText(locked ? `CHOSEN: ${chosenName.toUpperCase()}` : 'SELECTING RELIC...', bx + bw * 0.75, by + 392, 320);

  // Bottom ribbon
  ctx.font = '900 32px "Cinzel", Georgia, serif';
  ctx.fillStyle = '#fde047';
  ctx.fillText(
    locked ? `✦ ${chosenName.toUpperCase()} EXPANDS IN SOLID 24K GOLD! ✦` : '✦ THE SACRED CODEX OPENS... ✦',
    512,
    760,
    880
  );
  ctx.restore();
}

export function renderBookCollectorArchetype(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  const lang = m._lang || 'en';
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  // Center-Screen Open 3D Golden Book Ceremony on Codex of the Sun King!
  if (slot.id === 'codex-sun-king' && m.bookCeremonyTimer > 0) {
    drawOpenGoldenBookCeremony(ctx, m, vramEntry, elapsed);
    return;
  }

  const reelLeftX = 28;
  let reelTopY = 124;
  const reelAreaW = S - 56;
  let reelAreaH = 744;
  const colW = reelAreaW / m.cols;

  // 1. Slot-Specific Top Feature Trackers:
  if (slot.id === 'fjord-trawler') {
    // 4-Stage Captain Trail (+10 Spins & 2x -> 3x -> 10x) in weathered Nordic pine & braided rope!
    reelTopY = 182;
    reelAreaH = 686;
    ctx.fillStyle = 'rgba(5, 32, 46, 0.95)';
    ctx.fillRect(reelLeftX, 120, reelAreaW, 54);
    ctx.strokeStyle = '#d97706'; // Braided hemp rope gold-tan border
    ctx.lineWidth = 4;
    ctx.strokeRect(reelLeftX, 120, reelAreaW, 54);

    ctx.font = '900 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5eead4';
    ctx.fillText('⚓ CAPTAIN TRAIL:', reelLeftX + 16, 154);

    const barX = reelLeftX + 195;
    const barW = 540;
    const fill = Math.min(1, (m.collectorCount || 0) / 12);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(barX, 137, barW, 20);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(barX, 137, barW * fill, 20);

    const stages = [
      { label: '+10 • 2x', x: barX + barW * 0.33, on: m.collectorCount >= 4 },
      { label: '+10 • 3x', x: barX + barW * 0.66, on: m.collectorCount >= 8 },
      { label: '+10 • 10x', x: barX + barW, on: m.collectorCount >= 12 }
    ];
    ctx.textAlign = 'center';
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i];
      ctx.fillStyle = st.on ? '#fde047' : '#0f172a';
      ctx.fillRect(st.x - 42, 130, 84, 34);
      ctx.strokeStyle = st.on ? '#ffffff' : '#2dd4bf';
      ctx.lineWidth = 2;
      ctx.strokeRect(st.x - 42, 130, 84, 34);
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.fillStyle = st.on ? '#09090b' : '#e2e8f0';
      ctx.fillText(st.label, st.x, 152);
    }
  } else if (slot.shiftingWays) {
    // #15 Neon Syndicate: Horizontal Right-to-Left Sliding Top Cyber Tracker Reel!
    reelTopY = 194;
    reelAreaH = 674;
    const trackX = reelLeftX + colW;
    const trackW = colW * 4;
    ctx.fillStyle = 'rgba(6, 18, 34, 0.96)';
    ctx.fillRect(trackX, 120, trackW, 66);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.strokeRect(trackX, 120, trackW, 66);

    ctx.save();
    ctx.beginPath();
    ctx.rect(trackX + 2, 122, trackW - 4, 62);
    ctx.clip();
    const slideRTL = m.phase === 'SPINNING' ? -((elapsed * 540) % colW) : 0;
    for (let tc = 0; tc < 5; tc++) {
      const tx = trackX + tc * colW + slideRTL;
      const sym = m.gridCells[Math.min(m.cols - 1, tc + 1)]?.[0]?.sym || slot.symbols[(tc + 4) % 10];
      const ts = 54;
      drawAtlasSymbol(ctx, vramEntry.symbolsImg, sym.atlasIndex, tx + (colW - ts) * 0.5, 126, ts, ts);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.strokeRect(tx + 2, 122, colW - 4, 62);
    }
    ctx.restore();

    // Left & Right HUD readout pods flanking horizontal tracker
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(reelLeftX, 120, colW - 6, 66);
    ctx.strokeStyle = '#ec4899';
    ctx.strokeRect(reelLeftX, 120, colW - 6, 66);
    ctx.font = '900 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f472b6';
    ctx.fillText('TRACKER', reelLeftX + (colW - 6) * 0.5, 146);
    ctx.fillStyle = '#22d3ee';
    ctx.fillText('◄ RTL', reelLeftX + (colW - 6) * 0.5, 170);

    const rx = reelLeftX + colW * 5 + 6;
    ctx.fillStyle = '#090d1a';
    ctx.fillRect(rx, 120, colW - 6, 66);
    ctx.strokeStyle = '#22d3ee';
    ctx.strokeRect(rx, 120, colW - 6, 66);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('CHAIN', rx + (colW - 6) * 0.5, 146);
    ctx.font = '900 22px monospace';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`x${Math.max(1, (m.globalMultiplier || 1) + (m.cascadeStepsActive || 0))}`, rx + (colW - 6) * 0.5, 174);
  } else if (slot.id === 'codex-sun-king' && (m.chosenRelicId || m.expandedColFxTimer > 0)) {
    reelTopY = 174;
    reelAreaH = 694;
    const relicSym = slot.symbols.find((s) => s.id === m.chosenRelicId) || slot.symbols[6];
    const rName = lang === 'no' ? relicSym.nameNo : relicSym.nameEn;
    const rg = ctx.createLinearGradient(reelLeftX, 120, reelLeftX + reelAreaW, 120);
    rg.addColorStop(0, '#78350f');
    rg.addColorStop(0.5, '#ca8a04');
    rg.addColorStop(1, '#78350f');
    ctx.fillStyle = rg;
    ctx.fillRect(reelLeftX, 120, reelAreaW, 46);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(reelLeftX, 120, reelAreaW, 46);
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, relicSym.atlasIndex, reelLeftX + 18, 123, 40, 40);
    ctx.font = '900 20px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`✦ GOLDEN EXPANDING RELIC: ${rName.toUpperCase()} (PAYS ANYWHERE) ✦`, S * 0.5 + 16, 150, reelAreaW - 90);
  } else if (slot.id === 'chroma-flux') {
    reelTopY = 170;
    reelAreaH = 698;
    ctx.fillStyle = 'rgba(23, 10, 46, 0.94)';
    ctx.fillRect(reelLeftX, 120, reelAreaW, 42);
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(reelLeftX, 120, reelAreaW, 42);
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e879f9';
    ctx.fillText('◄ DUAL-WAY PRISM PAYLINES  •  EXPANDING STICKY WILDS ON REELS 2–4 ►', S * 0.5, 148);
  }

  // Main Reel Bezel (Pharaoh Carved Gold / Nordic Timber / Cyber Neon / Canyon Copper)
  ctx.fillStyle = 'rgba(5, 8, 16, 0.74)';
  ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = slot.id === 'fjord-trawler' ? '#b45309' : slot.palette.primary;
  ctx.lineWidth = 5;
  ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);

  const getColMetrics = (c) => {
    const colRows = m.colHeights[c];
    return { colRows, cellH: reelAreaH / colRows, topY: reelTopY, activeH: reelAreaH };
  };
  const machineHasWin = m.lastWin > 0 && m.phase !== 'SPINNING';

  ctx.save();
  ctx.beginPath();
  ctx.rect(reelLeftX + 2, reelTopY + 2, reelAreaW - 4, reelAreaH - 4);
  ctx.clip();

  for (let c = 0; c < m.cols; c++) {
    const rs = m.reelStates[c];
    const cx = reelLeftX + c * colW;
    const { colRows, cellH, topY, activeH } = getColMetrics(c);
    const iconS = Math.min(colW - 8, cellH - 6);

    if (c > 0) {
      ctx.fillStyle = slot.shiftingWays ? 'rgba(34, 211, 238, 0.45)' : 'rgba(251, 191, 36, 0.35)';
      ctx.fillRect(cx - 2, reelTopY, 4, reelAreaH);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx + 1, topY + 1, colW - 2, activeH - 2);
    ctx.clip();

    if (rs.spinning) {
      for (let r = -1; r <= colRows; r++) {
        const symIdx = Math.abs(Math.floor(rs.scrollOffset + r + c * 3)) % 10;
        const frac = rs.scrollOffset % 1;
        const dy = topY + (r + frac) * cellH + (cellH - iconS) * 0.5;
        ctx.globalAlpha = 0.84;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, symIdx, cx + (colW - iconS) * 0.5, dy, iconS, iconS);
      }
      ctx.globalAlpha = 1;
    } else {
      const bouncePx = rs.bounceTime < 0.26
        ? Math.sin(rs.bounceTime * 34) * Math.exp(-rs.bounceTime * 14) * 18
        : 0;

      for (let r = 0; r < colRows; r++) {
        const cell = m.gridCells[c][r];
        const cy = topY + r * cellH + bouncePx;

        // Distinct framed variable-height cyber cells on #15 Neon Syndicate!
        if (slot.shiftingWays) {
          ctx.fillStyle = cell.isWinning && machineHasWin ? 'rgba(8, 51, 68, 0.90)' : 'rgba(15, 23, 42, 0.82)';
          ctx.fillRect(cx + 3, cy + 2, colW - 6, cellH - 4);
          ctx.strokeStyle = cell.isWinning && machineHasWin ? '#fde047' : 'rgba(34, 211, 238, 0.38)';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + 3, cy + 2, colW - 6, cellH - 4);
        }

        // Thundering Mustang golden dust aura on #12 Red Mesa Stampede!
        if (slot.id === 'red-mesa-stampede' && cell.sym.id === 'mustang') {
          ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
          ctx.fillRect(cx + 3, cy + 3, colW - 6, cellH - 6);
        }

        drawStorySymbol(ctx, vramEntry, cell, cx, cy, colW, cellH, iconS, elapsed, machineHasWin, slot);

        // Compounding 2x / 3x Canyon Wild Slam Badge (#12 Red Mesa Stampede)
        if (cell.mult > 1) {
          ctx.fillStyle = '#9a3412';
          ctx.fillRect(cx + colW - 62, cy + 6, 54, 28);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(cx + colW - 62, cy + 6, 54, 28);
          ctx.font = '900 19px Impact, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.fillText(`${cell.mult}x`, cx + colW - 35, cy + 27);
        }

        // Cash-Tagged Salmon & King Crab Pills (#09 Fjord Trawler)
        if (cell.cashVal > 0) {
          ctx.fillStyle = 'rgba(3, 105, 161, 0.95)';
          ctx.fillRect(cx + 12, cy + cellH - 36, colW - 24, 28);
          ctx.strokeStyle = '#5eead4';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + 12, cy + cellH - 36, colW - 24, 28);
          ctx.font = '900 18px Impact, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.fillText(`+${formatCompact(cell.cashVal)}`, cx + colW * 0.5, cy + cellH - 15);
        }
      }

      // Dynamic row-count badge at bottom of each shifting reel (#15 Neon Syndicate)
      if (slot.shiftingWays) {
        ctx.fillStyle = 'rgba(6, 18, 34, 0.92)';
        ctx.fillRect(cx + colW * 0.5 - 22, topY + activeH - 24, 44, 20);
        ctx.font = '900 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#22d3ee';
        ctx.fillText(`${colRows}H`, cx + colW * 0.5, topY + activeH - 9);
      }
    }
    ctx.restore();

    // SEQUENTIAL BOTTOM-TO-TOP SOLID 24K GOLD REEL EXPANSION (#03 Codex of the Sun King)!
    if (slot.engineType === 'expanding_relic' && !rs.spinning && m.expandedColFxTimer > 0 && m.expandedCols.includes(c)) {
      const orderIdx = m.expandedCols.indexOf(c);
      const totalElapsed = 1.95 - m.expandedColFxTimer;
      // Pay normal lines for first 0.28s, then expand winning reels left-to-right!
      const colStart = 0.25 + orderIdx * 0.24;
      const expP = Math.max(0, Math.min(1, (totalElapsed - colStart) / 0.28));

      if (expP > 0) {
        const goldH = activeH * expP;
        const goldTop = topY + activeH - goldH;
        const gg = ctx.createLinearGradient(cx, goldTop, cx + colW, topY + activeH);
        gg.addColorStop(0, '#fef9c3');
        gg.addColorStop(0.30, '#fde047');
        gg.addColorStop(0.68, '#eab308');
        gg.addColorStop(1, '#a16207');

        ctx.save();
        ctx.beginPath();
        ctx.rect(cx + 3, goldTop, colW - 6, goldH);
        ctx.clip();
        ctx.fillStyle = gg;
        ctx.fillRect(cx + 3, goldTop, colW - 6, goldH);

        // Engraved Egyptian gold sheen bands across the solid 24K gold pillar!
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.fillRect(cx + 10, goldTop, 16, goldH);
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cx + 9, goldTop + 6, colW - 18, Math.max(8, goldH - 12));

        const relicSym = slot.symbols.find((s) => s.id === m.chosenRelicId) || slot.symbols[6];
        const medS = iconS * 0.84;
        for (let r = 0; r < colRows; r++) {
          const ry = topY + r * cellH + (cellH - medS) * 0.5;
          drawAtlasSymbol(ctx, vramEntry.symbolsImg, relicSym.atlasIndex, cx + (colW - medS) * 0.5, ry, medS, medS);
          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 3;
          ctx.strokeRect(cx + (colW - medS) * 0.5 - 2, ry - 2, medS + 4, medS + 4);
        }

        // Top 24K EXPANDED plaque on each expanded gold reel
        ctx.fillStyle = 'rgba(66, 32, 6, 0.94)';
        ctx.fillRect(cx + 12, topY + 8, colW - 24, 28);
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.strokeRect(cx + 12, topY + 8, colW - 24, 28);
        ctx.font = '900 14px "Cinzel", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.fillText('24K EXPANDED', cx + colW * 0.5, topY + 27);
        ctx.restore();

        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 5;
        ctx.strokeRect(cx + 4, goldTop + 2, colW - 8, Math.max(4, goldH - 4));
      }
    }

    // IRIDESCENT RAINBOW CRYSTAL PRISM EXPANSION (#08 Chroma Flux)!
    const isPrismCol = slot.engineType === 'dual_expanding_wild' && (
      m.stickyWildCols.includes(c) || (m.expandedColFxTimer > 0 && m.expandedCols.includes(c))
    );
    if (isPrismCol && !rs.spinning) {
      const waveY = ((elapsed * 2.2) % 1);
      const rg = ctx.createLinearGradient(cx, topY, cx, topY + activeH);
      rg.addColorStop(0, 'rgba(34, 211, 238, 0.35)');
      rg.addColorStop(Math.max(0.05, Math.min(0.95, waveY)), 'rgba(244, 114, 182, 0.52)');
      rg.addColorStop(1, 'rgba(168, 85, 247, 0.35)');
      ctx.fillStyle = rg;
      ctx.fillRect(cx + 3, topY + 3, colW - 6, activeH - 6);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 5;
      ctx.strokeRect(cx + 4, topY + 4, colW - 8, activeH - 8);

      ctx.fillStyle = 'rgba(15, 7, 34, 0.95)';
      ctx.fillRect(cx + 10, topY + 8, colW - 20, 28);
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx + 10, topY + 8, colW - 20, 28);
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('PRISM LOCKED', cx + colW * 0.5, topY + 27);
    }
  }

  // SEQUENTIAL CAPTAIN FISHING LINES REELING EACH FISH ONE-BY-ONE (#09 Fjord Trawler)!
  if (m.collectorArcTimer > 0 && m.collectorArcs.length > 0) {
    const totalP = Math.min(1, 1 - m.collectorArcTimer / 1.75);
    const n = m.collectorArcs.length;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const startP = (i / n) * 0.65;
      if (totalP < startP) continue;
      const localP = Math.min(1, (totalP - startP) / 0.35);
      const arc = m.collectorArcs[i];
      const mFrom = getColMetrics(arc.fromCol);
      const mTo = getColMetrics(arc.toCol);
      const fx = reelLeftX + (arc.fromCol + 0.5) * colW;
      const fy = mFrom.topY + (arc.fromRow + 0.5) * mFrom.cellH;
      const capX = reelLeftX + (arc.toCol + 0.5) * colW;
      const capY = mTo.topY + (arc.toRow + 0.5) * mTo.cellH;
      const mx = (fx + capX) * 0.5;
      const my = Math.min(fy, capY) - 85;

      // Glowing taut teal fishing line cast from Captain to Fish!
      ctx.strokeStyle = '#5eead4';
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(capX, capY);
      ctx.quadraticCurveTo(mx, my, fx, fy);
      ctx.stroke();

      // Reeling the glowing +CASH pill along the fishing line into the Captain!
      const inv = 1 - localP;
      const px = inv * inv * fx + 2 * inv * localP * mx + localP * localP * capX;
      const py = inv * inv * fy + 2 * inv * localP * my + localP * localP * capY;
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(px - 42, py - 16, 84, 32);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(px - 42, py - 16, 84, 32);
      ctx.font = '900 18px Impact, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#09090b';
      ctx.fillText(`+${formatCompact(arc.cashVal)}`, px, py + 7);
    }
    ctx.restore();
  }

  ctx.restore();

  drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
  drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
}