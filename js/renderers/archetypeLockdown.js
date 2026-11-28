// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypeLockdown.js
// ARCHETYPE A: LOCKDOWN & SAWBLADE (`cellblock-99-lockdown`, `anarchy-alley`,
// `wasteland-hoarder`)
//   - Steel grates/shutters with 3D padlocks smashing open on scatters
//   - True 2, 3, or 4 mini-symbol Fracture Split cells + lightning bolt crack
//   - Rotating circular sawblade / heavy cleaver physically slicing symbols in 2
//   - Arc-jumping persistent Riot Wilds in Free Spins with fiery trail & mult!
// ============================================================================

import { drawAtlasSymbol } from '../symbolArt.js';
import {
  drawArchetypeHeaderAndFrame,
  drawStorySymbol,
  drawWinConnectorBeamsAndTicker,
  drawNearMissSpotlight
} from './sharedFX.js';

function drawPadlock(ctx, x, y, scale = 1, shatteredProgress = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (shatteredProgress > 0) {
    // Broken padlock halves flying apart!
    const spread = shatteredProgress * 36;
    ctx.save();
    ctx.translate(-spread, -shatteredProgress * 14);
    ctx.rotate(-shatteredProgress * 0.8);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-13, -4, 13, 20);
    ctx.restore();

    ctx.save();
    ctx.translate(spread, -shatteredProgress * 10);
    ctx.rotate(shatteredProgress * 0.9);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, -4, 13, 20);
    ctx.restore();
    ctx.restore();
    return;
  }

  // Steel shackle
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(0, -5, 9, Math.PI, 0);
  ctx.stroke();

  // Heavy brass/iron body
  const g = ctx.createLinearGradient(-13, -4, 13, 18);
  g.addColorStop(0, '#fbbf24');
  g.addColorStop(1, '#92400e');
  ctx.fillStyle = g;
  ctx.fillRect(-13, -4, 26, 21);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-13, -4, 26, 21);

  // Keyhole
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(0, 4, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-1.5, 5, 3, 6);
  ctx.restore();
}

function drawSplitFractureCell(ctx, vramEntry, cell, cx, cy, colW, cellH, elapsed, machineHasWin, slot) {
  const ways = Math.min(4, Math.max(2, cell.splitWays));
  const isWin = Boolean(cell.isWinning) && machineHasWin;
  const dim = machineHasWin && !isWin;

  ctx.save();
  if (dim) ctx.globalAlpha = 0.36;

  // Glowing fractured cell backdrop
  ctx.fillStyle = isWin ? 'rgba(124, 45, 18, 0.72)' : 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(cx + 4, cy + 4, colW - 8, cellH - 8);

  // Draw 2, 3, or 4 actual miniature symbol icons tightly packed inside this cell!
  const pad = 8;
  const innerW = colW - pad * 2;
  const innerH = cellH - pad * 2;

  if (ways === 2) {
    // 2 stacked mini symbols (or side-by-side if wide)
    const subH = innerH * 0.48;
    const s = Math.min(innerW * 0.76, subH);
    for (let k = 0; k < 2; k++) {
      const sy = cy + pad + k * (innerH * 0.51) + (subH - s) * 0.5;
      const sx = cx + (colW - s) * 0.5;
      drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, sx, sy, s, s);
    }
  } else if (ways === 3) {
    // 3 mini symbols: 2 on top, 1 centered below
    const s = Math.min(innerW * 0.48, innerH * 0.48);
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, cx + pad + (innerW * 0.5 - s) * 0.5, cy + pad, s, s);
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, cx + colW * 0.5 + (innerW * 0.5 - s) * 0.5, cy + pad, s, s);
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, cx + (colW - s) * 0.5, cy + pad + innerH * 0.5, s, s);
  } else {
    // 4 mini symbols in crisp 2x2 sub-grid!
    const s = Math.min(innerW * 0.47, innerH * 0.47);
    for (let gx = 0; gx < 2; gx++) {
      for (let gy = 0; gy < 2; gy++) {
        const sx = cx + pad + gx * (innerW * 0.51) + (innerW * 0.48 - s) * 0.5;
        const sy = cy + pad + gy * (innerH * 0.51) + (innerH * 0.48 - s) * 0.5;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, sx, sy, s, s);
      }
    }
  }
  ctx.restore();

  // Sharp white/amber lightning fracture crack across the split cell!
  const flash = 0.55 + 0.45 * Math.sin(elapsed * 18 + cx * 0.03);
  ctx.save();
  ctx.strokeStyle = `rgba(254, 249, 195, ${0.75 * flash})`;
  ctx.shadowColor = '#f97316';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx + 8, cy + cellH * 0.5);
  ctx.lineTo(cx + colW * 0.36, cy + cellH * 0.44);
  ctx.lineTo(cx + colW * 0.64, cy + cellH * 0.56);
  ctx.lineTo(cx + colW - 8, cy + cellH * 0.49);
  ctx.stroke();

  if (ways >= 4) {
    ctx.beginPath();
    ctx.moveTo(cx + colW * 0.5, cy + 8);
    ctx.lineTo(cx + colW * 0.46, cy + cellH * 0.5);
    ctx.lineTo(cx + colW * 0.54, cy + cellH - 8);
    ctx.stroke();
  }

  // Glowing x2 / x3 / x4 Fracture Tag
  ctx.shadowBlur = 0;
  ctx.fillStyle = ways >= 4 ? '#dc2626' : '#ea580c';
  ctx.fillRect(cx + colW - 56, cy + 6, 50, 26);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx + colW - 56, cy + 6, 50, 26);
  ctx.font = '900 17px "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`x${cell.splitWays}`, cx + colW - 31, cy + 25);
  ctx.restore();
}

function drawSlicedSymbolHalves(ctx, vramEntry, symIdx, cx, cy, colW, cellH, iconS, cutStrength) {
  if (!vramEntry.symbolsImg) return false;
  const idx = Math.max(0, Math.min(11, symIdx | 0));
  const sx = (idx % 4) * 256;
  const sy = Math.floor(idx / 4) * 256;
  const sep = 7 * cutStrength;
  const ix = cx + (colW - iconS) * 0.5;
  const iy = cy + (cellH - iconS) * 0.5;

  // Top half shifted up & tilted slightly left
  ctx.save();
  ctx.translate(ix + iconS * 0.5, iy + iconS * 0.25 - sep);
  ctx.rotate(-0.045 * cutStrength);
  ctx.drawImage(vramEntry.symbolsImg, sx, sy, 256, 128, -iconS * 0.5, -iconS * 0.25, iconS, iconS * 0.5);
  ctx.restore();

  // Bottom half shifted down & tilted slightly right
  ctx.save();
  ctx.translate(ix + iconS * 0.5, iy + iconS * 0.75 + sep);
  ctx.rotate(0.045 * cutStrength);
  ctx.drawImage(vramEntry.symbolsImg, sx, sy + 128, 256, 128, -iconS * 0.5, -iconS * 0.25, iconS, iconS * 0.5);
  ctx.restore();

  // Glowing molten orange cut seam
  ctx.save();
  ctx.strokeStyle = `rgba(254, 240, 138, ${cutStrength})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx + 8, cy + cellH * 0.5);
  ctx.lineTo(cx + colW - 8, cy + cellH * 0.5);
  ctx.stroke();
  ctx.restore();
  return true;
}

export function renderLockdownArchetype(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  let reelTopY = 124;
  let reelAreaH = 744;
  const reelLeftX = 28;
  const reelAreaW = S - 56;
  const colW = reelAreaW / m.cols;

  // 1. Top/Bottom Enhancer Bars (Steel Grates w/ Padlocks or Graffiti Subway Rail or Purge Bar)
  if (slot.hasLockdownPods) {
    reelTopY = 180;
    reelAreaH = 634;
    const drawPodGrateRow = (py, isBottom) => {
      const unlockP = m.podUnlockFxTimer > 0 ? (1 - m.podUnlockFxTimer / 1.7) : (m.podsUnlocked ? 1 : 0);
      for (let c = 0; c < m.cols; c++) {
        const cx = reelLeftX + c * colW;
        const breached = m.podsUnlocked;
        ctx.fillStyle = breached ? 'rgba(67, 20, 7, 0.94)' : '#0f172a';
        ctx.fillRect(cx + 3, py, colW - 6, 48);

        if (!breached) {
          // Vertical & horizontal prison steel bars!
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 4;
          for (let b = 14; b < colW - 10; b += 22) {
            ctx.beginPath();
            ctx.moveTo(cx + b, py + 2);
            ctx.lineTo(cx + b, py + 46);
            ctx.stroke();
          }
          ctx.fillStyle = '#334155';
          ctx.fillRect(cx + 5, py + 20, colW - 10, 7);
          drawPadlock(ctx, cx + colW * 0.5, py + 24, 0.92, 0);
        } else {
          // Unlocked Enhancer Cell revealing hidden Splits / Riot Wilds!
          const bonusTag = (c + (isBottom ? 1 : 0)) % 2 === 0 ? 'SPLIT x3' : 'RIOT WILD x2';
          ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
          ctx.fillRect(cx + 5, py + 3, colW - 10, 42);
          ctx.font = '900 17px Impact, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fde047';
          ctx.fillText(bonusTag, cx + colW * 0.5, py + 31);

          if (m.podUnlockFxTimer > 0) {
            drawPadlock(ctx, cx + colW * 0.5, py + 24, 0.95, Math.min(1, unlockP * 1.6));
            // Flying orange welding sparks!
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2.5;
            for (let sp = 0; sp < 6; sp++) {
              const ang = (sp / 6) * Math.PI * 2 + elapsed * 10;
              const r1 = 10 + unlockP * 32;
              ctx.beginPath();
              ctx.moveTo(cx + colW * 0.5 + Math.cos(ang) * (r1 - 8), py + 24 + Math.sin(ang) * (r1 - 8));
              ctx.lineTo(cx + colW * 0.5 + Math.cos(ang) * (r1 + 8), py + 24 + Math.sin(ang) * (r1 + 8));
              ctx.stroke();
            }
          }
        }

        ctx.strokeStyle = breached ? '#f97316' : '#475569';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cx + 3, py, colW - 6, 48);
      }
    };
    drawPodGrateRow(124, false);
    drawPodGrateRow(reelTopY + reelAreaH + 8, true);
  } else if (slot.hasSubwayEnhancer) {
    reelTopY = 184;
    reelAreaH = 684;
    ctx.fillStyle = 'rgba(15, 7, 26, 0.95)';
    ctx.fillRect(reelLeftX, 122, reelAreaW, 54);
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(reelLeftX, 122, reelAreaW, 54);

    const slideX = m.phase === 'SPINNING' ? ((elapsed * 460) % colW) - colW * 0.5 : 0;
    for (let c = 0; c < m.cols; c++) {
      const cx = reelLeftX + c * colW;
      const mod = m.subwayCarts[c];
      const active = Boolean(mod);
      const cartX = cx + 6 + (m.phase === 'SPINNING' ? slideX * 0.28 : 0);
      const cartW = colW - 12;
      ctx.fillStyle = active ? (mod.includes('WILD') ? '#831843' : '#155e75') : '#0f172a';
      ctx.fillRect(cartX, 128, cartW, 38);
      ctx.strokeStyle = active ? '#a3e635' : '#475569';
      ctx.lineWidth = active ? 3 : 2;
      ctx.strokeRect(cartX, 128, cartW, 38);
      ctx.font = '900 16px Impact, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#fef08a' : '#64748b';
      ctx.fillText(active ? mod : 'LOCKED CART', cartX + cartW * 0.5, 153);
    }
  } else if (slot.hasLowRemovalBonus) {
    reelTopY = 176;
    reelAreaH = 692;
    ctx.fillStyle = 'rgba(28, 18, 6, 0.95)';
    ctx.fillRect(reelLeftX, 122, reelAreaW, 46);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(reelLeftX, 122, reelAreaW, 46);
    ctx.font = '900 18px Impact, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = m.purgedLowCount > 0 ? '#fde047' : '#a1a1aa';
    ctx.fillText(
      m.purgedLowCount > 0
        ? `☢ BUNKER PURGE ACTIVE: ${m.purgedLowCount} LOW SYMBOLS ELIMINATED • SAWBLADE ARMED ☢`
        : '☢ SCRAPYARD SAWBLADE TRACK • SCATTERS SHATTER BUNKER LOCKS ☢',
      S * 0.5,
      152
    );
  }

  // Heavy riveted industrial steel reel casing
  ctx.fillStyle = 'rgba(6, 9, 15, 0.80)';
  ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 6;
  ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = slot.palette.primary;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(reelLeftX + 4, reelTopY + 4, reelAreaW - 8, reelAreaH - 8);

  const cellH = reelAreaH / m.maxRows;
  const getColMetrics = (c) => ({ colRows: m.colHeights[c], cellH, topY: reelTopY, activeH: reelAreaH });
  const machineHasWin = m.lastWin > 0 && m.phase !== 'SPINNING';

  // Determine active sawblade / cleaver horizontal cut position
  const sawActive = m.sawbladeFxTimer > 0 || m.cleaverSlashTimer > 0;
  const sawTotal = m.sawbladeFxTimer > 0 ? 1.45 : 1.35;
  const sawTimer = Math.max(m.sawbladeFxTimer, m.cleaverSlashTimer);
  const sawProg = sawActive ? Math.min(1, 1 - sawTimer / sawTotal) : 0;
  const bladeX = reelLeftX + Math.min(1, sawProg * 1.25) * reelAreaW;

  ctx.save();
  ctx.beginPath();
  ctx.rect(reelLeftX + 2, reelTopY + 2, reelAreaW - 4, reelAreaH - 4);
  ctx.clip();

  for (let c = 0; c < m.cols; c++) {
    const rs = m.reelStates[c];
    const cx = reelLeftX + c * colW;
    const colRows = m.colHeights[c];
    const iconS = Math.min(colW - 10, cellH - 10);

    if (c > 0) {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.42)';
      ctx.fillRect(cx - 2, reelTopY, 4, reelAreaH);
    }

    // Locked 6th Reel with heavy steel chains & padlock (#06 Anarchy Alley)
    if (slot.hasLockedSixthReel && c === m.cols - 1 && !m.sixthReelUnlocked) {
      ctx.fillStyle = '#090d16';
      ctx.fillRect(cx + 3, reelTopY + 3, colW - 6, reelAreaH - 6);
      // Crossed steel grate bars
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 6;
      for (let y = reelTopY + 24; y < reelTopY + reelAreaH; y += 58) {
        ctx.beginPath();
        ctx.moveTo(cx + 8, y);
        ctx.lineTo(cx + colW - 8, y + 36);
        ctx.moveTo(cx + colW - 8, y);
        ctx.lineTo(cx + 8, y + 36);
        ctx.stroke();
      }
      drawPadlock(ctx, cx + colW * 0.5, reelTopY + reelAreaH * 0.5, 1.55, 0);
      ctx.font = '900 18px Impact, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f43f5e';
      ctx.fillText('LOCKED 6TH', cx + colW * 0.5, reelTopY + reelAreaH * 0.5 + 58);
      continue;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx + 1, reelTopY + 1, colW - 2, reelAreaH - 2);
    ctx.clip();

    if (rs.spinning) {
      for (let r = -1; r <= colRows; r++) {
        const symIdx = Math.abs(Math.floor(rs.scrollOffset + r + c * 3)) % 10;
        const frac = rs.scrollOffset % 1;
        const dy = reelTopY + (r + frac) * cellH + (cellH - iconS) * 0.5;
        ctx.globalAlpha = 0.84;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, symIdx, cx + (colW - iconS) * 0.5, dy, iconS, iconS);
      }
      ctx.globalAlpha = 1;
    } else {
      const bouncePx = rs.bounceTime < 0.26
        ? Math.sin(rs.bounceTime * 36) * Math.exp(-rs.bounceTime * 15) * 20
        : 0;

      for (let r = 0; r < colRows; r++) {
        const cell = m.gridCells[c][r];
        const cy = reelTopY + r * cellH + bouncePx;
        const cellCenterX = cx + colW * 0.5;
        const isCutByBlade = sawActive && r === m.sawbladeRow && bladeX >= cellCenterX;

        if (isCutByBlade) {
          drawSlicedSymbolHalves(ctx, vramEntry, cell.sym.atlasIndex, cx, cy, colW, cellH, iconS, Math.min(1, sawTimer));
        } else if (cell.splitWays > 1) {
          drawSplitFractureCell(ctx, vramEntry, cell, cx, cy, colW, cellH, elapsed, machineHasWin, slot);
        } else {
          drawStorySymbol(ctx, vramEntry, cell, cx, cy, colW, cellH, iconS, elapsed, machineHasWin, slot);
        }

        // Multiplier badge (e.g. Jumping Riot Wild x2 / x3 / x4!)
        if (cell.mult > 1 || (cell.sym.tier === 'wild' && m.freeSpinsLeft > 0)) {
          const shownM = Math.max(2, cell.mult || 2);
          ctx.fillStyle = '#991b1b';
          ctx.fillRect(cx + 8, cy + cellH - 34, 64, 26);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + 8, cy + cellH - 34, 64, 26);
          ctx.font = '900 18px Impact, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fde047';
          ctx.fillText(`WILD x${shownM}`, cx + 40, cy + cellH - 14);
        }
      }
    }
    ctx.restore();
  }

  // 2. Physical Sawblade / Heavy Butcher Cleaver slicing left-to-right!
  if (sawActive) {
    const sy = reelTopY + (m.sawbladeRow + 0.5) * cellH;
    const alpha = Math.min(1, sawTimer * 1.4);

    // Molten orange laser cut scar
    ctx.strokeStyle = `rgba(253, 224, 71, ${alpha})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(reelLeftX, sy);
    ctx.lineTo(bladeX, sy);
    ctx.stroke();

    ctx.save();
    ctx.translate(bladeX, sy);
    if (slot.hasCleaverCut) {
      // Sculpted heavy forged steel butcher cleaver with curved beveled edge & riveted grip!
      ctx.rotate(-0.24 + Math.sin(elapsed * 32) * 0.16);
      // Riveted dark walnut handle
      ctx.fillStyle = '#451a03';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.fillRect(-108, -22, 48, 18);
      ctx.strokeRect(-108, -22, 48, 18);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-94, -13, 3, 0, Math.PI * 2);
      ctx.arc(-74, -13, 3, 0, Math.PI * 2);
      ctx.fill();

      // Brushed steel cleaver blade with curved belly & glowing hot cutting edge
      const bg = ctx.createLinearGradient(-60, -40, 40, 28);
      bg.addColorStop(0, '#94a3b8');
      bg.addColorStop(0.55, '#f8fafc');
      bg.addColorStop(0.88, '#e2e8f0');
      bg.addColorStop(1, '#fef08a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-62, -26);
      ctx.lineTo(38, -36);
      ctx.lineTo(44, 18);
      ctx.quadraticCurveTo(-8, 34, -62, 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Hanging hole near cleaver tip
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(24, -20, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Rotating 16-tooth steel circular sawblade!
      ctx.rotate(elapsed * 30);
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const teeth = 16;
      for (let i = 0; i < teeth * 2; i++) {
        const rad = i % 2 === 0 ? 48 : 33;
        const a = (i / (teeth * 2)) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Shower of sparks spraying backward from cut point!
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    for (let sp = 0; sp < 9; sp++) {
      const ang = Math.PI + (sp - 4) * 0.26 + Math.sin(elapsed * 36 + sp) * 0.14;
      const len = 24 + (sp % 3) * 18;
      ctx.beginPath();
      ctx.moveTo(bladeX, sy);
      ctx.lineTo(bladeX + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  // 3. Jumping Wild Parabolic Arc Trail in Bonus (#01 & #06)
  if (m.wildJumpTimer > 0 && m.wildJumpArcs && m.wildJumpArcs.length > 0) {
    const p = Math.min(1, 1 - m.wildJumpTimer / 0.85);
    for (let i = 0; i < m.wildJumpArcs.length; i++) {
      const arc = m.wildJumpArcs[i];
      const sx = reelLeftX + (arc.fromCol + 0.5) * colW;
      const sy = reelTopY + (arc.fromRow + 0.5) * cellH;
      const ex = reelLeftX + (arc.toCol + 0.5) * colW;
      const ey = reelTopY + (arc.toRow + 0.5) * cellH;
      const mx = (sx + ex) * 0.5;
      const my = Math.min(sy, ey) - 115;

      // Glowing fiery parabola trail
      ctx.save();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.88)';
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();

      const inv = 1 - p;
      const wx = inv * inv * sx + 2 * inv * p * mx + p * p * ex;
      const wy = inv * inv * sy + 2 * inv * p * my + p * p * ey;
      const ws = Math.min(colW, cellH) * 0.72;
      drawAtlasSymbol(ctx, vramEntry.symbolsImg, 8, wx - ws * 0.5, wy - ws * 0.5, ws, ws);

      ctx.fillStyle = '#dc2626';
      ctx.fillRect(wx - 34, wy + ws * 0.28, 68, 26);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx - 34, wy + ws * 0.28, 68, 26);
      ctx.font = '900 17px Impact, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(`JUMP x${arc.mult}`, wx, wy + ws * 0.28 + 19);
      ctx.restore();
    }
  }

  ctx.restore();

  drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
  drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
}