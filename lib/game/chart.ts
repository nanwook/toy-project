export type InstrumentId = "cello" | "drums" | "violin";
export type NoteKind = "tap" | "hold";

export interface Note {
  id: number;
  /** Seconds from song start when the note reaches the judgment ring. */
  time: number;
  kind: NoteKind;
  /** Hold length in seconds; 0 for taps. */
  duration: number;
  section: number;
  /** Chord index (0–7) of the ground bass the note sits on, used to pick the pitch. */
  step: number;
  /**
   * Where the note sits inside its beat: 0 on the beat, 1 on the eighth,
   * 2 on the first sixteenth, 3 on the last sixteenth.
   */
  degree?: number;
}

export interface Section {
  instrument: InstrumentId;
  /** The song's single tempo; it never changes during a play. */
  bpm: number;
  /** The input this section leans on; the other kind still turns up throughout. */
  kind: NoteKind;
  start: number;
  end: number;
}

export interface Beat {
  time: number;
  length: number;
  /** Chord index (0–7) of the ground bass. */
  chord: number;
  section: number;
  /** Stage the notes were written for when this beat was written. */
  stage: number;
  /** Steps climbed inside the stage: 0–3 while instruments are still joining, 0–6 at the full band. */
  level: number;
  /** How busy the excerpt's music is here, 0 (breathing) to 3 (climax). Fixed by the song, not the player. */
  energy: number;
  /** The difficulty the notes of this beat were written at; from difficulty 10 up it varies with the music. */
  local: number;
}

export interface Chart {
  sections: Section[];
  notes: Note[];
  /** The backing track's beat grid. Absent for hand-made charts. */
  beats?: Beat[];
  /** Seconds from song start when the last section has finished; Infinity until it is all written. */
  end: number;
}

const CELL_BEATS = 2;
const LEAD_IN = 2;
const OUTRO = 1;
/** The song plays for 90 seconds after the lead-in, 30 seconds per section. */
export const SONG_SECONDS = 90;
const SECTION_SECONDS = SONG_SECONDS / 3;
/** 160 beats of Pachelbel's ground bass, twenty passes of eight, fill the 90 seconds exactly. */
const BEAT_SECONDS = 0.5625;
export const SONG_BPM = 60 / BEAT_SECONDS;
const CYCLE_BEATS = 8;

/**
 * The excerpt is the most exciting stretch of the variations: it opens in flowing eighths,
 * builds into the sixteenth-note runs, takes one breath before the final push, and stays at
 * the climax to the end. One entry per pass of the ground bass.
 */
const ENERGY_PLAN = [1, 1, 2, 2, 2, 3, 3, 3, 0, 1, 2, 3, 3, 3, 2, 3, 3, 3, 3, 3];

/** Difficulty steps between one instrument joining and the next. */
export const STEPS_PER_STAGE = 4;
/** Highest level inside each stage: stages 1 and 2 fill their four steps, the full band keeps climbing. */
export const MAX_LEVEL_BY_STAGE = [STEPS_PER_STAGE - 1, STEPS_PER_STAGE - 1, 6];
/** Highest difficulty step: 1 + 4 + 4 + 6 = 15. */
export const MAX_DIFFICULTY = 1 + 2 * STEPS_PER_STAGE + MAX_LEVEL_BY_STAGE[2];
/** From this difficulty up, each pass of the ground bass is written at its own difficulty. */
export const SPREAD_FROM = 10;

/** The difficulty step shown to the player, 1–15. */
export function difficultyOf(stage: number, level: number) {
  return 1 + (stage - 1) * STEPS_PER_STAGE + level;
}

/** How far ahead of the song clock notes are written. Must exceed the lane's fall time. */
export const WRITE_AHEAD = 2;
/**
 * When the difficulty changes, everything that has not yet appeared at the top of the
 * lane is rewritten. Must be at least the lane's fall time so no visible note changes.
 */
export const REWRITE_AHEAD = 1.7;

/** Difficulty ranges of the four rhythm tiers: quarters and syncopation, eighths, sixteenths, flurries. */
const TIER_RANGES = [
  [1, 4],
  [5, 8],
  [9, 12],
  [13, 15],
];

function tierOf(difficulty: number) {
  const tier = TIER_RANGES.findIndex(([, high]) => difficulty <= high);
  return tier === -1 ? TIER_RANGES.length - 1 : tier;
}

/** Where a difficulty sits inside its tier, 0 at the tier's first step and 1 at its last. */
function fillOf(difficulty: number, tier: number) {
  const [low, high] = TIER_RANGES[tier];
  return Math.min(Math.max((difficulty - low) / (high - low), 0), 1);
}

/** Beats of quiet after a hold is released before the next note, so letting go is never mistaken for the next press. */
export const HOLD_GAP_BEATS = 1;

/** Share of rhythm cells that are holds in each section, so press-and-release never goes away. */
const HOLD_SHARE = [0.4, 0.4, 0.7];

function mix(a: number, b: number) {
  return Math.imul(Math.imul(a ^ 0x9e3779b9, 2654435761) + b, 2246822519) >>> 0;
}

const SECTION_PLAN: Array<Pick<Section, "instrument" | "bpm" | "kind">> = [
  { instrument: "cello", bpm: SONG_BPM, kind: "tap" },
  { instrument: "drums", bpm: SONG_BPM, kind: "tap" },
  { instrument: "violin", bpm: SONG_BPM, kind: "hold" },
];

/** A hit is a tap offset in beats within a two-beat cell, or [offset, holdBeats]. */
type Hit = number | [number, number];
type Pool = Hit[][];

/**
 * Rhythm cells per stage (index 0 = cello only, 1 = +drums, 2 = all three).
 * Holds always end by 1.75 so the next cell's downbeat has room to be pressed.
 */
const TAP_POOLS: Pool[] = [
  [[0, 1], [0, 1, 1.5], [0, 0.5, 1], [0, 0.5, 1.5], [0, 1, 1.75]],
  [
    [0, 0.5, 1, 1.5],
    [0, 0.75, 1, 1.5],
    [0, 0.5, 1, 1.25, 1.5],
    [0, 0.5, 1.5, 1.75],
    [0, 0.25, 0.5, 1.5],
  ],
  [
    [0, 0.25, 0.5, 1, 1.5, 1.75],
    [0, 0.5, 0.75, 1, 1.25, 1.5, 1.75],
    [0, 0.25, 0.5, 0.75, 1, 1.5],
    [0, 0.5, 1, 1.25, 1.5, 1.75],
    [0, 0.25, 0.5, 1, 1.25, 1.5, 1.75],
  ],
  [
    [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75],
    [0, 0.25, 0.5, 0.75, 1.25, 1.5, 1.75],
    [0, 0.25, 0.5, 0.75, 1, 1.5, 1.75],
    [0, 0.5, 0.75, 1, 1.25, 1.5, 1.75],
  ],
];

/** Drums start a notch busier than the cello so the second section never feels like a rerun. */
const DRUM_EXTRA: Pool[] = [
  [[0, 0.5, 1, 1.75], [0, 0.75, 1.5]],
  [[0, 0.25, 0.5, 1, 1.5, 1.75]],
  [[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75]],
  [[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75]],
];

const HOLD_POOLS: Pool[] = [
  [[[0, 1.5]], [[0, 0.75], [1, 0.75]], [[0, 1.25], 1.5], [0, [0.5, 1.25]]],
  [
    [0, 0.5, [1, 0.75]],
    [[0, 0.5], 1, [1.25, 0.5]],
    [0, 0.5, 1, 1.5],
    [[0, 0.75], 1, 1.5, 1.75],
  ],
  [
    [0, 0.25, 0.5, [1, 0.75]],
    [0, 0.5, 0.75, 1, [1.25, 0.5]],
    [[0, 0.5], 0.75, 1, 1.25, 1.5, 1.75],
    [0, 0.25, 0.5, 0.75, [1, 0.5], 1.75],
  ],
  [
    [0, 0.25, 0.5, 0.75, 1, 1.25, [1.5, 0.25]],
    [0, 0.25, [0.5, 0.25], 1, 1.25, 1.5, 1.75],
    [[0, 0.25], 0.5, 0.75, 1, 1.25, 1.5, 1.75],
  ],
];

interface Cell {
  start: number;
  /** Where the cell's first beat and first note sit in the chart arrays. */
  beatIndex: number;
  noteIndex: number;
  /** Global beat number of the cell's first beat. */
  beat: number;
}

/**
 * Writes the chart as the song plays. The music is one fixed excerpt at one tempo; what the
 * player's difficulty changes is the notes laid over it. From difficulty 10 up, every pass of
 * the ground bass gets its own difficulty between 10 and 15, following how busy the music is.
 */
export class ChartDirector {
  readonly chart: Chart;
  private cells: Cell[] = [];
  private cursorBeat = 0;
  private cursorTime = LEAD_IN;
  private lastCell: Hit[] | null = null;

  /** `seed` fixes the random difficulties so a rewritten pass comes out the same. */
  constructor(private readonly seed = Math.floor(Math.random() * 2 ** 32)) {
    this.chart = {
      sections: SECTION_PLAN.map((plan) => ({ ...plan, start: Infinity, end: Infinity })),
      notes: [],
      beats: [],
      end: Infinity,
    };
  }

  /** Writes whole cells until the chart reaches `until` seconds, for the player's `stage` and `level`. */
  extend(until: number, stage: number, level = 0) {
    while (this.cursorTime <= until && this.cursorTime < LEAD_IN + SONG_SECONDS) this.writeCell(stage, level);
    if (this.cursorTime >= LEAD_IN + SONG_SECONDS) this.chart.end = this.cursorTime + OUTRO;
  }

  /**
   * Throws away every cell that starts at or after `from` so the next `extend` can rewrite
   * it at a new difficulty. `touchedUntil` protects notes the player has already judged.
   * Returns true when something was removed.
   */
  rewind(from: number, touchedUntil = -Infinity) {
    const cut = this.cells.findIndex((cell) => cell.start >= Math.max(from, touchedUntil + 1e-6));
    if (cut === -1) return false;
    const cell = this.cells[cut];
    this.chart.beats!.length = cell.beatIndex;
    this.chart.notes.length = cell.noteIndex;
    this.cells.length = cut;
    this.cursorBeat = cell.beat;
    this.cursorTime = cell.start;
    this.chart.end = Infinity;
    this.lastCell = null;
    this.refreshSections();
    return true;
  }

  private writeCell(stage: number, level: number) {
    const { chart } = this;
    const beats = chart.beats!;
    const start = this.cursorTime;
    const elapsed = start - LEAD_IN;
    const section = Math.min(Math.floor(elapsed / SECTION_SECONDS), SECTION_PLAN.length - 1);
    const cycle = Math.floor(this.cursorBeat / CYCLE_BEATS);
    const energy = ENERGY_PLAN[Math.min(cycle, ENERGY_PLAN.length - 1)];
    const player = difficultyOf(stage, level);
    // Past the spread line the player's own step no longer sets the pass; the music does.
    const local = player >= SPREAD_FROM ? SPREAD_FROM + energy + (mix(this.seed, cycle) % 3) : player;

    this.cells.push({ start, beatIndex: beats.length, noteIndex: chart.notes.length, beat: this.cursorBeat });

    for (let i = 0; i < CELL_BEATS; i++) {
      beats.push({
        time: start + i * BEAT_SECONDS,
        length: BEAT_SECONDS,
        chord: (this.cursorBeat + i) % 8,
        section,
        stage,
        level,
        energy,
        local,
      });
    }

    // Whatever is released last (even in the previous cell) keeps the next notes at a distance.
    const lastHold = chart.notes.findLast((n) => n.kind === "hold");
    let clearAt = lastHold ? lastHold.time + lastHold.duration + HOLD_GAP_BEATS * BEAT_SECONDS : -Infinity;
    for (const hit of this.pick(section, local)) {
      const [offset, hold] = typeof hit === "number" ? [hit, 0] : hit;
      const time = start + offset * BEAT_SECONDS;
      if (time < clearAt - 1e-9) continue;
      if (hold > 0) clearAt = time + (hold + HOLD_GAP_BEATS) * BEAT_SECONDS;
      const beatInCell = Math.floor(offset);
      const frac = offset - beatInCell;
      chart.notes.push({
        id: chart.notes.length,
        time,
        kind: hold > 0 ? "hold" : "tap",
        duration: hold * BEAT_SECONDS,
        section,
        step: (this.cursorBeat + beatInCell) % 8,
        degree: frac === 0 ? 0 : frac === 0.5 ? 1 : frac === 0.25 ? 2 : 3,
      });
    }

    this.cursorBeat += CELL_BEATS;
    this.cursorTime = start + CELL_BEATS * BEAT_SECONDS;
    this.refreshSections();
  }

  /**
   * Picks the cell for a difficulty in a fixed scramble so every play sounds the same but never
   * repeats back to back. Holds come up in every section; a higher step in a tier opens the
   * busier cells of that tier.
   */
  private pick(section: number, difficulty: number): Hit[] {
    const tier = tierOf(difficulty);
    const scramble = Math.imul(this.cursorBeat + 1, 2654435761) >>> 0;
    const isHold = ((scramble >>> 12) % 100) / 100 < HOLD_SHARE[section];
    const pool: Pool = isHold
      ? HOLD_POOLS[tier]
      : section === 1
        ? [...TAP_POOLS[tier], ...DRUM_EXTRA[tier]]
        : TAP_POOLS[tier];
    const byBusyness = [...pool].sort((x, y) => x.length - y.length);
    const open = Math.max(1, Math.ceil(byBusyness.length * (0.6 + 0.4 * fillOf(difficulty, tier))));
    let index = scramble % open;
    if (byBusyness[index] === this.lastCell) index = (index + 1) % open;
    this.lastCell = byBusyness[index];
    return this.lastCell;
  }

  private refreshSections() {
    const beats = this.chart.beats!;
    this.chart.sections.forEach((s, i) => {
      const own = beats.filter((b) => b.section === i);
      s.start = own.length ? own[0].time : Infinity;
      const last = own.at(-1);
      s.end = last ? last.time + last.length : Infinity;
    });
  }
}

/** The beat playing at `time`; clamps to the first or last written beat outside the song. */
export function beatAt(chart: Chart, time: number): Beat | undefined {
  const beats = chart.beats ?? [];
  if (beats.length === 0) return undefined;
  const found = beats.findLast((b) => b.time <= time);
  return found ?? beats[0];
}
