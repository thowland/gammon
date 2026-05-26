#!/usr/bin/env node
/**
 * Synthesise placeholder sound effects for Gammon.
 *
 * Writes 16-bit PCM mono WAV files to `public/sounds/`. WAV is browser-
 * safe (all modern browsers play it via Web Audio API and `<audio>`) and
 * requires no external toolchain — this script uses only Node's built-in
 * `fs`. The clips are intentionally small (a few hundred milliseconds
 * each) so the precache footprint stays sub-megabyte.
 *
 * To regenerate after editing recipes:
 *
 *     node scripts/generate-sounds.mjs
 *
 * The `public/sounds/README.md` documents how a user can swap any of
 * these files for their own (same filename, mono PCM WAV or MP3).
 *
 * ADR-0022 captures the synthesis-then-replace strategy and explains
 * the recipe choices.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'sounds');
mkdirSync(OUT_DIR, { recursive: true });

/** Sample rate. 22.05 kHz is fine for short UI sounds and halves disk vs 44.1 kHz. */
const SR = 22050;

// ============================================================
// Synthesis primitives — Float32 sample buffers in [-1, 1]
// ============================================================

/** Zero-filled buffer of the given duration. */
function silence(durSec) {
  return new Float32Array(Math.max(0, Math.floor(SR * durSec)));
}

/** Pure sine at constant frequency. */
function sine(freq, durSec) {
  const samples = new Float32Array(Math.floor(SR * durSec));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.sin((2 * Math.PI * freq * i) / SR);
  }
  return samples;
}

/** Triangle wave at constant frequency (gentler harmonics than square). */
function triangle(freq, durSec) {
  const samples = new Float32Array(Math.floor(SR * durSec));
  for (let i = 0; i < samples.length; i++) {
    const phase = (freq * i) / SR;
    const f = phase - Math.floor(phase);
    samples[i] = f < 0.5 ? 4 * f - 1 : 3 - 4 * f;
  }
  return samples;
}

/** Sine whose frequency ramps linearly from `startFreq` to `endFreq`. */
function sweepSine(startFreq, endFreq, durSec) {
  const samples = new Float32Array(Math.floor(SR * durSec));
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / samples.length;
    const freq = startFreq + (endFreq - startFreq) * t;
    phase += (2 * Math.PI * freq) / SR;
    samples[i] = Math.sin(phase);
  }
  return samples;
}

/** White noise in [-1, 1]. Optionally seeded for reproducibility. */
function noise(durSec, seed = null) {
  const samples = new Float32Array(Math.floor(SR * durSec));
  if (seed === null) {
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  } else {
    // Mulberry32 PRNG, seeded — keeps repeated runs of this script
    // byte-identical so we don't churn git on every regenerate.
    let a = seed >>> 0;
    for (let i = 0; i < samples.length; i++) {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      samples[i] = r * 2 - 1;
    }
  }
  return samples;
}

/**
 * Apply an ADSR envelope to a buffer in-place.
 *
 *   - attack:  ramp 0 → 1   over `a` seconds
 *   - decay:   ramp 1 → s   over `d` seconds
 *   - sustain: hold s       until release starts
 *   - release: ramp s → 0   over `r` seconds (taken from the buffer's end)
 *
 * If `a + d + r > buffer length`, the envelope is clamped sensibly:
 * the sustain is empty and decay/release share whatever remains.
 */
function adsr(buf, a, d, s, r) {
  const len = buf.length;
  const aSamples = Math.min(len, Math.floor(SR * a));
  const dSamples = Math.min(len - aSamples, Math.floor(SR * d));
  const rSamples = Math.min(len - aSamples - dSamples, Math.floor(SR * r));
  const sustainEnd = len - rSamples;
  for (let i = 0; i < len; i++) {
    let env;
    if (i < aSamples) {
      env = aSamples === 0 ? 1 : i / aSamples;
    } else if (i < aSamples + dSamples) {
      env = dSamples === 0 ? s : 1 - (1 - s) * ((i - aSamples) / dSamples);
    } else if (i < sustainEnd) {
      env = s;
    } else {
      env = rSamples === 0 ? 0 : s * (1 - (i - sustainEnd) / rSamples);
    }
    buf[i] *= env;
  }
  return buf;
}

/** One-pole low-pass IIR (in-place). */
function lowpass(buf, cutoff) {
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / SR;
  const alpha = dt / (rc + dt);
  let prev = 0;
  for (let i = 0; i < buf.length; i++) {
    prev = prev + alpha * (buf[i] - prev);
    buf[i] = prev;
  }
  return buf;
}

/** One-pole high-pass IIR (in-place). */
function highpass(buf, cutoff) {
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / SR;
  const alpha = rc / (rc + dt);
  let prev = 0;
  let prevX = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = alpha * (prev + x - prevX);
    prev = y;
    prevX = x;
    buf[i] = y;
  }
  return buf;
}

/** Scale a buffer's samples by `factor` (in-place). */
function gain(buf, factor) {
  for (let i = 0; i < buf.length; i++) buf[i] *= factor;
  return buf;
}

/** Add buffers sample-wise; output length = max input length. */
function mix(...bufs) {
  const maxLen = Math.max(...bufs.map((b) => b.length));
  const out = new Float32Array(maxLen);
  for (const b of bufs) for (let i = 0; i < b.length; i++) out[i] += b[i];
  return out;
}

/** Concatenate buffers end-to-end. */
function append(...bufs) {
  const totalLen = bufs.reduce((s, b) => s + b.length, 0);
  const out = new Float32Array(totalLen);
  let offset = 0;
  for (const b of bufs) {
    out.set(b, offset);
    offset += b.length;
  }
  return out;
}

/** Mix `src` into `dst` starting at `dstOffsetSec`. Returns `dst`. */
function mixAt(dst, src, dstOffsetSec) {
  const offset = Math.floor(SR * dstOffsetSec);
  for (let j = 0; j < src.length && offset + j < dst.length; j++) {
    dst[offset + j] += src[j];
  }
  return dst;
}

/** Normalise to a peak of `peak` (default 0.9) so nothing clips. */
function normalise(buf, peak = 0.9) {
  let max = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > max) max = a;
  }
  if (max < 1e-6) return buf;
  const factor = peak / max;
  for (let i = 0; i < buf.length; i++) buf[i] *= factor;
  return buf;
}

// ============================================================
// WAV writer — 16-bit PCM mono
// ============================================================

function writeWav(filename, samples) {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // fmt chunk size
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28); // byte rate
  buf.writeUInt16LE(2, 32); // block align
  buf.writeUInt16LE(16, 34); // bits per sample
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(filename, buf);
}

// ============================================================
// Sound recipes — each returns a Float32Array
// ============================================================

/**
 * Dice roll — clatter of 3-5 short clicks of high-passed noise.
 * Variation `v` in [0..4] changes the click count, timing offset, and
 * filter cutoff slightly so the five files sound distinct without
 * standing out as obviously "the same sound, retuned."
 */
function diceRoll(v) {
  const clickCounts = [3, 4, 5, 4, 3];
  const clicks = clickCounts[v % clickCounts.length];
  const cutoffs = [2000, 2400, 2800, 1800, 2200];
  const cutoff = cutoffs[v % cutoffs.length];
  const dur = 0.35;
  const out = silence(dur + 0.1);
  for (let i = 0; i < clicks; i++) {
    // Slight per-variation jitter so the click pattern isn't a perfect
    // arpeggio. Seeded so re-runs produce identical files.
    const jitterSeed = (v + 1) * 37 + i * 7;
    const jitter = ((jitterSeed * 9301 + 49297) % 233280) / 233280 - 0.5; // [-0.5, 0.5)
    const clickStart = (i / clicks) * dur + 0.02 * jitter;
    const click = highpass(noise(0.05, jitterSeed), cutoff);
    adsr(click, 0.001, 0.03, 0.25, 0.02);
    gain(click, 0.5);
    mixAt(out, click, clickStart);
  }
  return normalise(out, 0.85);
}

/** Checker click — short woody "tock" with a quiet harmonic. */
function checkerMove() {
  const tone = sine(220, 0.08);
  const harm = gain(sine(660, 0.06), 0.3);
  adsr(tone, 0.001, 0.05, 0.2, 0.03);
  adsr(harm, 0.001, 0.04, 0.2, 0.02);
  return normalise(mix(tone, harm), 0.7);
}

/** Hit / zot — pitched descending sweep with a noise burst. */
function hit() {
  const sweep = sweepSine(900, 220, 0.22);
  const ns = lowpass(gain(noise(0.12, 11), 0.4), 1500);
  adsr(sweep, 0.001, 0.05, 0.5, 0.16);
  adsr(ns, 0.001, 0.03, 0.4, 0.08);
  return normalise(mix(sweep, ns));
}

/** Dance — sad descending pair (minor third). */
function dance() {
  // A3 → F3, both with a slow attack + long release.
  const n1 = sine(220, 0.32);
  const n2 = sine(174.61, 0.42);
  adsr(n1, 0.04, 0.05, 0.7, 0.22);
  adsr(n2, 0.05, 0.08, 0.6, 0.3);
  return normalise(append(n1, gain(n2, 0.85)), 0.75);
}

/** Bear off — bright two-note chime. C5 + G5. */
function bearOff() {
  const c5 = sine(523.25, 0.25);
  const g5 = gain(sine(783.99, 0.22), 0.55);
  adsr(c5, 0.005, 0.1, 0.5, 0.12);
  adsr(g5, 0.005, 0.1, 0.5, 0.1);
  return normalise(mix(c5, g5), 0.75);
}

/** Win — ascending C major arpeggio C-E-G-C5. */
function win() {
  const notes = [
    [523.25, 0.18], // C5
    [659.25, 0.18], // E5
    [783.99, 0.18], // G5
    [1046.5, 0.28], // C6
  ];
  const segments = notes.map(([f, d]) => {
    const s = sine(f, d);
    adsr(s, 0.01, 0.06, 0.55, 0.08);
    return s;
  });
  return normalise(append(...segments));
}

/** Loss — slow descending minor chord A4-F4-D4. */
function loss() {
  const notes = [
    [440, 0.3], // A4
    [349.23, 0.3], // F4
    [293.66, 0.55], // D4
  ];
  const segments = notes.map(([f, d]) => {
    const s = sine(f, d);
    adsr(s, 0.04, 0.08, 0.6, 0.18);
    return s;
  });
  return normalise(append(...segments), 0.75);
}

/** Gammon — win arpeggio + sustained major chord. */
function gammon() {
  const intro = win();
  const chord = mix(
    sine(523.25, 0.45),
    gain(sine(659.25, 0.45), 0.7),
    gain(sine(783.99, 0.45), 0.55),
    gain(sine(1046.5, 0.45), 0.45)
  );
  adsr(chord, 0.02, 0.12, 0.7, 0.2);
  return normalise(append(intro, chord));
}

/** Backgammon — three rising triads then a wide sustained chord. */
function backgammon() {
  function triad(freqs, dur) {
    const oscs = freqs.map((f, i) =>
      gain(sine(f, dur), (1 / Math.sqrt(freqs.length)) * (1 - i * 0.1))
    );
    const m = mix(...oscs);
    adsr(m, 0.01, 0.05, 0.7, 0.06);
    return m;
  }
  const a = triad([392, 493.88, 587.33], 0.18); // G major
  const b = triad([440, 554.37, 659.25], 0.18); // A major
  const c = triad([523.25, 659.25, 783.99], 0.2); // C major
  const final = triad([523.25, 659.25, 783.99, 1046.5], 0.6);
  return normalise(append(a, b, c, final));
}

/** Match-won — backgammon-style fanfare plus a high octave ping. */
function matchWon() {
  const fanfare = backgammon();
  const ping = sine(1568, 0.4); // G6
  adsr(ping, 0.005, 0.08, 0.65, 0.25);
  // Layer the ping atop the last 400ms of the fanfare.
  const out = new Float32Array(fanfare.length);
  out.set(fanfare);
  const start = Math.max(0, out.length - ping.length);
  for (let i = 0; i < ping.length; i++) {
    out[start + i] += ping[i] * 0.6;
  }
  return normalise(out);
}

/** Cube offer — bright bell-like "ding". */
function cubeOffer() {
  const tone = triangle(880, 0.28);
  const harm = gain(sine(1318.5, 0.22), 0.4);
  adsr(tone, 0.002, 0.06, 0.5, 0.2);
  adsr(harm, 0.002, 0.05, 0.45, 0.16);
  return normalise(mix(tone, harm), 0.7);
}

/** Cube take — rising acceptance sweep. */
function cubeTake() {
  const t = sweepSine(440, 660, 0.28);
  adsr(t, 0.01, 0.05, 0.6, 0.16);
  return normalise(t, 0.7);
}

/** Cube drop — descending deflating sweep. */
function cubeDrop() {
  const t = sweepSine(440, 220, 0.42);
  adsr(t, 0.01, 0.1, 0.55, 0.28);
  return normalise(t, 0.7);
}

/** Illegal move — soft "nope" — short low buzz. */
function illegalMove() {
  // Two quick triangle buzzes at low pitch.
  const a = triangle(180, 0.08);
  const b = triangle(160, 0.1);
  adsr(a, 0.001, 0.04, 0.4, 0.04);
  adsr(b, 0.001, 0.05, 0.35, 0.05);
  return normalise(append(a, b), 0.5);
}

// ============================================================
// Render to files
// ============================================================

const files = [
  ['dice-roll-1.wav', diceRoll(0)],
  ['dice-roll-2.wav', diceRoll(1)],
  ['dice-roll-3.wav', diceRoll(2)],
  ['dice-roll-4.wav', diceRoll(3)],
  ['dice-roll-5.wav', diceRoll(4)],
  ['checker-move.wav', checkerMove()],
  ['hit.wav', hit()],
  ['dance.wav', dance()],
  ['bear-off.wav', bearOff()],
  ['win.wav', win()],
  ['loss.wav', loss()],
  ['gammon.wav', gammon()],
  ['backgammon.wav', backgammon()],
  ['match-won.wav', matchWon()],
  ['cube-offer.wav', cubeOffer()],
  ['cube-take.wav', cubeTake()],
  ['cube-drop.wav', cubeDrop()],
  ['illegal-move.wav', illegalMove()],
];

let totalBytes = 0;
for (const [name, buf] of files) {
  const path = join(OUT_DIR, name);
  writeWav(path, buf);
  const bytes = 44 + buf.length * 2;
  totalBytes += bytes;
  const seconds = (buf.length / SR).toFixed(3);
  console.log(`  ${name.padEnd(22)} ${seconds}s ${(bytes / 1024).toFixed(1).padStart(6)} KB`);
}
console.log(`\nTotal: ${files.length} files, ${(totalBytes / 1024).toFixed(1)} KB`);
