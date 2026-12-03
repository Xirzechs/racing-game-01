// main.js — boot, race state machine, camera, game loop and the screenshot
// states. The race is 3 laps around Sunset Loop, 4 cars, countdown start.
// ?shot=start|race|duel|finish poses the game for its screenshots: real
// renders of this same code, no staged images.

import { Car, resolveBumps } from './car.js';
import { aiInput } from './opponents.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { drawGround, drawRoad, drawDecor, TRACK_LENGTH } from './track.js';
import { drawHUD, drawTitle, drawCountdown, drawResults, START_BUTTON } from './hud.js';
import { clamp, formatTime } from './rng.js';

const W = 1280;
const H = 720;
const TOTAL_LAPS = 3;
const COUNTDOWN_BEAT = 0.8;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const sound = new Sound();
const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot') || 'start';

const DRIVERS = [
  { name: 'YOU', color: '#ff5a1f', number: 7, isPlayer: true, topSpeed: 545, lane: 0 },
  { name: 'VEX', color: '#2f7bff', number: 12, isPlayer: false, topSpeed: 528, lane: -26 },
  { name: 'NOVA', color: '#37c978', number: 23, isPlayer: false, topSpeed: 520, lane: 26 },
  { name: 'ORION', color: '#a06bff', number: 44, isPlayer: false, topSpeed: 512, lane: -12 },
];

let cars = [];
let player = null;
let state = 'title'; // title | countdown | racing | finished
let paused = false;
let raceTime = 0;
let countdownT = 0;
let countdownStep = -1;
let finishTimer = 0;
let banner = null;
let bannerUntil = 0;
let bannerColor = '#ffd43b';
let finalLapShown = false;
let results = [];
let bestLap = loadBest();

const camera = { x: 0, y: 0, zoom: 1.0 };

function loadBest() {
  try {
    const v = Number(window.localStorage.getItem('apex-rush-best'));
    return Number.isFinite(v) && v > 0 ? v : Infinity;
  } catch (e) {
    return Infinity;
  }
}

function saveBest(v) {
  try {
    window.localStorage.setItem('apex-rush-best', String(v));
  } catch (e) { /* private mode: best lap just does not persist */ }
}

function buildCars() {
  cars = DRIVERS.map((d) => new Car(d));
  player = cars[0];
  cars.forEach((car, i) => car.placeOnGrid(i));
  // Camera starts on the grid.
  camera.x = player.x;
  camera.y = player.y;
}

function resetRace() {
  buildCars();
  raceTime = 0;
  countdownT = 0;
  countdownStep = -1;
  finishTimer = 0;
  banner = null;
  finalLapShown = false;
  results = [];
  paused = false;
}

function startCountdown() {
  resetRace();
  state = 'countdown';
  countdownT = 0;
  sound.ensure();
}

function orderCars() {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (a.lapsDone !== b.lapsDone) return b.lapsDone - a.lapsDone;
    return b.s - a.s;
  });
}

function playerPosition() {
  return orderCars().indexOf(player) + 1;
}

function finishRace() {
  state = 'finished';
  const order = orderCars();
  results = order.map((car) => ({
    name: car.name,
    best: car.bestLap,
    total: car.finished
      ? car.finishTime
      : raceTime + (TRACK_LENGTH * (TOTAL_LAPS - car.lapsDone) - car.s) / Math.max(120, car.speed),
  }));
  if (Number.isFinite(player.bestLap)) saveBest(player.bestLap);
  sound.setEngine(0, false);
  sound.fanfare();
}

function showBanner(text, color, seconds) {
  banner = text;
  bannerColor = color || '#ffd43b';
  bannerUntil = raceTime + seconds;
}

function stepRace(dt) {
  raceTime += dt;
  // In the race/duel screenshot poses nobody holds the keys, so the player
  // car drives itself on the racing line and stays in the shot.
  const drive = (SHOT === 'race' || SHOT === 'duel')
    ? aiInput(player, null, raceTime)
    : input.drive;
  player.step(dt, drive, raceTime);
  for (let i = 1; i < cars.length; i += 1) {
    const ai = cars[i];
    ai.step(dt, aiInput(ai, player, raceTime), raceTime);
  }
  resolveBumps(cars);
  for (const car of cars) {
    if (!car.finished && car.lapsDone >= TOTAL_LAPS) {
      car.finished = true;
      car.finishTime = raceTime;
      if (car.isPlayer) showBanner('FINISH!', '#37c978', 2.5);
    }
  }
  if (player.lapsDone === TOTAL_LAPS - 1 && !finalLapShown) {
    finalLapShown = true;
    showBanner('FINAL LAP', '#ffffff', 2.5);
  }
  if (banner && raceTime > bannerUntil) banner = null;
  sound.setEngine(clamp(Math.abs(player.speed) / player.topSpeed, 0, 1), true);
  if (player.finished) {
    finishTimer += dt;
    const allDone = cars.every((c) => c.finished);
    if (allDone || finishTimer > 6) finishRace();
  }
}

function update(dt) {
  if (input.wasPressed('KeyM')) {
    const muted = sound.toggleMute();
    void muted;
  }
  if (state === 'title') {
    if (input.wasPressed('Enter') || input.wasPressed('NumpadEnter')) {
      startCountdown();
    } else if (input.mouse.clicked) {
      const b = START_BUTTON;
      const m = input.mouse;
      if (m.x >= b.x && m.x <= b.x + b.w && m.y >= b.y && m.y <= b.y + b.h) {
        sound.ensure();
        startCountdown();
      }
    }
    return;
  }
  if (input.wasPressed('KeyP') && (state === 'racing' || state === 'countdown')) {
    paused = !paused;
    sound.setEngine(0, false);
  }
  if (paused) return;
  if (input.wasPressed('KeyR') && state !== 'title') {
    startCountdown();
    return;
  }
  if (state === 'countdown') {
    countdownT += dt;
    const step = Math.floor(countdownT / COUNTDOWN_BEAT);
    if (step !== countdownStep) {
      countdownStep = step;
      if (step < 3) sound.countTick(false);
      else sound.countTick(true);
    }
    if (countdownT >= COUNTDOWN_BEAT * 4) {
      state = 'racing';
      showBanner('GO!', '#37c978', 0.9);
    }
    return;
  }
  if (state === 'racing') stepRace(dt);
  if (state === 'finished' && input.wasPressed('KeyR')) {
    state = 'title';
    resetRace();
  }
}

function render() {
  // Camera follows the player with a little look-ahead.
  const lead = 0.22;
  const tx = player.x + Math.cos(player.angle) * player.speed * lead;
  const ty = player.y + Math.sin(player.angle) * player.speed * lead;
  const k = 1 - Math.exp(-4.5 * 0.016);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#101319';
  ctx.fillRect(0, 0, W, H);
  const z = camera.zoom;
  ctx.setTransform(z, 0, 0, z, W / 2 - camera.x * z, H / 2 - camera.y * z);
  drawGround(ctx);
  drawRoad(ctx);
  drawDecor(ctx);
  const ordered = [...cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) car.draw(ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (state === 'title') {
    drawTitle(ctx, W, H, bestLap);
  } else if (state === 'countdown') {
    drawHUD(ctx, W, H, {
      player, cars, position: playerPosition(), raceTime: 0,
      totalLaps: TOTAL_LAPS, paused, muted: sound.muted, banner: null,
    });
    const step = Math.min(3, Math.floor(countdownT / COUNTDOWN_BEAT));
    const label = step < 3 ? String(3 - step) : 'GO!';
    drawCountdown(ctx, W, H, label, step >= 3);
  } else if (state === 'finished') {
    drawHUD(ctx, W, H, {
      player, cars, position: playerPosition(), raceTime,
      totalLaps: TOTAL_LAPS, paused, muted: sound.muted, banner: null,
    });
    drawResults(ctx, W, H, results, 'YOU');
  } else {
    drawHUD(ctx, W, H, {
      player, cars, position: playerPosition(), raceTime,
      totalLaps: TOTAL_LAPS, paused, muted: sound.muted,
      banner, bannerColor,
    });
  }
}

// ---- screenshot poses: the same race, frozen at four moments ----
function applyShot() {
  if (SHOT === 'race') {
    state = 'racing';
    raceTime = 47.3;
    player.placeAt(TRACK_LENGTH * 1.12, 0, 385);
    player.lapsDone = 1;
    player.lapTimes = [48.9];
    player.bestLap = 48.9;
    player.lapStart = 47.3;
    cars[1].placeAt(TRACK_LENGTH * 1.17, -26, 392);
    cars[1].lapsDone = 1;
    cars[1].lapTimes = [48.4];
    cars[1].bestLap = 48.4;
    cars[1].lapStart = 47.3;
    cars[2].placeAt(TRACK_LENGTH * 1.135, 26, 380);
    cars[2].lapsDone = 1;
    cars[2].lapTimes = [49.1];
    cars[2].bestLap = 49.1;
    cars[2].lapStart = 47.3;
    cars[3].placeAt(TRACK_LENGTH * 1.06, -14, 372);
    cars[3].lapsDone = 1;
    cars[3].lapTimes = [49.8];
    cars[3].bestLap = 49.8;
    cars[3].lapStart = 47.3;
    camera.x = player.x;
    camera.y = player.y;
  } else if (SHOT === 'duel') {
    state = 'racing';
    raceTime = 96.8;
    player.placeAt(TRACK_LENGTH * 1.63, -22, 305);
    player.lapsDone = 1;
    player.lapTimes = [49.4];
    player.bestLap = 49.4;
    player.lapStart = 96.8;
    cars[1].placeAt(TRACK_LENGTH * 1.63 + 34, 24, 302);
    cars[1].lapsDone = 1;
    cars[1].lapTimes = [48.8];
    cars[1].bestLap = 48.8;
    cars[1].lapStart = 96.8;
    cars[2].placeAt(TRACK_LENGTH * 1.58, 10, 315);
    cars[2].lapsDone = 1;
    cars[2].lapTimes = [50.2];
    cars[2].bestLap = 50.2;
    cars[2].lapStart = 96.8;
    cars[3].placeAt(TRACK_LENGTH * 1.55, -20, 308);
    cars[3].lapsDone = 1;
    cars[3].lapTimes = [50.9];
    cars[3].bestLap = 50.9;
    cars[3].lapStart = 96.8;
    camera.x = player.x;
    camera.y = player.y;
  } else if (SHOT === 'finish') {
    state = 'finished';
    raceTime = 153.08;
    player.placeAt(TRACK_LENGTH * 3 + 120, 0, 60);
    player.lapsDone = 3;
    player.lapTimes = [48.9, 49.6, 54.58];
    player.bestLap = 48.9;
    player.finished = true;
    player.finishTime = 153.08;
    cars[1].placeAt(TRACK_LENGTH * 3 + 260, -24, 40);
    cars[1].lapsDone = 3;
    cars[1].lapTimes = [48.4, 49.1, 53.92];
    cars[1].bestLap = 48.4;
    cars[1].finished = true;
    cars[1].finishTime = 151.42;
    cars[2].placeAt(TRACK_LENGTH * 3 + 40, 26, 30);
    cars[2].lapsDone = 3;
    cars[2].lapTimes = [49.1, 50.0, 57.45];
    cars[2].bestLap = 49.1;
    cars[2].finished = true;
    cars[2].finishTime = 156.55;
    cars[3].placeAt(TRACK_LENGTH * 2 + TRACK_LENGTH * 0.92, -10, 320);
    cars[3].lapsDone = 2;
    cars[3].lapTimes = [49.8, 51.3];
    cars[3].bestLap = 49.8;
    results = [
      { name: 'VEX', best: 48.4, total: 151.42 },
      { name: 'YOU', best: 48.9, total: 153.08 },
      { name: 'NOVA', best: 49.1, total: 156.55 },
      { name: 'ORION', best: 49.8, total: 161.2 },
    ];
    camera.x = player.x;
    camera.y = player.y;
  }
  void formatTime;
}

buildCars();
applyShot();
window.__apex = {
  get state() { return state; },
  get raceTime() { return raceTime; },
  cars,
  get player() { return player; },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;
  update(dt);
  render();
  input.drain();
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
