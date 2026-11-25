/**
 * The clip. Nothing settles for the first 4.7 s. Foliage and ground use
 * uneven gaps so they never fall into a tick-tock rhythm. Snow stages are
 * step functions (one frame, no fades); light and freeze are smooth.
 */
import { smoothstep } from './util.js';

export const TIMING = {
  capTimes: [4.7, 9.2, 11.6], // snow caps on trees and props: stage 1, 2, 3
  groundTimes: [5.6, 7.9, 10.6, 13.6], // ground: stage 1..4 (gaps 2.3, 2.7, 3.0 s)
  lightKeys: [
    [4.3, 0],
    [5.6, 0.12],
    [7.9, 0.38],
    [10.6, 0.62],
    [13.6, 0.86],
    [15.1, 1],
  ],
  freezeStart: 6.5,
  freezeDuration: 8.5,
  iceSnowTimes: [11.6, 13.1, 14.4], // snow on the ice: stage 1, 2, 3
  snowStops: [14.5, 15.5, 16.2], // per layer: no new fall after this (+-jitter)
};

export function winterAt(t, keys = TIMING.lightKeys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let k = 1; k < keys.length; k++) {
    const [t1, v1] = keys[k];
    if (t <= t1) {
      const [t0, v0] = keys[k - 1];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
  }
  return keys[keys.length - 1][1];
}

const countPassed = (list, t) => list.reduce((n, v) => n + (t >= v ? 1 : 0), 0);

/** Full render state at time t. */
export function stateAt(t) {
  return {
    t,
    capStage: countPassed(TIMING.capTimes, t),
    groundStage: countPassed(TIMING.groundTimes, t),
    winter: winterAt(t),
    freeze: smoothstep((t - TIMING.freezeStart) / TIMING.freezeDuration),
    iceSnowStage: countPassed(TIMING.iceSnowTimes, t),
  };
}

/** A state with every effect off: must render the original summer art. */
export const SUMMER = { t: 0, capStage: 0, groundStage: 0, winter: 0, freeze: 0, iceSnowStage: 0 };
/** Everything fully on. */
export const WINTER = { t: 30, capStage: 3, groundStage: 4, winter: 1, freeze: 1, iceSnowStage: 3 };
