# ADR-0022: Sound effects — Web Audio engine, synthesised placeholders, pure trigger logic

- **Date:** 2026-05-26
- **Status:** Accepted
- **Phase:** 2 (Sound effects)

## Context

PRD §3.8 lists sound effects as a Phase 2 item: "dice roll, checker
click, hit." We're shipping a fuller set with the same mute-by-default
toggle the settings panel already has from Sprint 8. The requested
list at implementation time was:

> rolling dice (5 variations), checkers clicking when moved, a zot
> sound when someone is hit, a sad sound when the user is forced to
> dance, sounds for moving checkers off the board, sounds for a loss,
> a win, a gammon, and a backgammon.

A review of game events identified three gaps the user agreed to
include: **cube offer/take/drop** (we just shipped the doubling cube
in ADR-0020/0021), **match-won** (distinct from a single-game win),
and **illegal-move attempts** (already surfaces via the status
message). Eighteen distinct clips total.

## Decisions

### 1. WAV files, generated in-repo by a Node script

`scripts/generate-sounds.mjs` synthesises every clip with Web Audio
primitives (sine, triangle, sweep, noise, ADSR envelope) and writes
16-bit PCM mono WAV at 22.05 kHz to `public/sounds/`. Total budget:
**~443 KB** for all 18 files.

Alternatives considered:

- **MP3 / OGG.** Smaller than WAV (~5-10× compression for short
  clips), but generation requires `lame`/`oggenc`/`ffmpeg`, none of
  which are installed on the dev environment. We'd either need to
  add a build-time dependency or commit pre-encoded blobs. Given
  WAV's universal browser support and the per-clip budget of
  <60 KB, the size penalty is fine for a static SPA.
- **Runtime synthesis via Web Audio.** Considered — would eliminate
  the file bundle entirely. Rejected because the user explicitly
  asked for files they can replace with hand-curated recordings,
  and because runtime synthesis would couple the audio aesthetics
  to the code (every change is a code change).
- **Pre-recorded samples from a sound library.** Rejected for v1:
  we need 18 clips with consistent loudness and length budgets;
  matching that from an external library is more effort than
  synthesising. The synthesised placeholders are the baseline; the
  README documents the file-swap workflow for refinement.

The generation script is **deterministic** — PRNGs inside the
dice-clatter recipes are seeded, so re-running with no changes
produces byte-identical files. This avoids churning git history.

### 2. Pure trigger logic, separate from playback

`src/audio/triggers.ts` exports `computeSoundsToPlay(prev, next,
illegalAttempt)` — a pure function returning the ordered list of
`SoundId`s to play. No `AudioContext`, no React, no side effects.
This is the seam that's unit-tested heavily (22 tests covering each
sound's trigger condition + precedence rules).

The hook `src/ui/useSoundEffects.ts` consumes that list and asks the
engine to play it. The split lets us:

- Pin every decision (gammon vs match-won vs win, cube-drop
  suppresses win/loss) in fast pure tests.
- Run the React layer under jsdom (which has no Web Audio) with a
  recording mock engine.
- Refactor the audio engine without touching trigger logic, or
  vice-versa.

Precedence rules baked in:

1. **Illegal attempt** suppresses everything else (it's a feedback
   sound for a user action that produced no state change).
2. **Dance** suppresses the dice-roll on the same transition — the
   sad sound is the headline; hearing the dice clatter before it
   feels noisy.
3. **Cube drop** suppresses `win`/`loss` — the drop is the
   distinctive event.
4. **Match-won** supersedes `win`/`gammon`/`backgammon` when both
   apply (target reached + game-ending move).
5. Movement sounds (`checker-move` + optional `hit` / `bear-off`)
   come before game-end sounds — the move that ends the game still
   gets its click before the fanfare.

### 3. Web Audio API, not `<audio>` elements

`src/audio/AudioEngine.ts` uses `AudioContext` + cached
`AudioBuffer`s. Reasons:

- **Overlap.** Multiple sounds can play at once (a hit on a move
  that ends the game plays click + hit + win). `<audio>` elements
  cannot play overlapping instances of the same clip without
  cloning, which adds DOM churn and latency.
- **Latency.** `AudioBufferSourceNode.start()` is sub-millisecond
  once the buffer is decoded. `<audio>` elements have variable
  latency on first play.
- **Volume control.** Per-clip gain via `GainNode` is uniform; the
  catalogue's `volume` field is just a multiplier.
- **Preload semantics.** `decodeAudioData` lets us load + decode in
  parallel before any user gesture. The clips are warm by the time
  the first sound fires.

Browser autoplay policy: `AudioContext` starts in `suspended` state
until a user gesture. The engine resumes on every `play()` call
(idempotent if already running). Since every sound the game plays is
either a direct user action (click, roll) or a follow-up of one
(animation, AI move after human input), the context is unlocked
before any sound is needed.

### 4. Mocking for tests

`AudioEngine` is an interface with two implementations:
`WebAudioEngine` (production) and `NoopAudioEngine` (silently does
nothing). Tests pass a third — `RecordingEngine` in the test file —
that records the sequence of `play(id)` calls. This lets us assert
on the integration (which clips fired in what order) without
touching jsdom's incomplete audio APIs.

### 5. Settings toggle drives mute, not unload

`state.settings.soundEnabled` flips `engine.setMuted(...)`. Buffers
stay loaded either way; muting is a per-play short-circuit. Cost:
~443 KB held in browser memory. Benefit: re-enabling sound mid-game
plays the next clip immediately, with no preload delay.

The setting still defaults to **off** — same as before. Players
who want sound opt in via the settings panel.

### 6. Illegal-move signal uses a counter, not state

The reducer returns the same state reference when a `MoveChecker`
action is rejected. The hook can't infer an illegal attempt from
state alone (and re-firing on every render where `prev === next`
would either spam or never fire). We pass a monotonic
`illegalAttemptTick` counter that App.tsx increments inside the
existing illegal-detection branch; the hook fires when the counter
changes.

### 7. Variant selection isolated from game RNG

Dice-roll variants are picked via `Math.random()` (default
`VariantPicker` in `triggers.ts`). The pick is **not** tied to the
game's seedable RNG — variant selection is presentational, not
load-bearing, and binding it to the game RNG would mean two seeded
runs of the same game played slightly different sounds based on
the dice RNG path. Tests inject a deterministic picker to assert
the chosen variant.

## Consequences

- Eighteen WAV files in `public/sounds/` (~443 KB precache cost).
- New module `src/audio/` (engine + sounds catalogue + triggers).
- `useSoundEffects` hook in `src/ui/` is the only React-side wiring.
- 22 unit tests for triggers; 6 integration tests for the hook.
- Sound is opt-in (settings default unchanged) so silent-by-default
  behaviour is preserved for users who don't want it.
- Files are easy to swap for hand-curated recordings — the README
  in `public/sounds/` documents the workflow.

## Alternatives considered (further)

- **A library like Howler.js / Tone.js.** Rejected. Both are
  excellent but ~30-100 KB gzipped each — significant for an offline
  PWA. Our needs are tiny enough that ~80 lines of Web Audio code
  beat the dependency cost.
- **Single combined sound sprite + offsets.** Rejected. Eighteen
  separate files are simpler to swap individually and the size
  savings of a sprite are negligible at this scale.
- **Sound effects in the reducer.** Considered (would make the
  effect list a derived property of `GameState`). Rejected because
  it pulls a side-effect concept into a pure module; cleaner to
  keep `state.ts` pure and react to transitions in the UI layer.
- **Variations for hit / bear-off / etc., not just dice.** Deferred.
  The dice are by far the most-played sound (every turn), so the
  variant pool earns its complexity there. Other sounds fire
  infrequently enough that single samples are fine.
