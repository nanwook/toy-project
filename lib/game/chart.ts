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
  /** Position within the section, used to pick the pitch. */
  step: number;
}

export interface Section {
  instrument: InstrumentId;
  bpm: number;
  kind: NoteKind;
  start: number;
  end: number;
}

export interface Chart {
  sections: Section[];
  notes: Note[];
  /** Seconds from song start when the last section has finished. */
  end: number;
}

/** Each section runs four passes of the eight-chord ground bass. */
const BEATS_PER_SECTION = 32;
const LEAD_IN = 2;
const OUTRO = 1;

const SECTION_PLAN: Array<Omit<Section, "start" | "end"> & { beatsPerNote: number; holdBeats: number }> = [
  { instrument: "cello", bpm: 80, kind: "tap", beatsPerNote: 1, holdBeats: 0 },
  { instrument: "drums", bpm: 95, kind: "tap", beatsPerNote: 1, holdBeats: 0 },
  { instrument: "violin", bpm: 110, kind: "hold", beatsPerNote: 2, holdBeats: 1.5 },
];

export function createChart(): Chart {
  const sections: Section[] = [];
  const notes: Note[] = [];
  let start = LEAD_IN;

  SECTION_PLAN.forEach(({ beatsPerNote, holdBeats, ...plan }, sectionIndex) => {
    const beat = 60 / plan.bpm;
    const end = start + BEATS_PER_SECTION * beat;
    sections.push({ ...plan, start, end });
    for (let step = 0; step * beatsPerNote < BEATS_PER_SECTION; step++) {
      notes.push({
        id: notes.length,
        time: start + step * beatsPerNote * beat,
        kind: plan.kind,
        duration: holdBeats * beat,
        section: sectionIndex,
        step,
      });
    }
    start = end;
  });

  return { sections, notes, end: start + OUTRO };
}
