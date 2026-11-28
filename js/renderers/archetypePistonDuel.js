// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypePistonDuel.js
// ARCHETYPE C: PISTON NUDGE & DUEL (`iron-spur-no-mercy`, `dustwood-gallows`)
//   - Dramatic 2-3-3-3-1 wooden/iron Gallows frame on Dustwood Gallows where
//     Reel 5 is an isolated crimson Execution / Halving Double Cell!
//   - Tall 3-row Outlaw Piston Wilds nudging physically step-by-step (0.18s)
//     with white hydraulic steam puffs & slamming forged-iron x2/x3/x4 stamps!
//   - Crossfire / VS DUEL standoff overlay: 0.5s screen darken, revolver
//     crosshair reticles, bright muzzle flashes, and smoking bullet holes!
// ============================================================================

import { drawAtlasSymbol } from '../symbolArt.js';
import {
  drawArchetypeHeaderAndFrame,
  drawStorySymbol,
  drawWinConnectorBeamsAndTicker,
  drawNearMissSpotlight
} from './sharedFX.js';

function drawGallowsTimberCap(ctx, x, y, w, h, isExecutionReel) {
  if (h < 8 || w < 8) return;
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, isExecutionReel ? '#450a0a' : '#291509');
  g.addColorStop(0.5, '#140804');
  g.addColorStop(1, '#1f0d06');
  ctx.fillStyle = g;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

  // Wood grain lines
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.22)';
  ctx.lineWidth = 2;
  for (let ly = y + 14; ly < y + h - 8; ly += 16) {
    ctx.beginPath();
    ctx.moveTo(x + 8, ly);
    ctx.lineTo(x + w - 8, ly);
    ctx.stroke();
  }

  // Iron strap + hanging chain link
  ctx.strokeStyle = isExecutionReel ? '#dc2626' : '#78350f';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

  if (h > 40) {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3.5;
    const cx = x + w * 0.5;
    for (let cy = y + 12; cy < y + h - 18; cy += 16) {
      ctx.strokeRect(cx - 5, cy, 10, 12);
    }
  }
  ctx.restore();
}

export function renderPistonDuelArchetype(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  const reelLeftX = 28;
  const reelTopY = 124;
  const reelAreaW = S - 56;
  const reelAreaH = 744;
  const colW = reelAreaW / m.cols;

  // Charred western gallows outer beam frame
  ctx.fillStyle = 'rgba(12, 6, 4, 0.80)';
  ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 7;
  ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = slot.palette.primary;
  ctx.lineWidth = 2;
  ctx.strokeRect(reelLeftX + 5, reelTopY + 5, reelAreaW - 10, reelAreaH - 10);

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
    const iconS = Math.min(colW - 10, cellH - 10);
    const isExecutionCell = slot.id === 'dustwood-gallows' && c === m.cols - 1;

    if (c > 0) {
      ctx.fillStyle = 'rgba(180, 83, 9, 0.42)';
      ctx.fillRect(cx - 2, reelTopY, 4, reelAreaH);
    }

    if (isAsymMask && colRows < m.maxRows) {
      const padH = topY - reelTopY;
      drawGallowsTimberCap(ctx, cx, reelTopY, colW, padH, isExecutionCell);
      drawGallowsTimberCap(ctx, cx, topY + activeH, colW, reelTopY + reelAreaH - (topY + activeH), isExecutionCell);
    }

    // Pulsing Crimson Execution / Halving Double Cell Frame on Reel 5 (#19 Dustwood Gallows)
    if (isExecutionCell) {
      const pulse = 0.6 + 0.4 * Math.sin(elapsed * 9);
      ctx.fillStyle = `rgba(153, 27, 27, ${0.32 * pulse})`;
      ctx.fillRect(cx + 3, topY + 3, colW - 6, activeH - 6);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(cx + 4, topY + 4, colW - 8, activeH - 8);

      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(cx + 8, topY - 34, colW - 16, 28);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx + 8, topY - 34, colW - 16, 28);
      ctx.font = '900 15px Impact, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('HALVING CELL', cx + colW * 0.5, topY - 14);
    }

    const pistonSteps = (!rs.spinning && m.gridCells[c][0]) ? (m.gridCells[c][0].pistonSteps || 0) : 0;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx + 2, topY + 2, colW - 4, activeH - 4);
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
    } else if (pistonSteps > 0) {
      // TALL 3-ROW PISTON OUTLAW WILD BANNER NUDGING STEP-BY-STEP (0.18s per step)!
      const totalNudgeDur = pistonSteps * 0.18;
      const elapsedNudge = Math.max(0, 1.55 - (m.pistonFxTimer || 0));
      const rawStepProg = totalNudgeDur > 0 ? Math.min(1, elapsedNudge / totalNudgeDur) : 1;
      // Quantized mechanical step-ratchet curve so each 0.18s step slams hard!
      const stepped = Math.min(pistonSteps, Math.floor(rawStepProg * pistonSteps + 0.001));
      const subFrac = (rawStepProg * pistonSteps) - Math.floor(rawStepProg * pistonSteps);
      const smoothStep = rawStepProg >= 1 ? pistonSteps : (stepped + Math.pow(subFrac, 0.35));
      const remainingOffsetRows = Math.max(0, pistonSteps - smoothStep);
      const offsetPx = remainingOffsetRows * cellH * 0.72;

      const bannerY = topY + offsetPx;
      const bg = ctx.createLinearGradient(cx, bannerY, cx + colW, bannerY + activeH);
      bg.addColorStop(0, '#451a03');
      bg.addColorStop(0.5, '#7c2d12');
      bg.addColorStop(1, '#1c0a04');
      ctx.fillStyle = bg;
      ctx.fillRect(cx + 4, bannerY + 4, colW - 8, activeH - 8);

      // Vertical hydraulic steel piston rods on left & right of wild reel!
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx + 8, topY, 9, activeH);
      ctx.fillRect(cx + colW - 17, topY, 9, activeH);

      // Tall stacked character / emblem artwork inside the full-height Piston Banner
      for (let r = 0; r < colRows; r++) {
        const sy = bannerY + r * cellH + (cellH - iconS) * 0.5;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, 8, cx + (colW - iconS) * 0.5, sy, iconS, iconS);
      }

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 5;
      ctx.strokeRect(cx + 5, bannerY + 5, colW - 10, activeH - 10);

      // Hydraulic white steam puffs spraying from piston seals while nudging!
      if (m.pistonFxTimer > 0.6) {
        const steamA = Math.min(1, (m.pistonFxTimer - 0.6) * 1.4);
        for (let p = 0; p < 6; p++) {
          const sx = p % 2 === 0 ? cx + 16 + p * 6 : cx + colW - 16 - p * 6;
          const sy = topY + 22 + (p * 39) % Math.max(40, activeH - 40);
          ctx.fillStyle = `rgba(241, 245, 249, ${0.55 * steamA})`;
          ctx.beginPath();
          ctx.arc(sx, sy - (1 - steamA) * 24, 14 + (p % 3) * 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // GIANT METALLIC FORGED-IRON MULTIPLIER STAMP SLAMMING ONTO THE CHARACTER!
      const currentStampMult = 1 + Math.max(1, Math.min(pistonSteps, Math.ceil(smoothStep || 1)));
      const stampScale = m.pistonFxTimer > 0.9 ? 1 + 0.22 * Math.abs(Math.sin(elapsed * 26)) : 1;
      ctx.save();
      ctx.translate(cx + colW * 0.5, topY + activeH * 0.5);
      ctx.scale(stampScale, stampScale);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-66, -40, 132, 80);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(-66, -40, 132, 80);
      ctx.font = '800 14px "Arial Black", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fb923c';
      ctx.fillText('PISTON WILD', 0, -14);
      ctx.font = '900 40px "Arial Black", Georgia, serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`x${currentStampMult}`, 0, 28);
      ctx.restore();
    } else {
      const bouncePx = rs.bounceTime < 0.26
        ? Math.sin(rs.bounceTime * 34) * Math.exp(-rs.bounceTime * 14) * 18
        : 0;

      for (let r = 0; r < colRows; r++) {
        const cell = m.gridCells[c][r];
        const cy = topY + r * cellH + bouncePx;

        // If Execution / Halving Blade sliced Reel 5 in two (#19 Dustwood Gallows), show split x2 icons!
        if (isExecutionCell && cell.splitWays > 1 && vramEntry.symbolsImg) {
          const subS = Math.min(colW - 18, cellH * 0.46);
          drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, cx + (colW - subS) * 0.5, cy + 6, subS, subS);
          drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, cx + (colW - subS) * 0.5, cy + cellH * 0.52, subS, subS);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(cx + colW - 56, cy + 6, 48, 26);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.strokeRect(cx + colW - 56, cy + 6, 48, 26);
          ctx.font = '900 17px Impact, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ffffff';
          ctx.fillText('x2', cx + colW - 32, cy + 25);
        } else {
          drawStorySymbol(ctx, vramEntry, cell, cx, cy, colW, cellH, iconS, elapsed, machineHasWin, slot);
        }

        // Smoking bullet hole badge on Duel-converted Wilds!
        if (cell.sym.tier === 'wild' && (m.duelFxTimer > 0 || m.freeSpinsLeft > 0)) {
          const bx = cx + colW - 26;
          const by = cy + 26;
          ctx.fillStyle = '#09090b';
          ctx.beginPath();
          ctx.arc(bx, by, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
          ctx.beginPath();
          ctx.moveTo(bx, by - 9);
          ctx.quadraticCurveTo(bx - 8, by - 26, bx + 4, by - 40);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Crimson Halving Guillotine Slash across Reel 5 (#19 Dustwood Gallows)
  if (m.halvingBladeTimer > 0) {
    const alpha = Math.min(1, m.halvingBladeTimer);
    const r5 = getColMetrics(m.cols - 1);
    const rx = reelLeftX + (m.cols - 1) * colW;
    const ry = r5.topY + r5.activeH * 0.5;
    ctx.save();
    ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
    ctx.shadowColor = '#fde047';
    ctx.shadowBlur = 20;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(rx - 14, ry - 44);
    ctx.lineTo(rx + colW + 14, ry + 44);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }

  // CROSSFIRE / VS DUEL OVERLAY (0.55s standoff flash + revolver crosshairs + muzzle flashes!)
  if (m.duelFxTimer > 0) {
    const p = 1 - Math.max(0, m.duelFxTimer) / 1.15;
    const darkA = p < 0.45 ? 0.58 : Math.max(0, (1 - p) * 0.55);
    ctx.fillStyle = `rgba(8, 3, 2, ${darkA})`;
    ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);

    // Revolver crosshair reticles locking onto wild/winning targets!
    const targets = m.duelTargets && m.duelTargets.length > 0
      ? m.duelTargets
      : [{ col: 1, row: 1 }, { col: 3, row: 1 }];

    for (let i = 0; i < targets.length; i++) {
      const tg = targets[i];
      const cm = getColMetrics(tg.col);
      const tx = reelLeftX + (tg.col + 0.5) * colW;
      const ty = cm.topY + (Math.min(cm.colRows - 1, tg.row) + 0.5) * cm.cellH;
      const rad = 46;

      // Muzzle flash burst when shot fires (p in 0.25..0.65)
      if (p > 0.22 && p < 0.72) {
        const flashA = 1 - Math.abs(p - 0.45) / 0.28;
        const mg = ctx.createRadialGradient(tx, ty, 4, tx, ty, 78);
        mg.addColorStop(0, `rgba(255, 255, 255, ${flashA})`);
        mg.addColorStop(0.4, `rgba(253, 224, 71, ${flashA * 0.85})`);
        mg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(tx, ty, 78, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crimson western target reticle
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(tx, ty, rad, 0, Math.PI * 2);
      ctx.moveTo(tx - rad - 14, ty);
      ctx.lineTo(tx + rad + 14, ty);
      ctx.moveTo(tx, ty - rad - 14);
      ctx.lineTo(tx, ty + rad + 14);
      ctx.stroke();
    }

    // Center VS / DUEL Western Crest
    if (p < 0.78) {
      const badgeA = Math.min(1, (0.78 - p) * 2.5);
      ctx.save();
      ctx.globalAlpha = badgeA;
      ctx.translate(S * 0.5, reelTopY + 56);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(-190, -34, 380, 68);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.strokeRect(-190, -34, 380, 68);
      ctx.font = '900 34px Georgia, Impact, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('⚔ VS • HIGH NOON DUEL ⚔', 0, 12);
      ctx.restore();
    }
  }

  ctx.restore();

  drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
  drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
}