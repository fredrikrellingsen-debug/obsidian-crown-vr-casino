// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypeSkyDrop.js
// ARCHETYPE D: SKY-DROP TUMBLE & LIGHTNING ORBS (`aether-spire`,
// `velvet-patisserie`, `jade-ziggurat`)
//   - ZERO SPINNING REELS! Symbols drop from the sky under real gravity
//     (`y = y0 + 0.5*g*t^2`) column-by-column with elastic landing bounce!
//   - Scatter / Stone Block Shatter: winning icons pulse bright white, lift up,
//     and explode into colored crystal/sugar/jade particles before replacements
//     gravity-drop in from above!
//   - Flying Multiplier Orbs / Glaze Bombs (`2x–500x`): shoot curved lightning
//     bolts / projectiles straight up into the `TOTAL MULTIPLIER` crest and
//     slam `BASE WIN × TOTAL MULT = FINAL WIN!` together!
// ============================================================================

import { formatChips } from '../config.js';
import { drawAtlasSymbol } from '../symbolArt.js';
import {
  drawArchetypeHeaderAndFrame,
  drawStorySymbol,
  drawWinConnectorBeamsAndTicker,
  drawNearMissSpotlight
} from './sharedFX.js';

function drawOpenSkyPillarFrame(ctx, slot, reelLeftX, reelTopY, reelAreaW, reelAreaH, m) {
  if (slot.id === 'aether-spire') {
    // Airy fluted white/gold Olympus marble columns on left & right — open sky top!
    ctx.fillStyle = 'rgba(8, 18, 42, 0.48)';
    ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);

    const drawPillar = (px) => {
      const pg = ctx.createLinearGradient(px, 0, px + 22, 0);
      pg.addColorStop(0, '#cbd5e1');
      pg.addColorStop(0.5, '#f8fafc');
      pg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = pg;
      ctx.fillRect(px, reelTopY, 22, reelAreaH);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(px - 4, reelTopY, 30, 14);
      ctx.fillRect(px - 4, reelTopY + reelAreaH - 14, 30, 14);
    };
    drawPillar(reelLeftX - 10);
    drawPillar(reelLeftX + reelAreaW - 12);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(reelLeftX + 12, reelTopY, reelAreaW - 24, reelAreaH);
  } else if (slot.id === 'velvet-patisserie') {
    // Pastel velvet & Parisian 24K gold filigree arch frame
    ctx.fillStyle = 'rgba(42, 10, 32, 0.56)';
    ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = 5;
    ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(reelLeftX + 7, reelTopY + 7, reelAreaW - 14, reelAreaH - 14);
  } else {
    // Jade Ziggurat: Carved Mayan temple monoliths + glowing Totem Step Multiplier Bar!
    ctx.fillStyle = 'rgba(4, 24, 16, 0.68)';
    ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 5;
    ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);

    // Step-Cascade Doubling Ladder Ribbon at top of temple
    const steps = ['1x', '2x', '4x', '8x', '16x'];
    const activeStep = Math.min(4, m.cascadeStepsActive || 0);
    const stepW = (reelAreaW - 40) / steps.length;
    for (let i = 0; i < steps.length; i++) {
      const sx = reelLeftX + 20 + i * stepW;
      const reached = i <= activeStep && (m.lastWin > 0 || m.freeSpinsLeft > 0);
      ctx.fillStyle = reached ? '#059669' : 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(sx + 4, reelTopY - 40, stepW - 8, 32);
      ctx.strokeStyle = reached ? '#fde047' : '#10b981';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 4, reelTopY - 40, stepW - 8, 32);
      ctx.font = '900 18px "Cinzel", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = reached ? '#fef08a' : '#94a3b8';
      ctx.fillText(`AVALANCHE ${steps[i]}`, sx + stepW * 0.5, reelTopY - 17);
    }
  }
}

export function renderSkyDropArchetype(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  const reelLeftX = 34;
  const reelTopY = slot.id === 'jade-ziggurat' ? 168 : 126;
  const reelAreaW = S - 68;
  const reelAreaH = slot.id === 'jade-ziggurat' ? 700 : 742;
  const colW = reelAreaW / m.cols;
  const cellH = reelAreaH / m.maxRows;
  const isStoneBlocks = slot.id === 'jade-ziggurat';

  drawOpenSkyPillarFrame(ctx, slot, reelLeftX, reelTopY, reelAreaW, reelAreaH, m);

  const getColMetrics = (c) => ({ colRows: m.colHeights[c], cellH, topY: reelTopY, activeH: reelAreaH });
  const machineHasWin = m.lastWin > 0 && m.phase !== 'SPINNING';

  // Cascade / Shatter timeline (1.75s total when a tumble win lands):
  //   tP in 0.00..0.30: Winning cluster symbols pulse bright white & levitate (-12px)
  //   tP in 0.30..0.62: Winning cluster shatters into 24 colored particles!
  //   tP in 0.62..1.00: Replacement & settled icons drop under gravity with bounce + Orbs zap crest!
  const cascadeActive = m.cascadeFxTimer > 0 && machineHasWin;
  const cascadeMax = m.cascadeMaxTimer || 1.75;
  const tP = cascadeActive ? Math.min(1, 1 - m.cascadeFxTimer / cascadeMax) : 1;

  const orbCells = [];

  ctx.save();
  ctx.beginPath();
  ctx.rect(reelLeftX + 2, reelTopY + 2, reelAreaW - 4, reelAreaH - 4);
  ctx.clip();

  for (let c = 0; c < m.cols; c++) {
    const rs = m.reelStates[c];
    const cx = reelLeftX + c * colW;
    const colRows = m.colHeights[c];
    const iconS = Math.min(colW - 10, cellH - 10);

    // Subtle airy column guide lines (no boxed mechanical reel cages!)
    if (c > 0) {
      ctx.fillStyle = isStoneBlocks ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(cx - 1, reelTopY + 8, 2, reelAreaH - 16);
    }

    for (let r = 0; r < colRows; r++) {
      const cell = m.gridCells[c][r];
      const baseCy = reelTopY + r * cellH;
      let drawCy = baseCy;

      if (m.phase === 'SPINNING') {
        // REAL GRAVITY SKY-DROP PHYSICS (ZERO reel strip scrolling!)
        // Phase A: Old grid falls out the bottom in first 0.16s
        // Phase B: New symbols drop individually from sky with gravity `0.5 * g * t^2`!
        const dropStart = 0.08 + c * (m.turbo ? 0.032 : 0.058) + (colRows - 1 - r) * 0.022;
        const dropDur = Math.max(0.16, rs.stopTime - dropStart);
        if (m.phaseTimer < dropStart) {
          // Old symbol accelerating downward out of frame!
          const outT = m.phaseTimer / Math.max(0.06, dropStart);
          drawCy = baseCy + outT * outT * (reelAreaH + 120);
          if (drawCy > reelTopY + reelAreaH) continue;
        } else if (m.phaseTimer < rs.stopTime) {
          const gProg = Math.min(1, (m.phaseTimer - dropStart) / dropDur);
          const fallQuad = gProg * gProg; // constant gravity acceleration!
          const startSkyY = reelTopY - (colRows - r + 1.2) * cellH;
          drawCy = startSkyY + (baseCy - startSkyY) * fallQuad;
        } else {
          // Elastic damped bounce upon landing!
          const bT = rs.bounceTime;
          if (bT < 0.28) {
            drawCy = baseCy - Math.abs(Math.sin(bT * 28)) * Math.exp(-bT * 12) * 24;
          }
        }
      } else if (cascadeActive) {
        if (cell.isWinning && cell.sym.id !== 'orb_mult') {
          if (tP < 0.30) {
            // Phase 1: Levitate & pulse bright white before shattering!
            const lift = Math.sin((tP / 0.30) * Math.PI * 0.5) * 13;
            drawCy = baseCy - lift;
          } else if (tP < 0.64) {
            // Phase 2: Explode into colored crystal / glaze / jade shards!
            const shP = (tP - 0.30) / 0.34;
            const shA = Math.max(0, 1 - shP);
            const centerX = cx + colW * 0.5;
            const centerY = baseCy + cellH * 0.5;
            ctx.save();
            for (let k = 0; k < 8; k++) {
              const ang = (k / 8) * Math.PI * 2 + c * 0.7 + r * 1.1;
              const dist = 10 + shP * iconS * 0.82;
              const px = centerX + Math.cos(ang) * dist;
              const py = centerY + Math.sin(ang) * dist + shP * shP * 28;
              ctx.fillStyle = k % 2 === 0 ? `rgba(255, 255, 255, ${shA})` : `${cell.sym.color || slot.palette.primary}`;
              ctx.globalAlpha = shA;
              ctx.beginPath();
              ctx.moveTo(px, py - 8);
              ctx.lineTo(px + 7, py + 5);
              ctx.lineTo(px - 7, py + 5);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
            continue;
          } else {
            // Phase 3: Refill drop from above with elastic bounce!
            const refP = Math.min(1, (tP - 0.64) / 0.26);
            const startY = baseCy - cellH * 1.8;
            drawCy = startY + (baseCy - startY) * Math.min(1, refP * refP * 1.15);
          }
        }
      }

      // Carved 3D Mayan stone block backing for Jade Ziggurat (#10)
      if (isStoneBlocks) {
        ctx.fillStyle = cell.isWinning && machineHasWin ? 'rgba(6, 95, 70, 0.92)' : 'rgba(20, 38, 30, 0.92)';
        ctx.fillRect(cx + 5, drawCy + 5, colW - 10, cellH - 10);
        ctx.strokeStyle = cell.isWinning && machineHasWin ? '#fde047' : '#34d399';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cx + 5, drawCy + 5, colW - 10, cellH - 10);
      }

      drawStorySymbol(ctx, vramEntry, cell, cx, drawCy, colW, cellH, iconS, elapsed, machineHasWin, slot);

      // White-hot pre-shatter charge flash
      if (cascadeActive && cell.isWinning && tP < 0.30) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(tP / 0.30) * 0.52})`;
        ctx.fillRect(cx + 6, drawCy + 6, colW - 12, cellH - 12);
      }

      // 2x–500x Lightning Orb / Glaze Bomb glowing multiplier badge!
      if (cell.sym.id === 'orb_mult' && cell.mult > 1) {
        const ox = cx + colW * 0.5;
        const oy = drawCy + cellH * 0.5;
        orbCells.push({ x: ox, y: oy, mult: cell.mult });

        ctx.save();
        ctx.fillStyle = slot.id === 'velvet-patisserie' ? 'rgba(190, 24, 93, 0.94)' : 'rgba(3, 105, 161, 0.94)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(ox - 38, oy - 20, 76, 40, 12) : ctx.rect(ox - 38, oy - 20, 76, 40);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = '900 24px Impact, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(`${cell.mult}x`, ox, oy + 9);
        ctx.restore();
      }
    }
  }

  ctx.restore();

  // FLYING LIGHTNING ORBS / GLAZE BOMBS ARCING UP INTO `TOTAL MULTIPLIER` CREST (848, 62)!
  if (orbCells.length > 0 && machineHasWin && (m.orbZapTimer > 0 || cascadeActive)) {
    const crestX = 848;
    const crestY = 62;
    const zapP = m.orbZapTimer > 0 ? Math.min(1, 1 - m.orbZapTimer / 1.35) : Math.max(0, (tP - 0.55) / 0.45);

    if (zapP > 0) {
      ctx.save();
      for (let i = 0; i < orbCells.length; i++) {
        const orb = orbCells[i];
        const mx = (orb.x + crestX) * 0.5 - 90;
        const my = Math.min(orb.y, crestY) - 40;

        // Curved Lightning / Glaze trajectory arc!
        ctx.strokeStyle = slot.id === 'velvet-patisserie' ? '#f472b6' : '#38bdf8';
        ctx.shadowColor = '#fde047';
        ctx.shadowBlur = 18;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(orb.x, orb.y);
        ctx.quadraticCurveTo(mx, my, crestX, crestY);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Flying glowing projectile along Bezier arc
        const tProj = Math.min(1, zapP * 1.4);
        const inv = 1 - tProj;
        const px = inv * inv * orb.x + 2 * inv * tProj * mx + tProj * tProj * crestX;
        const py = inv * inv * orb.y + 2 * inv * tProj * my + tProj * tProj * crestY;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Slam `BASE WIN × TOTAL MULT = FINAL WIN!` banner across upper-middle!
      const totalM = Math.max(2, m.displayTotalOrbMult || orbCells.reduce((s, o) => s + o.mult, 0));
      const baseApprox = Math.max(1, Math.round(m.lastWin / totalM));
      const lang = m._lang || 'en';
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(9, 13, 28, 0.95)';
      ctx.fillRect(192, reelTopY + 18, 640, 56);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(192, reelTopY + 18, 640, 56);
      ctx.font = '900 26px "Cinzel", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(
        `${formatChips(baseApprox, lang)}  ×  ${totalM}x ORBS  =  +${formatChips(m.lastWin, lang)}!`,
        512,
        reelTopY + 55,
        610
      );
      ctx.restore();
    }
  }

  drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
  drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
}