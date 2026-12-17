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
  /** Tempo before any stage speed-up. */
  bpm: number;
  /** The input this section leans on; other kinds may still appear in busy passages. */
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
  /** Stage the music was arranged for when this beat was written. */
  stage: number;
  /** Steps climbed inside the stage: 0–3 while instruments are still joining, 0–15 at the full band. */
  level: number;
  /** Set on the first beat after the arrangement jumped to a faster or slower part. */
  jump?: "up" | "down";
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
/** Difficulty steps between one instrument joining and the next. */
export const STEPS_PER_STAGE = 4;
/** Highest level inside each stage: stages 1 and 2 fill their four steps, the full band keeps climbing. */
export const MAX_LEVEL_BY_STAGE = [STEPS_PER_STAGE - 1, STEPS_PER_STAGE - 1, 11];
/** Highest difficulty step: 1 + 4 + 4 + 11 = 20. */
export const MAX_DIFFICULTY = 1 + 2 * STEPS_PER_STAGE + MAX_LEVEL_BY_STAGE[2];
/** Extra tempo per level at the full band. */
const LEVEL_TEMPO = 0.01;

/** The difficulty step shown to the player, 1–20. */
export function difficultyOf(stage: number, level: number) {
  return 1 + (stage - 1) * STEPS_PER_STAGE + level;
}

/** How far ahead of the song clock notes are written. Must exceed the lane's fall time. */
export const WRITE_AHEAD = 2;
/**
 * When the arrangement jumps, everything that has not yet appeared at the top of the
 * lane is rewritten. Must be at least the lane's fall time so no visible note changes.
 */
export const JUMP_AHEAD = 1.7;

/** Tempo multiplier per stage: the more instruments join, the faster the part the song jumps to. */
const STAGE_TEMPO = [1, 1.15, 1.3];
const MAX_TIER = 3;

/** Tempo multiplier for a stage and level: eases toward the next stage's tempo, then climbs at the full band. */
function tempoOf(stage: number, level: number) {
  const base = STAGE_TEMPO[stage - 1];
  const next = STAGE_TEMPO[stage];
  return next === undefined ? base * (1 + LEVEL_TEMPO * level) : base + ((next - base) * level) / STEPS_PER_STAGE;
}

/** Rhythm busyness follows the band, and every eight levels at the full band is worth one more tier. */
function tierOf(stage: number, level: number) {
  return Math.min(stage - 1 + (stage === 3 ? Math.floor(level / 8) : 0), MAX_TIER);
}

/** The part of the piece being played: changes only when the instruments or the rhythm cells change. */
function arrangementOf(stage: number, level: number) {
  return stage + tierOf(stage, level);
}

const SECTION_PLAN: Array<Pick<Section, "instrument" | "bpm" | "kind">> = [
  { instrument: "cello", bpm: 84, kind: "tap" },
  { instrument: "drums", bpm: 96, kind: "tap" },
  { instrument: "violin", bpm: 108, kind: "hold" },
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
 * Writes the chart as the song plays. The part the player hears and sees depends on
 * how many instruments are playing: each stage up jumps to a faster, busier part of
 * the same piece, and the full three-instrument band reaches the climax.
 */
export class ChartDirector {
  readonly chart: Chart;
  private cells: Cell[] = [];
  private cursorBeat = 0;
  private cursorTime = LEAD_IN;
  private lastArrangement = 1;
  private lastPick = -1;
  private jump: Beat["jump"];

  constructor() {
    this.chart = {
      sections: SECTION_PLAN.map((plan) => ({ ...plan, start: Infinity, end: Infinity })),
      notes: [],
      beats: [],
      end: Infinity,
    };
  }

  /** Writes whole cells until the chart reaches `until` seconds, arranged for `stage` and `level`. */
  extend(until: number, stage: number, level = 0) {
    while (this.cursorTime <= until && this.cursorTime < LEAD_IN + SONG_SECONDS) this.writeCell(stage, level);
    if (this.cursorTime >= LEAD_IN + SONG_SECONDS) this.chart.end = this.cursorTime + OUTRO;
  }

  /**
   * Throws away every cell that starts at or after `from` so the next `extend` can rewrite
   * it for a new stage. `touchedUntil` protects notes the player has already judged.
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
    const last = this.chart.beats!.at(-1);
    this.lastArrangement = last ? arrangementOf(last.stage, last.level) : 1;
    this.refreshSections();
    return true;
  }

  private writeCell(stage: number, level: number) {
    const { chart } = this;
    const beats = chart.beats!;
    const start = this.cursorTime;
    const elapsed = start - LEAD_IN;
    const section = Math.min(Math.floor(elapsed / SECTION_SECONDS), SECTION_PLAN.length - 1);
    const plan = SECTION_PLAN[section];
    const beatLength = 60 / (plan.bpm * tempoOf(stage, level));
    const tier = tierOf(stage, level);

    this.cells.push({ start, beatIndex: beats.length, noteIndex: chart.notes.length, beat: this.cursorBeat });
    const arrangement = arrangementOf(stage, level);
    if (arrangement !== this.lastArrangement) this.jump = arrangement > this.lastArrangement ? "up" : "down";
    this.lastArrangement = arrangement;

    for (let i = 0; i < CELL_BEATS; i++) {
      beats.push({
        time: start + i * beatLength,
        length: beatLength,
        chord: (this.cursorBeat + i) % 8,
        section,
        stage,
        level,
        jump: i === 0 ? this.jump : undefined,
      });
    }
    this.jump = undefined;

    for (const hit of this.pick(section, tier)) {
      const [offset, hold] = typeof hit === "number" ? [hit, 0] : hit;
      const beatInCell = Math.floor(offset);
      const frac = offset - beatInCell;
      chart.notes.push({
        id: chart.notes.length,
        time: start + offset * beatLength,
        kind: hold > 0 ? "hold" : "tap",
        duration: hold * beatLength,
        section,
        step: (this.cursorBeat + beatInCell) % 8,
        degree: frac === 0 ? 0 : frac === 0.5 ? 1 : frac === 0.25 ? 2 : 3,
      });
    }

    this.cursorBeat += CELL_BEATS;
    this.cursorTime = start + CELL_BEATS * beatLength;
    this.refreshSections();
  }

  /** Cycles through the stage's cells in a fixed scramble so every play sounds the same but never repeats back to back. */
  private pick(section: number, level: number): Hit[] {
    const pool: Pool =
      SECTION_PLAN[section].kind === "hold"
        ? HOLD_POOLS[level]
        : section === 1
          ? [...TAP_POOLS[level], ...DRUM_EXTRA[level]]
          : TAP_POOLS[level];
    const scramble = Math.imul(this.cursorBeat + 1, 2654435761) >>> 0;
    let index = scramble % pool.length;
    if (index === this.lastPick) index = (index + 1) % pool.length;
    this.lastPick = index;
    return pool[index];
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
