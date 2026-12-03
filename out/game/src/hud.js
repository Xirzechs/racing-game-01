// hud.js — everything drawn in screen space: the race HUD (lap, position,
// time, speed, minimap), the title screen, the countdown, the banners and
// the results table. All panels are dark glass so they read over the track.

import { drawMinimap } from './track.js';
import { formatTime } from './rng.js';

export const START_BUTTON = { x: 490, y: 470, w: 300, h: 64 };

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,12,20,0.68)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.stroke();
}

function positionSuffix(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function drawHUD(ctx, W, H, view) {
  const { player, cars, position, raceTime, totalLaps, paused, muted } = view;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 16, 16, 190, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lapsDone + 1, totalLaps)}/${totalLaps}`, 32, 48);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`POS ${positionSuffix(position)}/${cars.length}`, 32, 82);
  // Top-centre: race time + best lap.
  panel(ctx, W / 2 - 130, 16, 260, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(raceTime), W / 2, 50);
  ctx.fillStyle = '#9aa5b8';
  ctx.font = '17px sans-serif';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, W / 2, 80);
  // Top-right: hints.
  panel(ctx, W - 206, 16, 190, 86);
  ctx.fillStyle = '#cfd6e4';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('P  pause', W - 190, 46);
  ctx.fillText(muted ? 'M  sound off' : 'M  sound on', W - 190, 72);
  // Bottom-right: speed.
  panel(ctx, W - 226, H - 106, 210, 90);
  const kmh = Math.round(Math.abs(player.speed) * 0.55);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), W - 66, H - 44);
  ctx.fillStyle = '#9aa5b8';
  ctx.font = '15px sans-serif';
  ctx.fillText('km/h', W - 30, H - 44);
  const ratio = Math.min(1, Math.abs(player.speed) / player.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(W - 210, H - 30, 178, 8);
  ctx.fillStyle = ratio > 0.85 ? '#ff5a1f' : '#37c978';
  ctx.fillRect(W - 210, H - 30, 178 * ratio, 8);
  // Bottom-left: minimap.
  drawMinimap(ctx, cars, 16, H - 156, 200, 140);
  // Centre banners.
  ctx.textAlign = 'center';
  if (view.banner) {
    ctx.font = 'bold 44px sans-serif';
    ctx.fillStyle = view.bannerColor || '#ffd43b';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 12;
    ctx.fillText(view.banner, W / 2, 150);
    ctx.shadowBlur = 0;
  }
  if (player.wrongWay && !player.finished) {
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = '#ff6b6b';
    ctx.fillText('⚠ WRONG WAY', W / 2, 200);
  }
  if (player.offroad && player.speed > 40) {
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#ffd43b';
    ctx.fillText('OFF TRACK — SLOWING DOWN', W / 2, H - 130);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(5,8,14,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2 - 8);
    ctx.fillStyle = '#9aa5b8';
    ctx.font = '19px sans-serif';
    ctx.fillText('P to resume  ·  R to restart', W / 2, H / 2 + 32);
  }
}

export function drawTitle(ctx, W, H, bestLap) {
  ctx.fillStyle = 'rgba(5,8,14,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('A P E X   R U S H', W / 2, 158);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('SUNSET CIRCUIT', W / 2, 248);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#cfd6e4';
  ctx.font = '21px sans-serif';
  ctx.fillText('3 laps  ·  4 cars  ·  beat the pack around Sunset Loop', W / 2, 292);
  ctx.fillText('Arrows / WASD to drive  ·  R restart  ·  P pause  ·  M mute', W / 2, 326);
  if (Number.isFinite(bestLap)) {
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(`Your best lap: ${formatTime(bestLap)}`, W / 2, 362);
  }
  // START button.
  const b = START_BUTTON;
  ctx.fillStyle = '#ff5a1f';
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('▶  START RACE', W / 2, b.y + 42);
  ctx.fillStyle = '#8b94a7';
  ctx.font = '16px sans-serif';
  ctx.fillText('or press Enter', W / 2, b.y + 96);
}

export function drawCountdown(ctx, W, H, label, big) {
  ctx.textAlign = 'center';
  ctx.font = `bold ${big ? 150 : 120}px sans-serif`;
  ctx.fillStyle = label === 'GO!' ? '#37c978' : '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 22;
  ctx.fillText(label, W / 2, H / 2 + 40);
  ctx.shadowBlur = 0;
}

export function drawResults(ctx, W, H, results, playerName) {
  ctx.fillStyle = 'rgba(5,8,14,0.66)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('🏁  RACE RESULTS', W / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('SUNSET CIRCUIT', W / 2, 184);
  const x0 = W / 2 - 330;
  const y0 = 240;
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9aa5b8';
  ctx.fillText('POS', x0, y0);
  ctx.fillText('DRIVER', x0 + 80, y0);
  ctx.fillText('BEST LAP', x0 + 330, y0);
  ctx.fillText('TOTAL', x0 + 480, y0);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(x0, y0 + 12);
  ctx.lineTo(x0 + 660, y0 + 12);
  ctx.stroke();
  results.forEach((r, i) => {
    const y = y0 + 52 + i * 48;
    const isPlayer = r.name === playerName;
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255,90,31,0.25)';
      ctx.beginPath();
      ctx.roundRect(x0 - 14, y - 30, 688, 44, 8);
      ctx.fill();
    }
    ctx.fillStyle = isPlayer ? '#ffb347' : '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(positionSuffix(i + 1), x0, y);
    ctx.fillText(r.name, x0 + 80, y);
    ctx.font = '21px sans-serif';
    ctx.fillText(formatTime(r.best), x0 + 330, y);
    ctx.fillText(formatTime(r.total), x0 + 480, y);
  });
  ctx.fillStyle = '#cfd6e4';
  ctx.font = '19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R to race again', W / 2, y0 + 52 + results.length * 48 + 44);
}
