// car.js — arcade car: throttle and steering, grip that fades with speed,
// grass that drags, bumper-to-bumper bumps, and lap + checkpoint tracking.
// One lap only counts after the car has passed the quarter, half and
// three-quarter marks, so cutting back across the line cannot cheat it.

import { pointAt, nearest, ROAD_HALF, TRACK_LENGTH } from './track.js';
import { clamp, normAngle } from './rng.js';

const ACCEL = 460;
const BRAKE = 640;
const REVERSE_MAX = 170;
const TURN_RATE = 2.75;
const CAR_HALF_LEN = 23;
const CAR_HALF_WID = 12;

export class Car {
  constructor({ name, color, number, isPlayer = false, topSpeed = 540, lane = 0 }) {
    this.name = name;
    this.color = color;
    this.number = number;
    this.isPlayer = isPlayer;
    this.topSpeed = topSpeed;
    this.lane = lane;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0;
    this.s = 0;
    this.offroad = false;
    this.lapsDone = 0;
    this.lapTimes = [];
    this.lapStart = 0;
    this.bestLap = Infinity;
    this.finished = false;
    this.finishTime = Infinity;
    this.checkpoints = [false, false, false];
    this.lastS = 0;
    this.wrongWay = false;
  }

  // Park on the grid: two cars per row, just behind the start line.
  placeOnGrid(slot) {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const back = TRACK_LENGTH - 70 - row * 85;
    const p = pointAt(back);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    this.x = p.x + nx * side * 30;
    this.y = p.y + ny * side * 30;
    this.angle = p.angle;
    this.speed = 0;
    this.s = back;
    this.lastS = back;
    this.lapsDone = 0;
    this.lapTimes = [];
    this.lapStart = 0;
    this.bestLap = Infinity;
    this.finished = false;
    this.finishTime = Infinity;
    this.checkpoints = [false, false, false];
  }

  // Put the car at an arbitrary point of the circuit (screenshot states).
  placeAt(distance, lateral, speed) {
    const p = pointAt(distance);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    this.x = p.x + nx * lateral;
    this.y = p.y + ny * lateral;
    this.angle = p.angle;
    this.speed = speed;
    this.s = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
    this.lastS = this.s;
    this.checkpoints = [true, true, true];
  }

  step(dt, input, raceTime) {
    if (this.finished) {
      // Coast to a stop past the line.
      this.speed = Math.max(0, this.speed - 300 * dt);
    } else {
      if (input.up) this.speed += ACCEL * dt;
      if (input.down) this.speed -= (this.speed > 30 ? BRAKE : 260) * dt;
      if (!input.up && !input.down) this.speed -= this.speed * 0.22 * dt;
      this.speed -= this.speed * 0.10 * dt; // rolling drag
    }
    const near = nearest(this.x, this.y);
    this.offroad = near.dist > ROAD_HALF - 4;
    const cap = this.offroad ? 250 : this.topSpeed;
    this.speed = clamp(this.speed, -REVERSE_MAX, cap);
    if (this.offroad && this.speed > 250) this.speed -= (this.speed - 250) * 1.6 * dt;

    const authority = clamp(Math.abs(this.speed) / 230, 0, 1) * (this.speed < 0 ? -1 : 1);
    this.angle += input.steer * TURN_RATE * authority * dt * (this.offroad ? 0.7 : 1);
    this.angle = normAngle(this.angle);
    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;

    const now = nearest(this.x, this.y);
    this.s = now.s;
    const trackDir = now.angle;
    this.wrongWay = this.speed > 60 && Math.cos(normAngle(this.angle - trackDir)) < -0.25;

    if (!this.finished) {
      const frac = this.s / TRACK_LENGTH;
      if (frac > 0.25) this.checkpoints[0] = true;
      if (frac > 0.5) this.checkpoints[1] = true;
      if (frac > 0.75) this.checkpoints[2] = true;
      const ds = this.s - this.lastS;
      if (ds < -TRACK_LENGTH / 2) {
        // Crossed the start line going forward.
        if (this.lapsDone === 0 && this.lapTimes.length === 0 && this.lapStart === 0) {
          this.lapStart = raceTime; // the race itself has started
        } else if (this.checkpoints[0] && this.checkpoints[1] && this.checkpoints[2]) {
          const lapTime = raceTime - this.lapStart;
          this.lapTimes.push(lapTime);
          if (lapTime < this.bestLap) this.bestLap = lapTime;
          this.lapsDone += 1;
          this.lapStart = raceTime;
          this.checkpoints = [false, false, false];
        }
      }
    }
    this.lastS = this.s;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 26, 15, this.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(this.angle);
    // Wheels.
    ctx.fillStyle = '#14161c';
    ctx.fillRect(-17, -14, 11, 6);
    ctx.fillRect(8, -14, 11, 6);
    ctx.fillRect(-17, 8, 11, 6);
    ctx.fillRect(8, 8, 11, 6);
    // Body.
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.roundRect(-CAR_HALF_LEN, -CAR_HALF_WID, 46, 24, 7);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.stroke();
    // Nose stripe + spoiler.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(14, -9, 6, 18);
    ctx.fillStyle = '#14161c';
    ctx.fillRect(-26, -15, 5, 30);
    // Cabin glass.
    ctx.fillStyle = '#1b2634';
    ctx.beginPath();
    ctx.roundRect(-7, -9, 17, 18, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(-4, -9, 4, 18);
    // Race number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(this.number), 1, 0);
    // Headlights.
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(21, -7, 2.4, 0, Math.PI * 2);
    ctx.arc(21, 7, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Player marker so the eye finds your car at a glance.
    if (this.isPlayer) {
      ctx.save();
      ctx.translate(this.x, this.y - 34);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(-8, -4);
      ctx.lineTo(8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

// Push overlapping cars apart and trade a little speed between them.
export function resolveBumps(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 42) {
        const push = (42 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg * 0.96;
        b.speed = avg * 0.96;
      }
    }
  }
}
