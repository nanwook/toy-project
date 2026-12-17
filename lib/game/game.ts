import {
  ChartDirector,
  JUMP_AHEAD,
  MAX_LEVEL_BY_STAGE,
  WRITE_AHEAD,
  difficultyOf,
  type Chart,
  type Note,
} from "./chart";

export type Judgment = "perfect" | "good" | "miss";
export type GameStatus = "playing" | "gameOver" | "clear";
export type Rank = "S" | "A" | "B" | "C";
type NoteStatus = "pending" | "holding" | "hit" | "missed";

export type GameEvent =
  | { type: "judgment"; judgment: Judgment; noteId: number }
  | { type: "holdStart"; noteId: number }
  | { type: "stage"; from: number; to: number }
  | { type: "level"; from: number; to: number }
  | { type: "gameOver" }
  | { type: "clear" };

export interface GameResult {
  status: Exclude<GameStatus, "playing">;
  score: number;
  maxCombo: number;
  perfect: number;
  good: number;
  miss: number;
  /** Share of all judgments that were Perfect, 0–1. */
  perfectRate: number;
  maxStage: number;
  /** Highest difficulty step reached, 1–24. */
  maxDifficulty: number;
  sectionsReached: number;
  rank: Rank;
}

/** Seconds either side of the note time. */
export const PERFECT_WINDOW = 0.06;
export const GOOD_WINDOW = 0.12;
/** Eight combos used to be one stage; a stage is now four steps, so each step takes two. */
export const COMBO_PER_STEP = 2;
export const MAX_STAGE = 3;
export const CHANCES = 3;

const POINTS = { perfect: 300, good: 100 } as const;

/**
 * Rules of one play-through. Times are seconds from song start; the caller
 * feeds input and the clock, and reacts to the returned events.
 */
export class Game {
  readonly chart: Chart;
  status: GameStatus = "playing";
  score = 0;
  combo = 0;
  maxCombo = 0;
  stage = 1;
  maxStage = 1;
  /** Steps climbed inside the stage; a stage up starts at 0, a stage down lands on the top step below. */
  level = 0;
  maxDifficulty = 1;
  chances = CHANCES;
  /** Combo built since the stage last changed. */
  stageCombo = 0;
  counts = { perfect: 0, good: 0, miss: 0 };

  private noteStatus: NoteStatus[];
  private holding: { note: Note; head: Judgment } | null = null;
  private endTime = 0;
  private director: ChartDirector | null = null;
  /** Set when the stage changed; the unseen part of the chart is rewritten once the input is settled. */
  private rewritePending = false;

  /**
   * A hand-made chart plays as written. A director writes the chart as the song goes on,
   * rearranging the part that has not appeared yet whenever the stage changes.
   */
  constructor(source: Chart | ChartDirector = new ChartDirector()) {
    if (source instanceof ChartDirector) {
      this.director = source;
      this.chart = source.chart;
      source.extend(WRITE_AHEAD, this.stage, this.level);
    } else {
      this.chart = source;
    }
    this.noteStatus = this.chart.notes.map(() => "pending");
  }

  /** The difficulty step shown to the player, 1–24: four per stage, then one more per level at the full band. */
  get difficulty() {
    return difficultyOf(this.stage, this.level);
  }

  /** Highest level the current stage can climb to before the next instrument joins. */
  get maxLevel() {
    return MAX_LEVEL_BY_STAGE[this.stage - 1];
  }

  statusOf(noteId: number): NoteStatus {
    return this.noteStatus[noteId];
  }

  get holdingNoteId(): number | null {
    return this.holding?.note.id ?? null;
  }

  /** Index of the section the song is in at `time`. */
  sectionAt(time: number): number {
    const index = this.chart.sections.findIndex((s) => time < s.end);
    return index === -1 ? this.chart.sections.length - 1 : index;
  }

  press(time: number): GameEvent[] {
    if (this.status !== "playing" || this.holding) return [];
    // Busy passages put notes closer together than the window, so take the nearest one.
    let note: Note | undefined;
    for (const n of this.chart.notes) {
      if (this.noteStatus[n.id] !== "pending") continue;
      const offset = Math.abs(n.time - time);
      if (offset <= GOOD_WINDOW && (!note || offset < Math.abs(note.time - time))) note = n;
    }
    if (!note) return [];
    const judgment = gradeOffset(time - note.time);
    if (note.kind === "hold") {
      this.noteStatus[note.id] = "holding";
      this.holding = { note, head: judgment };
      return [{ type: "holdStart", noteId: note.id }];
    }
    return this.settle(this.judge(note, judgment, time), time);
  }

  release(time: number): GameEvent[] {
    if (this.status !== "playing" || !this.holding) return [];
    const { note, head } = this.holding;
    this.holding = null;
    const offset = time - (note.time + note.duration);
    if (Math.abs(offset) > GOOD_WINDOW) return this.settle(this.judge(note, "miss", time), time);
    const tail = gradeOffset(offset);
    const judgment = head === "perfect" && tail === "perfect" ? "perfect" : "good";
    return this.settle(this.judge(note, judgment, time), time);
  }

  advance(time: number): GameEvent[] {
    if (this.status !== "playing") return [];
    const events: GameEvent[] = [];
    if (this.director) {
      this.director.extend(time + WRITE_AHEAD, this.stage, this.level);
      this.syncStatus();
    }
    for (const note of [...this.chart.notes]) {
      const status = this.noteStatus[note.id];
      const overdue =
        (status === "pending" && time - note.time > GOOD_WINDOW) ||
        (status === "holding" && time - (note.time + note.duration) > GOOD_WINDOW);
      if (!overdue) continue;
      if (status === "holding") this.holding = null;
      events.push(...this.judge(note, "miss", time));
      if (this.status !== "playing") return events;
    }
    this.settle(events, time);
    const unresolved = this.noteStatus.some((s) => s === "pending" || s === "holding");
    if (!unresolved && time >= this.chart.end) {
      this.status = "clear";
      this.endTime = time;
      events.push({ type: "clear" });
    }
    return events;
  }

  result(): GameResult {
    const { perfect, good, miss } = this.counts;
    const total = perfect + good + miss;
    const status = this.status === "gameOver" ? "gameOver" : "clear";
    return {
      status,
      score: this.score,
      maxCombo: this.maxCombo,
      perfect,
      good,
      miss,
      perfectRate: total === 0 ? 0 : perfect / total,
      maxStage: this.maxStage,
      maxDifficulty: this.maxDifficulty,
      sectionsReached:
        status === "clear" ? this.chart.sections.length : this.sectionAt(this.endTime) + 1,
      rank: status === "gameOver" ? "C" : rankFor(perfect, good, total),
    };
  }

  /** Rewrites the unseen part of the chart if the stage changed while judging. */
  private settle(events: GameEvent[], time: number): GameEvent[] {
    if (!this.rewritePending || !this.director) return events;
    this.rewritePending = false;
    const touched = this.chart.notes
      .filter((n) => this.noteStatus[n.id] !== "pending")
      .reduce((latest, n) => Math.max(latest, n.time + n.duration), -Infinity);
    this.director.rewind(time + JUMP_AHEAD, touched);
    this.syncStatus();
    this.director.extend(time + WRITE_AHEAD, this.stage, this.level);
    this.syncStatus();
    return events;
  }

  private syncStatus() {
    const { length } = this.chart.notes;
    this.noteStatus.length = Math.min(this.noteStatus.length, length);
    while (this.noteStatus.length < length) this.noteStatus.push("pending");
  }

  private judge(note: Note, judgment: Judgment, time: number): GameEvent[] {
    const events: GameEvent[] = [{ type: "judgment", judgment, noteId: note.id }];
    this.counts[judgment]++;

    if (judgment === "miss") {
      this.noteStatus[note.id] = "missed";
      this.combo = 0;
      this.stageCombo = 0;
      if (this.level > 0) {
        // A miss costs one difficulty step; the instruments stay unless the step was the stage's first.
        const from = this.difficulty;
        this.level--;
        this.rewritePending = true;
        events.push({ type: "level", from, to: this.difficulty });
      } else if (this.stage > 1) {
        events.push(this.setStage(this.stage - 1, MAX_LEVEL_BY_STAGE[this.stage - 2]));
      } else if (--this.chances === 0) {
        this.status = "gameOver";
        this.endTime = time;
        this.holding = null;
        events.push({ type: "gameOver" });
      }
      return events;
    }

    this.noteStatus[note.id] = "hit";
    this.combo++;
    this.stageCombo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const comboBonus = 1 + Math.floor(this.combo / 10) * 0.1;
    this.score += Math.round(POINTS[judgment] * this.stage * comboBonus);
    if (this.stageCombo >= COMBO_PER_STEP) {
      if (this.level < this.maxLevel) {
        // Every further two-combo makes the part a little harder.
        const from = this.difficulty;
        this.level++;
        this.stageCombo = 0;
        this.rewritePending = true;
        this.maxDifficulty = Math.max(this.maxDifficulty, this.difficulty);
        events.push({ type: "level", from, to: this.difficulty });
      } else if (this.stage < MAX_STAGE) {
        events.push(this.setStage(this.stage + 1, 0));
      }
    }
    return events;
  }

  private setStage(to: number, level: number): GameEvent {
    const from = this.stage;
    this.stage = to;
    this.level = level;
    this.stageCombo = 0;
    this.rewritePending = true;
    this.maxStage = Math.max(this.maxStage, to);
    this.maxDifficulty = Math.max(this.maxDifficulty, this.difficulty);
    // Every arrival at a new stage, up or down, refills the chances used only at stage 1.
    this.chances = CHANCES;
    return { type: "stage", from, to };
  }
}

function gradeOffset(offset: number): Exclude<Judgment, "miss"> {
  return Math.abs(offset) <= PERFECT_WINDOW ? "perfect" : "good";
}

function rankFor(perfect: number, good: number, total: number): Rank {
  if (total === 0) return "C";
  const accuracy = (perfect + good * 0.5) / total;
  if (accuracy > 0.9) return "S";
  if (accuracy > 0.75) return "A";
  if (accuracy > 0.55) return "B";
  return "C";
}
