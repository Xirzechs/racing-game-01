// opponents.js — AI drivers: chase a point up the racing line, brake for
// corners by reading the bend ahead, hold a lane, and rubber-band gently
// so the pack never strings out into a procession.

import { pointAt, TRACK_LENGTH } from './track.js';
import { clamp, normAngle } from './rng.js';

export function aiInput(car, player, time) {
  const look = 150 + car.speed * 0.38;
  const target = pointAt(car.s + look);
  const ahead = pointAt(car.s + 300);
  const bend = Math.abs(normAngle(ahead.angle - target.angle));
  // Weave a little inside the lane so the pack does not look glued.
  const wobble = Math.sin(time * 0.35 + car.number * 2.1) * 12;
  const lane = car.lane + wobble;
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = normAngle(desired - car.angle);
  const steer = clamp(diff * 1.7, -1, 1);

  let targetSpeed = car.topSpeed * (1 - Math.min(0.55, bend * 1.5));
  // Rubber band: the pack stays within a few seconds of the player.
  if (player && !player.finished) {
    const gap = (player.lapsDone - car.lapsDone) * TRACK_LENGTH + (player.s - car.s);
    if (gap > 500) targetSpeed *= 1.10;
    else if (gap < -500) targetSpeed *= 0.93;
  }
  if (car.offroad) targetSpeed = Math.min(targetSpeed, 240);

  return {
    up: car.speed < targetSpeed,
    down: car.speed > targetSpeed + 70,
    steer,
  };
}
