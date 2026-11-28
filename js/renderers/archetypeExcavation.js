// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypeExcavation.js
// ARCHETYPE B: EXCAVATION & COLLECTOR BONUS (`blast-shaft-666`,
// `depth-charge`, `ward-13-blackout`)
//   - Blocked lower/outer layers physically covered by cracked granite rock,
//     bolted submarine steel doors, or darkened unpowered containment shields!
//   - Detonator Wild 0.35s burning fuse -> blinding fireball + shockwave + smoke
//     + corner GLOBAL MULTIPLIER slam!
//   - Depth Charge animated underwater Torpedo Tube + rising bubble streams!
//   - BRAND-NEW BONUS GAME MODE: 6-Column *3-Respin Collector* Vault Board
//     with rolling overhead Minecarts / Supply Pods / Bio-Canisters dropping
//     coins, TNT chest-breakers, multipliers & laser Collector beams!
// ============================================================================

import { formatChips, formatCompact } from '../config.js';
import { drawAtlasSymbol } from '../symbolArt.js';
import {
  drawArchetypeHeaderAndFrame,
  drawStorySymbol,
  drawWinConnectorBeamsAndTicker,
  drawNearMissSpotlight
} from './sharedFX.js';

function drawElectricEdge(ctx, x1, y1, x2, y2, seed, elapsed) {
  const segs = 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const dx = (x2 - x1) / segs;
  const dy = (y2 - y1) / segs;
  const horiz = Math.abs(dx) > Math.abs(dy);
  for (let s = 1; s < segs; s++) {
    const j = Math.sin(elapsed * 48 + seed * 7.3 + s * 4.1) * 5.5;
    ctx.lineTo(x1 + dx * s + (horiz ? 0 : j), y1 + dy * s + (horiz ? j : 0));
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawBlockerTile(ctx, slotId, x, y, w, h, seed) {
  if (h < 10 || w < 10) return;
  ctx.save();
  if (slotId === 'blast-shaft-666') {
    // 3D-shaded cracked granite rock block with glowing magma fissures!
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#44403c');
    g.addColorStop(0.55, '#292524');
    g.addColorStop(1, '#1c1917');
    ctx.fillStyle = g;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);

    // Jagged magma rock cracks
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * 0.28);
    ctx.lineTo(x + w * 0.44, y + h * 0.52);
    ctx.lineTo(x + w * 0.36, y + h * 0.78);
    ctx.moveTo(x + w * 0.44, y + h * 0.52);
    ctx.lineTo(x + w - 14, y + h * 0.40);
    ctx.stroke();

    ctx.font = '800 14px "Arial Black", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d6d3d1';
    ctx.fillText('GRANITE SEALED', x + w * 0.5, y + h * 0.5 + 5);
  } else if (slotId === 'depth-charge') {
    // Bolted steel submarine pressure hatch with central handwheel!
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#1e293b');
    g.addColorStop(0.5, '#0f172a');
    g.addColorStop(1, '#022c22');
    ctx.fillStyle = g;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

    // Steel hatch handwheel
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const rad = Math.min(w, h) * 0.22;
    if (rad > 8) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.moveTo(cx - rad, cy);
      ctx.lineTo(cx + rad, cy);
      ctx.moveTo(cx, cy - rad);
      ctx.lineTo(cx, cy + rad);
      ctx.stroke();
    }
  } else {
    // Ward 13 darkened unpowered blackout shutter
    ctx.fillStyle = '#050b11';
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.strokeStyle = '#164e63';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    ctx.font = '800 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0e7490';
    ctx.fillText('NO POWER', x + w * 0.5, y + h * 0.5 + 5);
  }
  ctx.restore();
}

/**
 * BRAND-NEW BONUS GAME MODE FOR ARCHETYPE B:
 * Full-screen 6-Column *3-Respin Collector* Vault Board!
 */
function renderCollectorBonusBoard(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  const lang = m._lang || 'en';
  const respinsShown = m.phase === 'SPINNING' ? 2 : 3;

  drawArchetypeHeaderAndFrame(ctx, m, elapsed, 'COLLECTOR RESPINS', `RESPINS: ${respinsShown}`);

  const boardX = 28;
  const boardY = 122;
  const boardW = S - 56;
  const boardH = 748;
  const cols = 6;
  const rows = 5;
  const colW = boardW / cols;

  // Vault steel background
  const bg = ctx.createLinearGradient(0, boardY, 0, boardY + boardH);
  bg.addColorStop(0, slot.id === 'depth-charge' ? 'rgba(4, 47, 46, 0.92)' : (slot.id === 'ward-13-blackout' ? 'rgba(8, 30, 42, 0.94)' : 'rgba(28, 16, 8, 0.93)'));
  bg.addColorStop(1, 'rgba(5, 8, 16, 0.96)');
  ctx.fillStyle = bg;
  ctx.fillRect(boardX, boardY, boardW, boardH);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4.5;
  ctx.strokeRect(boardX, boardY, boardW, boardH);

  // 1. Top Overhead Rolling Minecarts / Supply Pods / Bio-Canisters Rail!
  const railH = 76;
  ctx.fillStyle = 'rgba(9, 13, 24, 0.96)';
  ctx.fillRect(boardX + 4, boardY + 4, boardW - 8, railH);
  ctx.strokeStyle = slot.palette.primary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(boardX + 4, boardY + railH);
  ctx.lineTo(boardX + boardW - 4, boardY + railH);
  ctx.stroke();

  const cartLabels = ['COIN +50', 'TNT BLAST', 'COLLECT!', 'MULT x2', 'COIN +250', 'SUPER POT'];
  const cartSlide = m.phase === 'SPINNING' ? ((elapsed * 520) % colW) - colW * 0.5 : 0;

  for (let c = 0; c < cols; c++) {
    const cx = boardX + c * colW + (m.phase === 'SPINNING' ? cartSlide * 0.35 : 0);
    const cw = colW - 14;
    const tag = cartLabels[(c + (m.bonusSpinsPlayed || 0)) % cartLabels.length];
    const isSpecial = tag.includes('COLLECT') || tag.includes('MULT') || tag.includes('TNT');

    ctx.fillStyle = isSpecial ? 'rgba(180, 83, 9, 0.95)' : 'rgba(30, 41, 59, 0.95)';
    ctx.fillRect(cx + 7, boardY + 12, cw, 48);
    ctx.strokeStyle = isSpecial ? '#fde047' : '#94a3b8';
    ctx.lineWidth = isSpecial ? 3 : 2;
    ctx.strokeRect(cx + 7, boardY + 12, cw, 48);

    // Iron minecart / pod wheels
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx + 22, boardY + 64, 5.5, 0, Math.PI * 2);
    ctx.arc(cx + 7 + cw - 15, boardY + 64, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '800 14px "Arial Black", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    const podTitle = slot.id === 'depth-charge' ? 'POD' : (slot.id === 'ward-13-blackout' ? 'SERUM' : 'CART');
    ctx.fillText(`${podTitle} #${c + 1}`, cx + 7 + cw * 0.5, boardY + 31);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(tag, cx + 7 + cw * 0.5, boardY + 52);
  }

  // 2. 6x5 Collector Vault Grid + Locked Bottom Treasure Chests
  const gridTop = boardY + railH + 6;
  const gridH = boardH - railH - 84;
  const cellH = gridH / rows;
  const spinWin = Math.max(0, m.lastWin || 0);
  const baseUnit = Math.max(10, Math.round((spinWin || 250) / 6));

  const coinPositions = [];
  const tntPositions = [];
  let collectorPos = null;

  for (let c = 0; c < cols; c++) {
    const cx = boardX + c * colW;
    for (let r = 0; r < rows; r++) {
      const cy = gridTop + r * cellH;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx + 3, cy + 3, colW - 6, cellH - 6);

      // Bottom row starts as Locked Bonus Chests until TNT blasts them open!
      const chestUnlocked = (m.bonusSpinsPlayed || 0) >= 2 || (c + r) % 2 === 0;
      if (r === rows - 1 && !chestUnlocked) {
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(cx + 6, cy + 6, colW - 12, cellH - 12);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cx + 6, cy + 6, colW - 12, cellH - 12);
        ctx.font = '800 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.fillText('LOCKED CHEST', cx + colW * 0.5, cy + cellH * 0.5 + 5);
        continue;
      }

      const seed = (c * 7 + r * 13 + (m.bonusSpinsPlayed || 1) * 5) % 11;
      if (m.phase === 'SPINNING' && m.reelStates[c % m.cols]?.spinning) {
        const dropY = cy + ((elapsed * 650 + c * 90) % cellH) * 0.35;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
        ctx.beginPath();
        ctx.arc(cx + colW * 0.5, dropY + cellH * 0.3, Math.min(colW, cellH) * 0.28, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (c === 3 && r === 2 && spinWin > 0) {
        collectorPos = { x: cx + colW * 0.5, y: cy + cellH * 0.5 };
      } else if (seed < 5) {
        coinPositions.push({ x: cx + colW * 0.5, y: cy + cellH * 0.5, val: baseUnit * (1 + (seed % 3)) });
      } else if (seed === 6) {
        tntPositions.push({ cx, cy });
      }
    }
  }

  // 3. Draw Collector Vacuum Beams UNDER the coins & collector badge so numbers stay 100% crisp!
  if (collectorPos && coinPositions.length > 0 && m.phase !== 'SPINNING') {
    ctx.save();
    for (let i = 0; i < coinPositions.length; i++) {
      const cp = coinPositions[i];
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.shadowColor = slot.palette.primary;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y);
      ctx.lineTo(collectorPos.x, collectorPos.y);
      ctx.stroke();

      const tBeam = 0.22 + ((elapsed * 2.1 + i * 0.17) % 0.56);
      const bx = cp.x + (collectorPos.x - cp.x) * tBeam;
      const by = cp.y + (collectorPos.y - cp.y) * tBeam;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Draw TNT Boosters, Gold Bullion Coins, and Central COLLECTOR Magnet on TOP of beams!
  for (let i = 0; i < tntPositions.length; i++) {
    const tp = tntPositions[i];
    const s = Math.min(colW, cellH) * 0.74;
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, 8, tp.cx + (colW - s) * 0.5, tp.cy + (cellH - s) * 0.5, s, s);
  }

  const coinRad = Math.min(colW, cellH) * 0.36;
  for (let i = 0; i < coinPositions.length; i++) {
    const cp = coinPositions[i];
    const g = ctx.createRadialGradient(cp.x - 8, cp.y - 8, 4, cp.x, cp.y, coinRad);
    g.addColorStop(0, '#fef9c3');
    g.addColorStop(0.55, '#f59e0b');
    g.addColorStop(1, '#92400e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cp.x, cp.y, coinRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '900 19px "Arial Black", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(`+${formatCompact(cp.val)}`, cp.x, cp.y + 7);
  }

  if (collectorPos) {
    const pulse = 1 + 0.08 * Math.sin(elapsed * 14);
    const rad = Math.min(colW, cellH) * 0.42 * pulse;
    const cg = ctx.createRadialGradient(collectorPos.x, collectorPos.y, 4, collectorPos.x, collectorPos.y, rad);
    cg.addColorStop(0, '#fef08a');
    cg.addColorStop(0.55, slot.palette.primary);
    cg.addColorStop(1, '#7c2d12');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(collectorPos.x, collectorPos.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.font = '900 16px "Arial Black", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090b';
    ctx.fillText('COLLECT', collectorPos.x, collectorPos.y - 4);
    ctx.font = '900 18px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = '#09090b';
    ctx.fillText(`+${formatCompact(spinWin)}`, collectorPos.x, collectorPos.y + 18);
  }

  // 4. Bottom Collector Bonus Pot Bar
  const potY = gridTop + gridH + 8;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
  ctx.fillRect(boardX + 12, potY, boardW - 24, 62);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.strokeRect(boardX + 12, potY, boardW - 24, 62);
  ctx.font = '900 24px "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  const potTotal = m.bonusSessionWin || spinWin;
  ctx.fillText(
    `★ COLLECTOR VAULT POT: +${formatChips(potTotal, lang)} CHIPS  •  GLOBAL MULT x${m.globalMultiplier} ★`,
    S * 0.5,
    potY + 40,
    boardW - 48
  );
}

export function renderExcavationArchetype(ctx, m, vramEntry, elapsed) {
  // Switch entire screen into the 6-Column *3-Respin Collector* Board during Bonus!
  if ((m.freeSpinsLeft > 0 || m.inBonusCollectorView) && m.bonusIntroTimer <= 0 && m.bonusOutroTimer <= 0) {
    renderCollectorBonusBoard(ctx, m, vramEntry, elapsed);
    return;
  }

  const S = 1024;
  const slot = m.slot;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  const reelLeftX = 28;
  let reelTopY = 124;
  const reelAreaW = S - 56;
  let reelAreaH = slot.hasTorpedoTube ? 690 : 744;
  const colW = reelAreaW / m.cols;

  ctx.fillStyle = 'rgba(5, 8, 16, 0.76)';
  ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = slot.palette.primary;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);

  const isAsymMask = Boolean(slot.grid.rowMask);
  const uniformCellH = reelAreaH / m.maxRows;
  const getColMetrics = (c) => {
    const colRows = m.colHeights[c];
    if (isAsymMask) {
      const activeH = colRows * uniformCellH;
      const topY = reelTopY + (reelAreaH - activeH) * 0.5;
      return { colRows, cellH: uniformCellH, topY, activeH };
    }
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
    const iconS = Math.min(colW - 8, cellH - 8);

    if (c > 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.30)';
      ctx.fillRect(cx - 2, reelTopY, 4, reelAreaH);
    }

    // Bolted submarine steel doors above/below asymmetric hull (#17 Depth Charge)
    if (isAsymMask && colRows < m.maxRows) {
      const padH = topY - reelTopY;
      drawBlockerTile(ctx, slot.id, cx, reelTopY, colW, padH, c);
      drawBlockerTile(ctx, slot.id, cx, topY + activeH, colW, reelTopY + reelAreaH - (topY + activeH), c + 10);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx + 1, topY + 1, colW - 2, activeH - 2);
    ctx.clip();

    if (rs.spinning) {
      const visRows = slot.hasExcavationGrid ? m.excavationRowsUnlocked : colRows;
      for (let r = -1; r < visRows; r++) {
        const symIdx = Math.abs(Math.floor(rs.scrollOffset + r + c * 3)) % 10;
        const frac = rs.scrollOffset % 1;
        const dy = topY + (r + frac) * cellH + (cellH - iconS) * 0.5;
        ctx.globalAlpha = 0.84;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, symIdx, cx + (colW - iconS) * 0.5, dy, iconS, iconS);
      }
      ctx.globalAlpha = 1;
      // Keep sealed lower granite rows physically blocked even while upper rows spin!
      if (slot.hasExcavationGrid) {
        for (let r = m.excavationRowsUnlocked; r < colRows; r++) {
          drawBlockerTile(ctx, slot.id, cx, topY + r * cellH, colW, cellH, c * 7 + r);
        }
      }
    } else {
      const bouncePx = rs.bounceTime < 0.26
        ? Math.sin(rs.bounceTime * 34) * Math.exp(-rs.bounceTime * 14) * 18
        : 0;

      for (let r = 0; r < colRows; r++) {
        const cy = topY + r * cellH + bouncePx;
        if (slot.hasExcavationGrid && r >= m.excavationRowsUnlocked) {
          drawBlockerTile(ctx, slot.id, cx, topY + r * cellH, colW, cellH, c * 7 + r);
          continue;
        }

        const cell = m.gridCells[c][r];
        drawStorySymbol(ctx, vramEntry, cell, cx, cy, colW, cellH, iconS, elapsed, machineHasWin, slot);

        // Ward 13 flickering electric voltage cage!
        if (cell.voltageFrame) {
          ctx.save();
          ctx.strokeStyle = '#22d3ee';
          ctx.shadowColor = '#06b6d4';
          ctx.shadowBlur = 12;
          ctx.lineWidth = 3.5;
          drawElectricEdge(ctx, cx + 8, cy + 8, cx + colW - 8, cy + 8, c * 11 + r, elapsed);
          drawElectricEdge(ctx, cx + colW - 8, cy + 8, cx + colW - 8, cy + cellH - 8, c * 13 + r, elapsed);
          drawElectricEdge(ctx, cx + colW - 8, cy + cellH - 8, cx + 8, cy + cellH - 8, c * 17 + r, elapsed);
          drawElectricEdge(ctx, cx + 8, cy + cellH - 8, cx + 8, cy + 8, c * 19 + r, elapsed);
          ctx.restore();
        }

        if (cell.splitWays > 1 || cell.mult > 1) {
          const badgeText = cell.mult > 1 ? `${cell.mult}x` : `x${cell.splitWays}`;
          ctx.fillStyle = '#7c2d12';
          ctx.fillRect(cx + colW - 58, cy + 8, 50, 26);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + colW - 58, cy + 8, 50, 26);
          ctx.font = '900 17px Impact, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fef08a';
          ctx.fillText(badgeText, cx + colW - 33, cy + 27);
        }
      }
    }
    ctx.restore();
  }

  // 2. Detonator Wild Two-Stage Choreography:
  //    Stage 1 (0.00 - 0.35s): Sparking burning fuse on TNT!
  //    Stage 2 (0.35 - 1.55s): Blinding fireball + shockwave ring + flying rock debris & smoke!
  if (m.detonatorFx.length > 0) {
    for (let i = 0; i < m.detonatorFx.length; i++) {
      const fx = m.detonatorFx[i];
      const maxT = fx.maxTimer || 1.55;
      const age = maxT - Math.max(0, fx.timer);
      const { cellH, topY } = getColMetrics(fx.col);
      const bx = reelLeftX + (fx.col + 0.5) * colW;
      const by = topY + (fx.row + 0.5) * cellH;

      if (age < 0.35) {
        // Stage 1: Burning sparking fuse!
        const fuseP = age / 0.35;
        const tipX = bx + 18 - fuseP * 18;
        const tipY = by - 36 + fuseP * 16;
        ctx.strokeStyle = '#d6d3d1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bx, by - 20);
        ctx.quadraticCurveTo(bx + 12, by - 38, tipX, tipY);
        ctx.stroke();

        // Bright sizzle spark star
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(tipX, tipY, 9 + Math.sin(elapsed * 60) * 3, 0, Math.PI * 2);
        ctx.fill();
        for (let sp = 0; sp < 7; sp++) {
          const a = (sp / 7) * Math.PI * 2 + elapsed * 35;
          ctx.strokeStyle = sp % 2 === 0 ? '#ffffff' : '#f97316';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX + Math.cos(a) * 22, tipY + Math.sin(a) * 22);
          ctx.stroke();
        }
      } else {
        // Stage 2: Blinding fireball + expanding shockwave + flying granite chunks + smoke!
        const p = Math.min(1, (age - 0.35) / Math.max(0.2, maxT - 0.35));
        const alpha = Math.max(0, 1 - p);
        const maxR = colW * 1.65;

        // Fireball core
        const fb = ctx.createRadialGradient(bx, by, 6, bx, by, 28 + p * maxR * 0.85);
        fb.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        fb.addColorStop(0.35, `rgba(254, 240, 138, ${alpha * 0.9})`);
        fb.addColorStop(0.7, `rgba(234, 88, 12, ${alpha * 0.65})`);
        fb.addColorStop(1, 'rgba(28, 25, 23, 0)');
        ctx.fillStyle = fb;
        ctx.beginPath();
        ctx.arc(bx, by, 28 + p * maxR * 0.85, 0, Math.PI * 2);
        ctx.fill();

        // Shockwave ring
        ctx.strokeStyle = `rgba(253, 224, 71, ${alpha})`;
        ctx.lineWidth = 8 * alpha + 2;
        ctx.beginPath();
        ctx.arc(bx, by, 22 + p * maxR, 0, Math.PI * 2);
        ctx.stroke();

        // Flying shattered granite chunks & vaporizing smoke puffs
        for (let k = 0; k < 10; k++) {
          const ang = (k / 10) * Math.PI * 2 + fx.col;
          const dist = 24 + p * maxR * 1.1;
          const rx = bx + Math.cos(ang) * dist;
          const ry = by + Math.sin(ang) * dist + p * p * 38;
          ctx.fillStyle = k % 2 === 0 ? `rgba(87, 83, 78, ${alpha})` : `rgba(249, 115, 22, ${alpha})`;
          ctx.fillRect(rx - 7, ry - 7, 14, 12);
        }
      }
    }
  }

  // 3. Submarine Torpedo Vertical Sonar & Bubble Shockwaves (#17 Depth Charge)
  if (slot.hasTorpedoTube && m.torpedoFxTimer > 0) {
    const p = 1 - Math.max(0, m.torpedoFxTimer) / 1.45;
    const alpha = Math.max(0, 1 - p * 0.82);
    for (let c = 1; c < m.cols - 1; c++) {
      const trig = (c - 1) * 0.15;
      if (p < trig) continue;
      const lp = Math.min(1, (p - trig) / 0.55);
      const cx = reelLeftX + c * colW;
      const waveH = reelAreaH * lp;
      const sg = ctx.createLinearGradient(cx, reelTopY + reelAreaH, cx, reelTopY + reelAreaH - waveH);
      sg.addColorStop(0, `rgba(16, 185, 129, ${0.55 * alpha})`);
      sg.addColorStop(0.7, `rgba(253, 224, 71, ${0.40 * alpha})`);
      sg.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(cx + 6, reelTopY + reelAreaH - waveH, colW - 12, waveH);
    }
  }

  ctx.restore();

  // Bottom Flooded Submarine Torpedo Tube (#17 Depth Charge)
  if (slot.hasTorpedoTube) {
    const ty = reelTopY + reelAreaH + 8;
    ctx.fillStyle = '#022c22';
    ctx.fillRect(reelLeftX, ty, reelAreaW, 46);
    ctx.strokeStyle = m.torpedoFxTimer > 0 ? '#fde047' : '#10b981';
    ctx.lineWidth = 3;
    ctx.strokeRect(reelLeftX, ty, reelAreaW, 46);

    if (m.torpedoFxTimer > 0) {
      const p = 1 - Math.max(0, m.torpedoFxTimer) / 1.45;
      const torpX = reelLeftX + p * (reelAreaW + 90) - 45;
      const torpY = ty + 23;
      for (let b = 0; b < 8; b++) {
        const bx = torpX - 24 - b * 20;
        if (bx > reelLeftX + 8 && bx < reelLeftX + reelAreaW - 8) {
          ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bx, torpY + Math.sin(elapsed * 20 + b) * 6, 4 + (b % 3) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (torpX > reelLeftX - 25 && torpX < reelLeftX + reelAreaW + 25) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.ellipse(torpX, torpY, 36, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(torpX + 22, torpY, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.font = '900 18px Impact, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = m.torpedoFxTimer > 0 ? '#fef08a' : '#6ee7b7';
    ctx.fillText(
      m.torpedoFxTimer > 0 ? '>>> TORPEDO IMPACT — REELS 2–5 MULTIPLIED x2! <<<' : 'TORPEDO SALVO TUBE ARMED • SONAR LOCK READY',
      S * 0.5,
      ty + 30
    );
  }

  drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
  drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
}