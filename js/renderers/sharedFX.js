// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/sharedFX.js
// Shared Zero-Allocation 2D Particle Pool, Bespoke Archetype Bezels,
// Clear Win Storytelling (35% Dim, 1.12x Zoom, Connector Beams, Clicking Ticker),
// Flaming +0.9s Near-Miss Tease, and Full-Screen Bonus Intro & Outro Posters!
// ============================================================================

import { formatChips, formatCompact, t } from '../config.js';
import { drawAtlasSymbol } from '../symbolArt.js';
import { ARCHETYPE_IDS, getBonusPosterMeta, getSlotArchetype } from './archetypeRegistry.js';

export const PARTICLE_POOL_SIZE = 56;

export function createParticlePool(slot) {
  const arch = getSlotArchetype(slot);
  let mode = 'gold';
  if (slot.id === 'neon-syndicate') mode = 'rain';
  else if (slot.id === 'frostfang-ridge') mode = 'snow';
  else if (slot.id === 'depth-charge' || slot.id === 'fjord-trawler') mode = 'bubbles';
  else if (arch === ARCHETYPE_IDS.LOCKDOWN) mode = 'sparks';
  else if (arch === ARCHETYPE_IDS.PISTON_DUEL || slot.id === 'blast-shaft-666' || slot.id === 'red-mesa-stampede' || slot.id === 'codex-sun-king') mode = 'embers';

  const pool = new Array(PARTICLE_POOL_SIZE);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    pool[i] = {
      x: (i * 97) % 1024,
      y: (i * 151) % 880,
      vx: ((i % 7) - 3) * 14,
      vy: mode === 'rain' ? 420 + (i % 5) * 60 : (mode === 'snow' ? 46 + (i % 4) * 16 : -(34 + (i % 6) * 14)),
      size: 2 + (i % 4) * 1.4,
      phase: i * 0.71,
      mode
    };
  }
  return pool;
}

export function drawAmbientParticles(ctx, m, elapsed) {
  const pool = m._ambientParticles;
  if (!pool) return;
  const slot = m.slot;
  const inBonus = m.freeSpinsLeft > 0 || m.inBonusSession;
  const speedMul = inBonus ? 1.65 : 1.0;

  ctx.save();
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    const tSec = elapsed * speedMul;
    const px = ((p.x + p.vx * tSec + Math.sin(tSec * 2.1 + p.phase) * 18) % 1024 + 1024) % 1024;
    const py = ((p.y + p.vy * tSec) % 880 + 880) % 880;
    const alpha = 0.25 + 0.38 * (0.5 + 0.5 * Math.sin(elapsed * 3.4 + p.phase));

    if (p.mode === 'rain') {
      ctx.strokeStyle = inBonus ? `rgba(236, 72, 153, ${alpha * 0.9})` : `rgba(34, 211, 238, ${alpha * 0.8})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - 10, py + 32);
      ctx.stroke();
    } else if (p.mode === 'snow') {
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha * 1.1})`;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 1.15, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.mode === 'bubbles') {
      ctx.strokeStyle = `rgba(94, 234, 212, ${alpha * 0.95})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.mode === 'sparks') {
      ctx.strokeStyle = i % 2 === 0 ? `rgba(253, 224, 71, ${alpha * 1.2})` : `rgba(249, 115, 22, ${alpha * 1.1})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(p.phase + elapsed * 4) * 9, py - 11);
      ctx.stroke();
    } else if (p.mode === 'embers') {
      ctx.fillStyle = i % 3 === 0 ? `rgba(254, 240, 138, ${alpha * 1.2})` : `rgba(249, 115, 22, ${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = i % 2 === 0 ? `rgba(254, 240, 138, ${alpha})` : `${slot.palette.primary}88`;
      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawBackdropAndTint(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  const isBL = m.cab.isBlackLabel;
  const inBonus = m.freeSpinsLeft > 0 || m.inBonusSession;

  if (vramEntry.bgImg) {
    ctx.drawImage(vramEntry.bgImg, 0, 0, S, S);
    ctx.fillStyle = isBL ? 'rgba(6, 8, 13, 0.44)' : 'rgba(8, 10, 18, 0.34)';
    ctx.fillRect(0, 0, S, S);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, slot.palette.bgTop);
    g.addColorStop(1, slot.palette.bgBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }

  // Distinct Bonus Mode Color Grading Shift!
  if (inBonus) {
    const meta = getBonusPosterMeta(slot);
    ctx.fillStyle = meta.tint;
    ctx.fillRect(0, 0, S, S);
    const pulse = 0.12 + 0.08 * Math.sin(elapsed * 5.2);
    const rad = ctx.createRadialGradient(512, 480, 120, 512, 480, 620);
    rad.addColorStop(0, 'rgba(0,0,0,0)');
    rad.addColorStop(1, `rgba(250, 204, 21, ${pulse})`);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, S, S);
  }

  drawAmbientParticles(ctx, m, elapsed);
}

/**
 * Draws the bespoke top header & outer archetype structural frame so each of
 * the 6 archetypes has an unmistakable silhouette at first glance.
 */
export function drawArchetypeHeaderAndFrame(ctx, m, elapsed, customRightLabel = null, customRightValue = null) {
  const S = 1024;
  const slot = m.slot;
  const lang = m._lang || 'en';
  const arch = getSlotArchetype(slot);
  const inBonus = m.freeSpinsLeft > 0 || m.inBonusSession;

  // Outer perimeter styling per archetype
  ctx.save();
  if (arch === ARCHETYPE_IDS.LOCKDOWN) {
    // Riveted steel & yellow/black hazard stripes top + sides
    ctx.fillStyle = '#0b0f17';
    ctx.fillRect(16, 12, S - 32, 98);
    // Hazard stripes along top lip
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, 14, S - 36, 12);
    ctx.clip();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(18, 14, S - 36, 12);
    ctx.fillStyle = '#09090b';
    for (let x = -20; x < S + 20; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x + 16, 14);
      ctx.lineTo(x + 6, 26);
      ctx.lineTo(x - 10, 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const flicker = Math.sin(elapsed * 29) > -0.75 ? 1 : 0.35;
    ctx.strokeStyle = m.nearMissActive ? '#ef4444' : slot.palette.primary;
    ctx.lineWidth = 4;
    ctx.globalAlpha = flicker;
    ctx.strokeRect(18, 14, S - 36, 96);
    ctx.globalAlpha = 1;

    // Digital LED 7-segment style WAYS counter box
    ctx.fillStyle = '#05070b';
    ctx.fillRect(698, 28, 294, 72);
    ctx.strokeStyle = inBonus ? '#fde047' : '#f97316';
    ctx.lineWidth = 3;
    ctx.strokeRect(698, 28, 294, 72);
    ctx.textAlign = 'center';
    ctx.font = '900 15px monospace';
    ctx.fillStyle = '#fb923c';
    ctx.fillText(customRightLabel || 'LIVE FRACTURE WAYS', 845, 48);
    ctx.font = '900 34px "Courier New", monospace';
    ctx.fillStyle = '#fde047';
    const waysDisplay = customRightValue !== null
      ? customRightValue
      : (m.phase === 'SPINNING'
          ? Math.floor(576 + ((elapsed * 9137) % 15000)).toLocaleString('en-US')
          : m.activeWaysCount.toLocaleString('en-US'));
    ctx.fillText(waysDisplay, 845, 86);
  } else if (arch === ARCHETYPE_IDS.EXCAVATION) {
    // Heavy cast-iron / submarine / containment header + GIANT GLOBAL MULT GAUGE
    const bg = ctx.createLinearGradient(18, 14, 18, 110);
    bg.addColorStop(0, '#1e293b');
    bg.addColorStop(0.5, '#090d16');
    bg.addColorStop(1, '#1c1917');
    ctx.fillStyle = bg;
    ctx.fillRect(18, 14, S - 36, 96);
    ctx.strokeStyle = slot.palette.primary;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 14, S - 36, 96);

    // Corner iron bolts
    ctx.fillStyle = '#94a3b8';
    for (const [bx, by] of [[28, 24], [S - 28, 24], [28, 100], [S - 28, 100]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Giant Global Multiplier Slam Gauge on right!
    const gPulse = m.detonatorFx.length > 0 ? 1 + 0.14 * Math.sin(elapsed * 28) : 1;
    ctx.save();
    ctx.translate(852, 62);
    ctx.scale(gPulse, gPulse);
    ctx.fillStyle = m.globalMultiplier > 1 ? '#7c2d12' : '#0f172a';
    ctx.fillRect(-138, -36, 276, 72);
    ctx.strokeStyle = m.globalMultiplier > 1 ? '#fde047' : slot.palette.primary;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(-138, -36, 276, 72);
    ctx.textAlign = 'center';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#fed7aa';
    ctx.fillText(customRightLabel || 'GLOBAL MULTIPLIER', 0, -13);
    ctx.font = '900 34px "Arial Black", system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(customRightValue !== null ? customRightValue : `x${m.globalMultiplier}`, 0, 24);
    ctx.restore();
  } else if (arch === ARCHETYPE_IDS.PISTON_DUEL) {
    // Charred western gallows timber + brass bullet rivets
    const wood = ctx.createLinearGradient(18, 14, 18, 110);
    wood.addColorStop(0, '#291509');
    wood.addColorStop(0.5, '#140904');
    wood.addColorStop(1, '#261107');
    ctx.fillStyle = wood;
    ctx.fillRect(18, 14, S - 36, 96);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 14, S - 36, 96);
    ctx.strokeStyle = slot.palette.primary;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 20, S - 48, 84);

    // Brass cartridge studs
    ctx.fillStyle = '#fbbf24';
    for (let s = 0; s < 5; s++) {
      ctx.beginPath();
      ctx.arc(694, 30 + s * 16, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#1c0a04';
    ctx.fillRect(710, 26, 278, 72);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(710, 26, 278, 72);
    ctx.textAlign = 'center';
    ctx.font = '900 15px Georgia, serif';
    ctx.fillStyle = '#fdba74';
    ctx.fillText(slot.id === 'dustwood-gallows' ? '2-3-3-3-1 GALLOWS WAYS' : 'OUTLAW PISTON WAYS', 849, 48);
    ctx.font = '900 30px Georgia, serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(m.activeWaysCount.toLocaleString('en-US'), 849, 84);
  } else if (arch === ARCHETYPE_IDS.SKYDROP) {
    // Airy open marble / velvet gold / carved jade header + TOTAL MULTIPLIER CREST!
    const crestBg = ctx.createLinearGradient(22, 14, S - 22, 110);
    crestBg.addColorStop(0, 'rgba(15, 23, 42, 0.84)');
    crestBg.addColorStop(0.5, 'rgba(30, 41, 59, 0.78)');
    crestBg.addColorStop(1, 'rgba(15, 23, 42, 0.84)');
    ctx.fillStyle = crestBg;
    ctx.fillRect(22, 14, S - 44, 96);
    ctx.strokeStyle = slot.palette.primary;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(22, 14, S - 44, 96);

    // Prominent TOTAL MULTIPLIER Crest (target of flying Lightning Orbs / Glaze Bombs!)
    const orbFlash = (m.orbZapTimer || 0) > 0 ? 1 + 0.16 * Math.sin(elapsed * 30) : 1;
    const shownMult = Math.max(1, m.displayTotalOrbMult || m.globalMultiplier || 1);
    ctx.save();
    ctx.translate(848, 62);
    ctx.scale(orbFlash, orbFlash);
    const og = ctx.createRadialGradient(0, 0, 8, 0, 0, 135);
    og.addColorStop(0, shownMult > 1 ? 'rgba(250, 204, 21, 0.45)' : 'rgba(56, 189, 248, 0.22)');
    og.addColorStop(1, 'rgba(15, 23, 42, 0.96)');
    ctx.fillStyle = og;
    ctx.fillRect(-140, -36, 280, 72);
    ctx.strokeStyle = shownMult > 1 ? '#fde047' : slot.palette.primary;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(-140, -36, 280, 72);
    ctx.textAlign = 'center';
    ctx.font = '900 15px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(slot.id === 'jade-ziggurat' ? 'AVALANCHE MULT' : 'TOTAL MULTIPLIER', 0, -12);
    ctx.font = '900 34px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`x${shownMult}`, 0, 24);
    ctx.restore();
  } else if (arch === ARCHETYPE_IDS.STEPPER_WHEEL) {
    // Chrome Vegas / 24K Royal Crown / Frosted Ice-Crystal Header
    const lux = ctx.createLinearGradient(20, 14, S - 20, 14);
    if (slot.id === 'ruby-777-heritage') {
      lux.addColorStop(0, '#450a0a');
      lux.addColorStop(0.5, '#7f1d1d');
      lux.addColorStop(1, '#450a0a');
    } else if (slot.id === 'frostfang-ridge') {
      lux.addColorStop(0, '#082f49');
      lux.addColorStop(0.5, '#0c4a6e');
      lux.addColorStop(1, '#082f49');
    } else {
      lux.addColorStop(0, '#1c1404');
      lux.addColorStop(0.5, '#422006');
      lux.addColorStop(1, '#1c1404');
    }
    ctx.fillStyle = lux;
    ctx.fillRect(20, 14, S - 40, 96);
    ctx.strokeStyle = slot.id === 'ruby-777-heritage' ? '#e2e8f0' : '#fde047';
    ctx.lineWidth = 5;
    ctx.strokeRect(20, 14, S - 40, 96);
    ctx.strokeStyle = slot.palette.primary;
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 20, S - 52, 84);

    ctx.fillStyle = 'rgba(7, 10, 20, 0.92)';
    ctx.fillRect(712, 26, 274, 72);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(712, 26, 274, 72);
    ctx.textAlign = 'center';
    ctx.font = '800 15px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#cbd5e1';
    const rLabel = customRightLabel || (slot.id === 'ruby-777-heritage' ? 'MECHANICAL DRUMS' : 'GRAND JACKPOT');
    ctx.fillText(rLabel, 849, 48);
    ctx.font = '900 28px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#fde047';
    const rVal = customRightValue !== null
      ? customRightValue
      : (slot.id === 'ruby-777-heritage' ? '21 PAYLINES' : `${slot.maxWinMult.toLocaleString('en-US')}x`);
    ctx.fillText(rVal, 849, 83);
  } else {
    // ARCHETYPE E: Pharaoh Gold / Nordic Timber / Cyber HUD / Synth Prism / Canyon Copper
    ctx.fillStyle = 'rgba(8, 11, 22, 0.92)';
    ctx.fillRect(20, 14, S - 40, 96);
    ctx.strokeStyle = slot.palette.primary;
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 14, S - 40, 96);
    ctx.strokeStyle = '#fde04788';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(26, 20, S - 52, 84);

    ctx.fillStyle = '#090d1a';
    ctx.fillRect(712, 26, 274, 72);
    ctx.strokeStyle = slot.palette.primary;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(712, 26, 274, 72);
    ctx.textAlign = 'center';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(customRightLabel || (slot.shiftingWays ? 'SHIFTING WAYS' : 'ACTIVE WAYS'), 849, 48);
    ctx.font = '900 29px system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(customRightValue !== null ? customRightValue : m.activeWaysCount.toLocaleString('en-US'), 849, 84);
  }

  // Left Title & Honest Calibrated MAX WIN Subtitle
  ctx.font = m.cab.isBlackLabel
    ? '900 30px "Arial Black", "Segoe UI", system-ui, sans-serif'
    : '900 30px "Cinzel", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(slot.name.toUpperCase(), 42, 58, 618);

  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = slot.palette.primary;
  const rawSub = (lang === 'no' ? slot.subtitleNo : slot.subtitleEn)
    .replace(/\s*•\s*50[.,]000x(\s*MAX)?/i, '');
  const subtitleText = rawSub + '  •  MAX ' + slot.maxWinMult.toLocaleString('en-US') + 'x';
  ctx.fillText(subtitleText, 42, 91, 618);
  ctx.restore();
}

/**
 * Draws a single symbol with universal Win Storytelling:
 *  - When m.lastWin > 0 & stopped: non-winning icons dim to 35% brightness,
 *    winning icons zoom-pulse (1.0 -> 1.12x) with a crisp radiant border!
 */
export function drawStorySymbol(ctx, vramEntry, cell, cx, cy, colW, cellH, iconS, elapsed, machineHasWin, slot) {
  const isWin = Boolean(cell.isWinning) && machineHasWin;
  const dimNonWin = machineHasWin && !isWin;

  ctx.save();
  if (dimNonWin) {
    ctx.globalAlpha = 0.35;
  }

  let drawS = iconS;
  if (isWin) {
    const zoom = 1.0 + 0.12 * (0.5 + 0.5 * Math.sin(elapsed * 11.5));
    drawS = iconS * zoom;

    const glow = ctx.createRadialGradient(
      cx + colW * 0.5, cy + cellH * 0.5, iconS * 0.1,
      cx + colW * 0.5, cy + cellH * 0.5, iconS * 0.58
    );
    glow.addColorStop(0, 'rgba(254, 249, 195, 0.55)');
    glow.addColorStop(0.6, `${slot.palette.primary}55`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx + 2, cy + 2, colW - 4, cellH - 4);
  }

  const ix = cx + (colW - drawS) * 0.5;
  const iy = cy + (cellH - drawS) * 0.5;
  if (!drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, ix, iy, drawS, drawS)) {
    ctx.fillStyle = cell.sym.color || slot.palette.primary;
    ctx.fillRect(ix + 10, iy + 10, drawS - 20, drawS - 20);
  }

  ctx.restore();

  if (isWin) {
    const pulse = 0.55 + 0.45 * Math.sin(elapsed * 13);
    ctx.save();
    ctx.strokeStyle = '#fef08a';
    ctx.shadowColor = slot.palette.primary;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 4.5 + pulse * 2.5;
    ctx.strokeRect(cx + 6, cy + 6, colW - 12, cellH - 12);
    ctx.restore();
  }
}

/**
 * Draws glowing payline / ways / cluster connector lines between winning cells
 * + a rolling win counter pill when a win lands.
 */
export function drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed) {
  if (m.lastWin <= 0 || m.phase === 'SPINNING') return;
  const slot = m.slot;
  const activeCols = (slot.hasLockedSixthReel && !m.sixthReelUnlocked) ? m.cols - 1 : m.cols;

  // Collect first winning center per column (or cluster centers)
  const colCenters = [];
  for (let c = 0; c < activeCols; c++) {
    const { colRows, cellH, topY } = getColMetrics(c);
    const rLim = slot.hasExcavationGrid ? Math.min(colRows, m.excavationRowsUnlocked) : colRows;
    const hits = [];
    for (let r = 0; r < rLim; r++) {
      const cl = m.gridCells[c] && m.gridCells[c][r];
      if (cl && cl.isWinning) {
        hits.push({ x: reelLeftX + (c + 0.5) * colW, y: topY + (r + 0.5) * cellH });
      }
    }
    if (hits.length > 0) colCenters.push(hits);
  }

  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.shadowColor = slot.palette.primary;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 4.5;

  if (slot.engineType === 'scatter_cascade') {
    // Clean radiant starlight halo rings on scatter-anywhere winning clusters (no cluttered zig-zag lines!)
    const flat = colCenters.flat();
    ctx.lineWidth = 3;
    for (let i = 0; i < flat.length; i++) {
      ctx.beginPath();
      ctx.arc(flat[i].x, flat[i].y, 26 + 4 * Math.sin(elapsed * 12 + i), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (colCenters.length >= 2) {
    // Ways / Payline glowing connector across winning columns
    for (let i = 0; i < colCenters.length - 1; i++) {
      const fromList = colCenters[i];
      const toList = colCenters[i + 1];
      for (let a = 0; a < Math.min(2, fromList.length); a++) {
        for (let b = 0; b < Math.min(2, toList.length); b++) {
          ctx.beginPath();
          ctx.moveTo(fromList[a].x, fromList[a].y);
          ctx.lineTo(toList[b].x, toList[b].y);
          ctx.stroke();
        }
      }
    }
  }

  // Rolling Win Counter Pill at bottom-center of reel window
  const shown = m.phase === 'CELEBRATING'
    ? m.celebrationDisplayWin
    : Math.round(m.winRollupValue !== undefined ? m.winRollupValue : m.lastWin);
  const lang = m._lang || 'en';
  const pillW = 360;
  const pillH = 54;
  const px = reelLeftX + (reelAreaW - pillW) * 0.5;
  const py = reelTopY + reelAreaH - pillH - 12;

  ctx.fillStyle = 'rgba(7, 10, 20, 0.94)';
  ctx.fillRect(px, py, pillW, pillH);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(px, py, pillW, pillH);
  ctx.shadowBlur = 0;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(`+${formatChips(shown, lang)}`, px + pillW * 0.5, py + 38, pillW - 24);
  ctx.restore();
}

/**
 * True Near-Miss Tease Overlay:
 *  - Dims already-stopped reels while keeping landed Scatters glowing brightly!
 *  - Ignites an animated blazing gold/crimson fire spotlight border around
 *    remaining spinning reels!
 */
export function drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed) {
  if (!m.nearMissActive || m.phase !== 'SPINNING') return;

  ctx.save();
  for (let c = 0; c < m.cols; c++) {
    const rs = m.reelStates[c];
    const cx = reelLeftX + c * colW;
    const { colRows, cellH, topY, activeH } = getColMetrics(c);

    if (!rs.spinning) {
      // Dim stopped reel to 40% so remaining spinning reels grab 100% focus
      ctx.fillStyle = 'rgba(3, 5, 12, 0.60)';
      ctx.fillRect(cx + 1, topY + 1, colW - 2, activeH - 2);

      // Re-highlight landed Scatters brightly above the dim scrim!
      const iconS = Math.min(colW - 8, cellH - 8);
      for (let r = 0; r < colRows; r++) {
        const cl = m.gridCells[c] && m.gridCells[c][r];
        if (cl && cl.sym.tier === 'scatter') {
          const cy = topY + r * cellH;
          const pulse = 1 + 0.08 * Math.sin(elapsed * 18 + c);
          const s = iconS * pulse;
          drawAtlasSymbol(ctx, vramEntry.symbolsImg, cl.sym.atlasIndex, cx + (colW - s) * 0.5, cy + (cellH - s) * 0.5, s, s);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 4;
          ctx.strokeRect(cx + 6, cy + 6, colW - 12, cellH - 12);
        }
      }
    } else {
      // Blazing Gold & Crimson Spotlight Fire Border around still-spinning reel!
      const fireG = ctx.createLinearGradient(cx, topY + activeH, cx, topY);
      fireG.addColorStop(0, 'rgba(239, 68, 68, 0.42)');
      fireG.addColorStop(0.5, 'rgba(245, 158, 11, 0.22)');
      fireG.addColorStop(1, 'rgba(254, 240, 138, 0.42)');
      ctx.fillStyle = fireG;
      ctx.fillRect(cx + 2, topY + 2, colW - 4, activeH - 4);

      ctx.strokeStyle = '#fde047';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 22;
      ctx.lineWidth = 7;
      ctx.strokeRect(cx + 4, topY + 4, colW - 8, activeH - 8);
      ctx.shadowBlur = 0;

      // Animated rising flame tongues at top & bottom of spinning reel
      for (let f = 0; f < 6; f++) {
        const fx = cx + ((f + 0.5) / 6) * colW;
        const fh = 18 + 16 * Math.abs(Math.sin(elapsed * 22 + f * 1.7 + c));
        ctx.fillStyle = f % 2 === 0 ? '#fde047' : '#ef4444';
        ctx.beginPath();
        ctx.moveTo(fx - 10, topY + activeH - 2);
        ctx.lineTo(fx, topY + activeH - 2 - fh);
        ctx.lineTo(fx + 10, topY + activeH - 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Top center pulsing BONUS TEASE callout
  ctx.fillStyle = 'rgba(153, 27, 27, 0.95)';
  ctx.fillRect(312, reelTopY + 10, 400, 40);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.strokeRect(312, reelTopY + 10, 400, 40);
  ctx.font = '900 22px Impact, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText('🔥 2 SCATTERS LOCKED — BONUS TEASE! 🔥', 512, reelTopY + 38);
  ctx.restore();
}

/**
 * Standard Footer Meters across all 20 machines (keeps BET / MID STATUS / CHIPS crisp)
 */
export function drawFooterMeters(ctx, m, spinCost, displayedWin, chipsBalance, lang) {
  const S = 1024;
  const slot = m.slot;
  ctx.fillStyle = 'rgba(4, 7, 15, 0.95)';
  ctx.fillRect(20, 884, S - 40, 120);
  ctx.strokeStyle = m.phase === 'CELEBRATING' ? '#fde047' : slot.palette.primary;
  ctx.lineWidth = m.phase === 'CELEBRATING' ? 5 : 3.5;
  ctx.strokeRect(20, 884, S - 40, 120);

  const betLabel = m.overdrive
    ? 'OVERDRIVE BET'
    : (m.turbo ? `${t(lang, 'totalBet')} ⚡` : t(lang, 'totalBet'));
  const midLabel = m.fxBanner || (
    m.stickyRespinsLeft > 0
      ? 'PRISM STICKY RESPIN!'
      : (m.freeSpinsLeft > 0 ? `FREE SPINS: ${m.freeSpinsLeft}/${m.freeSpinsTotal}` : t(lang, 'lastWin'))
  );
  const readouts = [
    { l: betLabel, v: formatChips(spinCost, lang), c: m.overdrive ? '#f87171' : '#ffffff', x: 185 },
    { l: midLabel, v: formatChips(displayedWin, lang), c: displayedWin > 0 ? '#fde047' : '#94a3b8', x: 512 },
    { l: t(lang, 'chips'), v: formatCompact(chipsBalance), c: '#4ade80', x: 839 }
  ];
  for (let i = 0; i < readouts.length; i++) {
    const rd = readouts[i];
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(rd.l, rd.x, 920, 310);
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillStyle = rd.c;
    ctx.fillText(rd.v, rd.x, 972, 290);
  }
}

/**
 * Full-Screen Bonus Intro & Bonus Outro Splash Posters inside the 1024x1024 screen!
 */
export function drawBonusIntroOrOutroOverlay(ctx, m, vramEntry, elapsed, lang) {
  const S = 1024;
  const meta = getBonusPosterMeta(m.slot);

  if (m.bonusIntroTimer > 0) {
    // Do not cover Codex Golden Book Ceremony if book ceremony is actively drawing its own centerpiece!
    if (m.slot.id === 'codex-sun-king' && m.bookCeremonyTimer > 0) return;

    const alpha = Math.min(1, m.bonusIntroTimer * 3.0);
    ctx.save();
    ctx.globalAlpha = alpha;

    const bg = ctx.createRadialGradient(512, 460, 60, 512, 460, 560);
    bg.addColorStop(0, 'rgba(20, 24, 44, 0.95)');
    bg.addColorStop(1, 'rgba(3, 5, 12, 0.97)');
    ctx.fillStyle = bg;
    ctx.fillRect(28, 120, S - 56, 752);

    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 128, S - 72, 736);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(50, 142, S - 100, 708);

    // Showcase Scatter & Wild emblems from atlas
    const pulse = 1 + 0.08 * Math.sin(elapsed * 10);
    const iconS = 176 * pulse;
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, 9, 300 - iconS * 0.5, 295 - iconS * 0.5, iconS, iconS);
    drawAtlasSymbol(ctx, vramEntry.symbolsImg, 8, 724 - iconS * 0.5, 295 - iconS * 0.5, iconS, iconS);

    ctx.textAlign = 'center';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillStyle = meta.accent;
    ctx.fillText('★ FEATURE TRIGGERED ★', 512, 210);

    ctx.font = '900 56px "Cinzel", Impact, serif';
    ctx.fillStyle = '#fde047';
    ctx.shadowColor = meta.accent;
    ctx.shadowBlur = 20;
    ctx.fillText(lang === 'no' ? meta.titleNo : meta.titleEn, 512, 462, 860);
    ctx.shadowBlur = 0;

    // Giant Awarded Spins / Respins Plaque
    ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    ctx.fillRect(242, 504, 540, 112);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.strokeRect(242, 504, 540, 112);
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    const countLabel = `${m.freeSpinsTotal || m.freeSpinsLeft || 8} FREE SPINS`;
    ctx.fillText(countLabel, 512, 578, 500);

    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(lang === 'no' ? meta.featureNo : meta.featureEn, 512, 682, 860);

    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(lang === 'no' ? 'TRYKK SPINN FOR Å STARTE NÅ...' : 'PRESS SPIN TO START IMMEDIATELY...', 512, 816);
    ctx.restore();
    return;
  }

  if (m.bonusOutroTimer > 0) {
    const alpha = Math.min(1, m.bonusOutroTimer * 2.5);
    ctx.save();
    ctx.globalAlpha = alpha;

    const bg = ctx.createRadialGradient(512, 470, 50, 512, 470, 560);
    bg.addColorStop(0, 'rgba(66, 32, 6, 0.96)');
    bg.addColorStop(1, 'rgba(5, 7, 15, 0.97)');
    ctx.fillStyle = bg;
    ctx.fillRect(28, 120, S - 56, 752);

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 9;
    ctx.strokeRect(36, 128, S - 72, 736);
    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(52, 144, S - 104, 704);

    ctx.textAlign = 'center';
    ctx.font = '900 30px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(lang === 'no' ? '★ BONUSRUNDE FULLFØRT ★' : '★ BONUS ROUND COMPLETE ★', 512, 248);

    ctx.font = '900 58px "Cinzel", Impact, serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(lang === 'no' ? 'TOTAL BONUSGEVINST' : 'TOTAL BONUS WIN', 512, 348);

    ctx.fillStyle = 'rgba(9, 13, 26, 0.96)';
    ctx.fillRect(152, 398, 720, 178);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 5;
    ctx.strokeRect(152, 398, 720, 178);

    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 24;
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`+${formatChips(m.bonusSessionWin || m.lastWin || 0, lang)}`, 512, 512, 680);
    ctx.shadowBlur = 0;

    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(`${m.bonusSessionSpins || 8} BONUS SPINS PLAYED • CHIPS CREDITED`, 512, 650);

    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(lang === 'no' ? 'TRYKK SPINN FOR Å FORTSETTE' : 'PRESS SPIN TO CONTINUE', 512, 812);
    ctx.restore();
  }
}