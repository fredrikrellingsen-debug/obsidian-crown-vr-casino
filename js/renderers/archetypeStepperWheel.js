// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypeStepperWheel.js
// ARCHETYPE F: AUTHENTIC 3-DRUM STEPPER, ROYAL FORTUNE WHEEL & ARCTIC VAULT
//   - `#13 Ruby 777 Heritage`: 3 heavy curved cylindrical Vegas mechanical
//     drums (white/silver brushed reel bands, deep 3D top/bottom cylinder
//     shadow gradients, chrome dividers, glowing red center payline laser,
//     snappy mechanical stops, and roaring animated flames on 777s!)
//   - `#14 Sovereign Fortune Wheel` & `#20 Obsidian Crown Penthouse`: Ornate
//     24K gold/diamond frames + Concentric 16-Wedge Royal Fortune Wheel Bonus!
//   - `#11 Frostfang Ridge`: Frosted ice-crystal frame + Dark Arctic 3-Respin
//     Aurora Constellation Vault Board!
// ============================================================================

import { formatChips } from '../config.js';
import { drawAtlasSymbol } from '../symbolArt.js';
import {
  drawArchetypeHeaderAndFrame,
  drawStorySymbol,
  drawWinConnectorBeamsAndTicker,
  drawNearMissSpotlight
} from './sharedFX.js';

function renderMechanical3DrumStepper(ctx, m, vramEntry, elapsed) {
  const S = 1024;
  const slot = m.slot;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  // Top Vintage Vegas Illuminated Paytable Strip!
  const stripX = 34;
  const stripY = 120;
  const stripW = S - 68;
  ctx.fillStyle = 'rgba(42, 6, 12, 0.96)';
  ctx.fillRect(stripX, stripY, stripW, 56);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 3;
  ctx.strokeRect(stripX, stripY, stripW, 56);

  const tiers = [
    { t: '5x WILD ×3', v: '750x', c: '#fde047' },
    { t: 'RUBY 777 ×3', v: '150x', c: '#f87171' },
    { t: 'GOLD BELL ×3', v: '80x', c: '#fbbf24' },
    { t: 'TRIPLE BAR ×3', v: '45x', c: '#e2e8f0' }
  ];
  const tw = stripW / tiers.length;
  ctx.textAlign = 'center';
  for (let i = 0; i < tiers.length; i++) {
    const tx = stripX + (i + 0.5) * tw;
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(tiers[i].t, tx, stripY + 23);
    ctx.font = '900 22px Impact, Georgia, serif';
    ctx.fillStyle = tiers[i].c;
    ctx.fillText(tiers[i].v, tx, stripY + 48);
  }

  // Heavy Curved Mirror-Chrome 3-Drum Housing
  const housingX = 48;
  const housingY = 188;
  const housingW = S - 96;
  const housingH = 676;

  const chromeBorder = ctx.createLinearGradient(housingX, housingY, housingX + housingW, housingY + housingH);
  chromeBorder.addColorStop(0, '#f8fafc');
  chromeBorder.addColorStop(0.28, '#64748b');
  chromeBorder.addColorStop(0.52, '#ffffff');
  chromeBorder.addColorStop(0.78, '#475569');
  chromeBorder.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = chromeBorder;
  ctx.fillRect(housingX - 14, housingY - 12, housingW + 28, housingH + 24);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(housingX, housingY, housingW, housingH);

  const drumGap = 18;
  const drumW = (housingW - drumGap * 4) / 3;
  const drumH = housingH - 16;
  const drumTop = housingY + 8;
  const cellH = drumH / 3;
  const machineHasWin = m.lastWin > 0 && m.phase !== 'SPINNING';

  for (let c = 0; c < 3; c++) {
    const rs = m.reelStates[c];
    const dx = housingX + drumGap + c * (drumW + drumGap);

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, drumTop, drumW, drumH);
    ctx.clip();

    // 1. Curved Ivory / Silver Brushed Physical Drum Tape Background!
    const tapeG = ctx.createLinearGradient(dx, drumTop, dx, drumTop + drumH);
    tapeG.addColorStop(0, '#475569');
    tapeG.addColorStop(0.18, '#cbd5e1');
    tapeG.addColorStop(0.50, '#ffffff');
    tapeG.addColorStop(0.82, '#cbd5e1');
    tapeG.addColorStop(1, '#475569');
    ctx.fillStyle = tapeG;
    ctx.fillRect(dx, drumTop, drumW, drumH);

    // Subtle horizontal mechanical tape tick marks along drum edges
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    for (let ty = drumTop; ty < drumTop + drumH; ty += 24) {
      ctx.fillRect(dx + 4, ty, 8, 3);
      ctx.fillRect(dx + drumW - 12, ty, 8, 3);
    }

    const iconS = Math.min(drumW - 26, cellH - 18);

    if (rs.spinning) {
      // High-speed mechanical drum rotation with cylindrical foreshortening!
      for (let r = -1; r <= 3; r++) {
        const symIdx = Math.abs(Math.floor(rs.scrollOffset * 1.35 + r + c * 3)) % 10;
        const frac = (rs.scrollOffset * 1.35) % 1;
        const cy = drumTop + (r + frac) * cellH;
        const normDist = Math.abs((cy + cellH * 0.5) - (drumTop + drumH * 0.5)) / (drumH * 0.5);
        const foreshortenY = Math.max(0.58, 1 - normDist * 0.34);
        const hScaled = iconS * foreshortenY;
        ctx.globalAlpha = 0.88;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, symIdx, dx + (drumW - iconS) * 0.5, cy + (cellH - hScaled) * 0.5, iconS, hScaled);
      }
      ctx.globalAlpha = 1;
    } else {
      // Snappy mechanical stepper detent lock bounce!
      const snapPx = rs.bounceTime < 0.16
        ? Math.sin(rs.bounceTime * 52) * Math.exp(-rs.bounceTime * 24) * 14
        : 0;

      for (let r = 0; r < 3; r++) {
        const cell = m.gridCells[c][r];
        const cy = drumTop + r * cellH + snapPx;
        const isEdgeRow = r !== 1;
        const cylSquash = isEdgeRow ? 0.86 : 1.04;
        const isWin = Boolean(cell.isWinning) && machineHasWin;
        const isFlaming777 = cell.sym.id === 'ruby_777' || cell.sym.tier === 'wild';

        ctx.save();
        if (machineHasWin && !isWin) ctx.globalAlpha = 0.38;
        const zoom = isWin ? 1 + 0.11 * (0.5 + 0.5 * Math.sin(elapsed * 12)) : 1;
        const dw = iconS * zoom;
        const dh = iconS * cylSquash * zoom;
        const ix = dx + (drumW - dw) * 0.5;
        const iy = cy + (cellH - dh) * 0.5;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, cell.sym.atlasIndex, ix, iy, dw, dh);

        // Roaring multi-layered Vegas flames wrapping OVER & around 777s & 5x Wilds!
        if (isFlaming777) {
          ctx.globalCompositeOperation = 'screen';
          const flameGlow = ctx.createRadialGradient(
            dx + drumW * 0.5, cy + cellH * 0.55, dw * 0.15,
            dx + drumW * 0.5, cy + cellH * 0.55, dw * 0.62
          );
          flameGlow.addColorStop(0, 'rgba(254, 240, 138, 0.38)');
          flameGlow.addColorStop(0.55, 'rgba(249, 115, 22, 0.45)');
          flameGlow.addColorStop(1, 'rgba(220, 38, 38, 0)');
          ctx.fillStyle = flameGlow;
          ctx.fillRect(dx + 4, cy + 4, drumW - 8, cellH - 8);

          for (let f = 0; f < 11; f++) {
            const fx = ix + 10 + (f / 10) * (dw - 20);
            const edgeBoost = (f <= 2 || f >= 8) ? 1.45 : 0.95;
            const fh = (34 + 28 * Math.abs(Math.sin(elapsed * 22 + f * 1.4 + c))) * edgeBoost;
            const baseFy = iy + dh - 4;
            const fg = ctx.createLinearGradient(fx, baseFy, fx, baseFy - fh);
            fg.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
            fg.addColorStop(0.45, 'rgba(249, 115, 22, 0.85)');
            fg.addColorStop(1, 'rgba(220, 38, 38, 0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.moveTo(fx - 16, baseFy);
            ctx.quadraticCurveTo(fx + Math.sin(elapsed * 18 + f) * 9, baseFy - fh, fx + 16, baseFy);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // 2. Deep 3D Cylindrical Top & Bottom Curvature Shadow + Center Specular Glass Glint!
    const cylShadow = ctx.createLinearGradient(dx, drumTop, dx, drumTop + drumH);
    cylShadow.addColorStop(0, 'rgba(2, 6, 23, 0.78)');
    cylShadow.addColorStop(0.18, 'rgba(2, 6, 23, 0.24)');
    cylShadow.addColorStop(0.46, 'rgba(255, 255, 255, 0.16)');
    cylShadow.addColorStop(0.54, 'rgba(255, 255, 255, 0.04)');
    cylShadow.addColorStop(0.82, 'rgba(2, 6, 23, 0.24)');
    cylShadow.addColorStop(1, 'rgba(2, 6, 23, 0.80)');
    ctx.fillStyle = cylShadow;
    ctx.fillRect(dx, drumTop, drumW, drumH);

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(dx, drumTop, drumW, drumH);
    ctx.restore();
  }

  // 3. Glowing Red Center Laser Payline + Chrome Payline Arrows!
  const centerY = drumTop + drumH * 0.5;
  ctx.save();
  ctx.strokeStyle = '#ef4444';
  ctx.shadowColor = '#ef4444';
  ctx.shadowBlur = 16;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(housingX + 6, centerY);
  ctx.lineTo(housingX + housingW - 6, centerY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left & Right Chrome Payline Pointer Triangles
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(housingX - 10, centerY - 16);
  ctx.lineTo(housingX + 18, centerY);
  ctx.lineTo(housingX - 10, centerY + 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(housingX + housingW + 10, centerY - 16);
  ctx.lineTo(housingX + housingW - 18, centerY);
  ctx.lineTo(housingX + housingW + 10, centerY + 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const getColMetrics = () => ({ colRows: 3, cellH, topY: drumTop, activeH: drumH });
  drawWinConnectorBeamsAndTicker(
    ctx,
    m,
    getColMetrics,
    housingX + drumGap,
    drumTop,
    housingW - drumGap * 2,
    drumH,
    drumW + drumGap,
    elapsed
  );
}

/**
 * Concentric 16-Wedge 24K Royal Fortune Wheel Bonus Spinner (#14 & #20)!
 */
function renderRoyalFortuneWheelOverlay(ctx, m, elapsed) {
  const S = 1024;
  const lang = m._lang || 'en';
  const prog = Math.min(1, 1 - m.wheelBonusTimer / 2.25);
  const easeOut = 1 - Math.pow(1 - prog, 3);
  const wheelAngle = easeOut * Math.PI * 6.5 + (m.wheelTargetAngle || 0.38);

  ctx.save();
  ctx.fillStyle = 'rgba(6, 5, 16, 0.90)';
  ctx.fillRect(28, 122, S - 56, 748);

  const cx = 512;
  const cy = 492;
  const outerR = 305;
  const wedges = [
    { label: 'GRAND 500x', c: '#b45309' },
    { label: '10x MULT', c: '#1e1b4b' },
    { label: 'MINI 15x', c: '#065f46' },
    { label: '25x CROWN', c: '#312e81' },
    { label: 'MAJOR 100x', c: '#991b1b' },
    { label: '15x MULT', c: '#1e293b' },
    { label: 'MINOR 40x', c: '#581c87' },
    { label: '50x GOLD', c: '#78350f' },
    { label: 'MAJOR 100x', c: '#991b1b' },
    { label: '20x MULT', c: '#1e1b4b' },
    { label: 'MINI 15x', c: '#065f46' },
    { label: '75x CROWN', c: '#312e81' }
  ];
  const arcStep = (Math.PI * 2) / wedges.length;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(wheelAngle);

  for (let i = 0; i < wedges.length; i++) {
    const a0 = i * arcStep;
    const a1 = a0 + arcStep;
    ctx.fillStyle = wedges[i].c;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, outerR, a0, a1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Wedge text
    ctx.save();
    ctx.rotate(a0 + arcStep * 0.5);
    ctx.textAlign = 'right';
    ctx.font = '900 20px "Cinzel", Impact, serif';
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(wedges[i].label, outerR - 24, 7);
    ctx.restore();

    // Brass rim pegs
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(Math.cos(a0) * (outerR - 6), Math.sin(a0) * (outerR - 6), 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inner concentric 24K Multiplier Ring
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  // Outer 24K Gold Bezel Ring
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR + 6, 0, Math.PI * 2);
  ctx.stroke();

  // Center Hub Plaque
  ctx.fillStyle = '#422006';
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 20px "Cinzel", serif';
  ctx.fillStyle = '#fde047';
  ctx.fillText('ROYAL', cx, cy - 4);
  ctx.fillText('WHEEL', cx, cy + 22);

  // Top Diamond Pointer Flapper!
  const flapTilt = prog < 0.92 ? Math.sin(wheelAngle * wedges.length) * 0.22 : 0;
  ctx.save();
  ctx.translate(cx, cy - outerR - 14);
  ctx.rotate(flapTilt);
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-22, -18);
  ctx.lineTo(22, -18);
  ctx.lineTo(0, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.font = '900 32px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  const prizeStr = m.lastWin > 0 ? `+${formatChips(m.lastWin, lang)} CHIPS!` : 'SPINNING ROYAL JACKPOT WHEEL...';
  ctx.fillText(prog >= 0.88 ? `★ WHEEL AWARD: ${prizeStr} ★` : '★ ROYAL SOVEREIGN FORTUNE WHEEL ★', 512, 166, 880);
  ctx.restore();
}

/**
 * Dark Arctic *3-Respin Aurora Constellation Vault* Board (#11 Frostfang Ridge)!
 */
function renderArcticAuroraVaultBoard(ctx, m, elapsed) {
  const S = 1024;
  const lang = m._lang || 'en';
  const respins = m.phase === 'SPINNING' ? 2 : 3;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed, 'AURORA VAULT', `RESPINS: ${respins}`);

  const bx = 28;
  const by = 124;
  const bw = S - 56;
  const bh = 744;
  const cols = m.cols;
  const rows = m.maxRows;
  const colW = bw / cols;
  const cellH = bh / rows;

  // Deep Arctic night sky + shimmering Aurora Borealis curtains!
  const sky = ctx.createLinearGradient(0, by, 0, by + bh);
  sky.addColorStop(0, 'rgba(4, 24, 48, 0.96)');
  sky.addColorStop(1, 'rgba(2, 8, 20, 0.98)');
  ctx.fillStyle = sky;
  ctx.fillRect(bx, by, bw, bh);

  for (let a = 0; a < 5; a++) {
    const ax = bx + ((a + 0.5) / 5) * bw + Math.sin(elapsed * 1.8 + a) * 35;
    const ag = ctx.createLinearGradient(ax, by, ax, by + bh * 0.75);
    ag.addColorStop(0, 'rgba(45, 212, 191, 0.30)');
    ag.addColorStop(0.5, 'rgba(96, 165, 250, 0.18)');
    ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ag;
    ctx.fillRect(ax - 55, by + 4, 110, bh * 0.75);
  }

  // Frosted ice-crystal border
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 5;
  ctx.strokeRect(bx, by, bw, bh);

  const lockedNodes = [];
  const tags = ['5x', '10x', '15x', 'MINOR 25x', '50x', 'MAJOR 100x'];

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cx = bx + c * colW;
      const cy = by + r * cellH;
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx + 4, cy + 4, colW - 8, cellH - 8);

      const hasOrb = (m.gridCells[c]?.[r]?.sym?.id === 'aurora_orb') || ((c * 3 + r * 5 + (m.bonusSpinsPlayed || 1)) % 3 === 0);
      if (hasOrb && !(m.phase === 'SPINNING' && m.reelStates[c]?.spinning)) {
        const ox = cx + colW * 0.5;
        const oy = cy + cellH * 0.5;
        const label = tags[(c * 2 + r) % tags.length];
        lockedNodes.push({ x: ox, y: oy, label, isJackpot: label.includes('MINOR') || label.includes('MAJOR') });
      }
    }
  }

  // Glowing Constellation Energy Lines linking all locked Aurora Orbs!
  if (lockedNodes.length >= 2) {
    ctx.save();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.78)';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < lockedNodes.length - 1; i++) {
      ctx.moveTo(lockedNodes[i].x, lockedNodes[i].y);
      ctx.lineTo(lockedNodes[i + 1].x, lockedNodes[i + 1].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Draw glowing Aurora Orbs on top of constellation links
  for (let i = 0; i < lockedNodes.length; i++) {
    const nd = lockedNodes[i];
    const rad = Math.min(colW, cellH) * 0.36;
    const og = ctx.createRadialGradient(nd.x, nd.y, 6, nd.x, nd.y, rad);
    og.addColorStop(0, '#ffffff');
    og.addColorStop(0.45, nd.isJackpot ? '#fde047' : '#2dd4bf');
    og.addColorStop(1, '#0369a1');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(nd.x, nd.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '900 20px Impact, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090b';
    ctx.fillText(nd.label, nd.x, nd.y + 7);
  }

  // Vault Total Banner
  ctx.fillStyle = 'rgba(8, 27, 51, 0.95)';
  ctx.fillRect(222, by + bh - 62, 580, 50);
  ctx.strokeStyle = '#5eead4';
  ctx.lineWidth = 3;
  ctx.strokeRect(222, by + bh - 62, 580, 50);
  ctx.font = '900 24px "Cinzel", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(`❄ AURORA VAULT POT: +${formatChips(m.bonusSessionWin || m.lastWin || 0, lang)} ❄`, 512, by + bh - 29);
}

export function renderStepperWheelArchetype(ctx, m, vramEntry, elapsed) {
  const slot = m.slot;

  // 1. Authentic 3-Drum Cylindrical Vegas Mechanical Stepper (#13 Ruby 777 Heritage)
  if (slot.id === 'ruby-777-heritage') {
    renderMechanical3DrumStepper(ctx, m, vramEntry, elapsed);
    return;
  }

  // 2. Dark Arctic 3-Respin Aurora Constellation Vault (#11 Frostfang Ridge)
  if (slot.id === 'frostfang-ridge' && (m.freeSpinsLeft > 0 || m.vaultLockFxTimer > 0) && m.bonusIntroTimer <= 0 && m.bonusOutroTimer <= 0) {
    renderArcticAuroraVaultBoard(ctx, m, elapsed);
    return;
  }

  // 3. Royal Sovereign Wheel (#14) & Obsidian Crown Penthouse (#20)
  const S = 1024;
  drawArchetypeHeaderAndFrame(ctx, m, elapsed);

  if (m.wheelBonusTimer > 0) {
    renderRoyalFortuneWheelOverlay(ctx, m, elapsed);
    return;
  }

  const reelLeftX = 28;
  const reelTopY = 124;
  const reelAreaW = S - 56;
  const reelAreaH = 744;
  const colW = reelAreaW / m.cols;
  const cellH = reelAreaH / m.maxRows;
  const getColMetrics = (c) => ({ colRows: m.colHeights[c], cellH, topY: reelTopY, activeH: reelAreaH });
  const machineHasWin = m.lastWin > 0 && m.phase !== 'SPINNING';

  // Ornate 24K Gold / Frosted Ice-Crystal Bezel
  ctx.fillStyle = 'rgba(6, 8, 18, 0.74)';
  ctx.fillRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);
  ctx.strokeStyle = slot.id === 'frostfang-ridge' ? '#93c5fd' : '#fde047';
  ctx.lineWidth = 5;
  ctx.strokeRect(reelLeftX, reelTopY, reelAreaW, reelAreaH);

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
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.fillRect(cx - 2, reelTopY, 4, reelAreaH);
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
        ctx.globalAlpha = 0.85;
        drawAtlasSymbol(ctx, vramEntry.symbolsImg, symIdx, cx + (colW - iconS) * 0.5, dy, iconS, iconS);
      }
      ctx.globalAlpha = 1;
    } else {
      const bouncePx = rs.bounceTime < 0.26
        ? Math.sin(rs.bounceTime * 34) * Math.exp(-rs.bounceTime * 14) * 18
        : 0;

      for (let r = 0; r < colRows; r++) {
        const cell = m.gridCells[c][r];
        const cy = reelTopY + r * cellH + bouncePx;
        drawStorySymbol(ctx, vramEntry, cell, cx, cy, colW, cellH, iconS, elapsed, machineHasWin, slot);
      }
    }
    ctx.restore();

    // Bottom-to-Top Solid 24K Gold Crown Pillar Expansion on #20 Obsidian Crown Penthouse!
    if (slot.id === 'obsidian-crown-penthouse' && !rs.spinning && m.expandedColFxTimer > 0 && m.expandedCols.includes(c)) {
      const expP = Math.min(1, (1.95 - m.expandedColFxTimer) / 0.45);
      const goldH = reelAreaH * expP;
      const goldTop = reelTopY + reelAreaH - goldH;
      const gg = ctx.createLinearGradient(cx, goldTop, cx + colW, reelTopY + reelAreaH);
      gg.addColorStop(0, '#ffffff');
      gg.addColorStop(0.4, '#fde047');
      gg.addColorStop(1, '#b45309');
      ctx.fillStyle = gg;
      ctx.fillRect(cx + 3, goldTop, colW - 6, goldH);

      const relicSym = slot.symbols.find((s) => s.id === m.chosenRelicId) || slot.symbols[7];
      for (let r = 0; r < colRows; r++) {
        const ry = reelTopY + r * cellH + (cellH - iconS) * 0.5;
        if (ry + iconS * 0.5 >= goldTop) {
          drawAtlasSymbol(ctx, vramEntry.symbolsImg, relicSym.atlasIndex, cx + (colW - iconS) * 0.5, ry, iconS, iconS);
        }
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(cx + 4, goldTop + 2, colW - 8, Math.max(4, goldH - 4));
    }
  }

  ctx.restore();

  drawNearMissSpotlight(ctx, m, vramEntry, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
  drawWinConnectorBeamsAndTicker(ctx, m, getColMetrics, reelLeftX, reelTopY, reelAreaW, reelAreaH, colW, elapsed);
}