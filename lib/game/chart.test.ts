import { describe, expect, it } from "vitest";

import { ChartDirector, MAX_DIFFICULTY, MAX_LEVEL_BY_STAGE, beatAt, type Chart } from "@/lib/game/chart";

/** Writes the whole song as if the band stayed at one stage the entire time. */
function wholeSong(stage: number): Chart {
  const director = new ChartDirector();
  director.extend(Infinity, stage);
  return director.chart;
}

describe("곡 악보", () => {
  it("구간 1 첼로, 구간 2 드럼, 구간 3 바이올린 순서로 이어지고 구간마다 템포가 오른다", () => {
    const chart = wholeSong(1);
    expect(chart.sections.map(({ instrument, kind }) => ({ instrument, kind }))).toEqual([
      { instrument: "cello", kind: "tap" },
      { instrument: "drums", kind: "tap" },
      { instrument: "violin", kind: "hold" },
    ]);
    const [a, b, c] = chart.sections.map((s) => s.bpm);
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
  });

  it("각 구간의 노트는 그 구간 시간 안에 놓이고, 구간 3에는 홀드가 나온다", () => {
    for (const stage of [1, 2, 3]) {
      const chart = wholeSong(stage);
      for (const note of chart.notes) {
        const section = chart.sections[note.section];
        expect(note.time).toBeGreaterThanOrEqual(section.start);
        expect(note.time + note.duration).toBeLessThanOrEqual(section.end);
      }
      expect(new Set(chart.notes.map((n) => n.section))).toEqual(new Set([0, 1, 2]));
      const holds = chart.notes.filter((n) => n.kind === "hold");
      expect(holds.length).toBeGreaterThan(0);
      expect(holds.every((n) => n.section === 2)).toBe(true);
    }
  });

  it("어느 편성으로 연주해도 한 판은 1분 30초이고 구간은 30초씩이다", () => {
    for (const stage of [1, 2, 3]) {
      const chart = wholeSong(stage);
      // 2s lead-in + 90s of music + 1s outro, give or take the last two-beat cell.
      expect(chart.end).toBeGreaterThanOrEqual(93);
      expect(chart.end).toBeLessThanOrEqual(95.5);
      // Sections change on the first two-beat cell at or after the 30-second mark.
      expect(chart.sections[1].start).toBeGreaterThanOrEqual(32);
      expect(chart.sections[1].start).toBeLessThan(34.5);
      expect(chart.sections[2].start).toBeGreaterThanOrEqual(62);
      expect(chart.sections[2].start).toBeLessThan(64.5);
    }
  });

  it("시간이 지나도 난이도는 오르지 않고, 단계(level)를 올려야만 템포와 박자가 어려워진다", () => {
    const write = (level: number) => {
      const director = new ChartDirector();
      director.extend(Infinity, 3, level);
      return director.chart;
    };
    const [l0, l2, l5] = [0, 2, 5].map(write);
    expect(l0.beats!.every((b) => b.level === 0)).toBe(true);
    expect(l5.beats!.every((b) => b.level === 5)).toBe(true);
    expect(l2.beats![0].length).toBeLessThan(l0.beats![0].length);
    expect(l5.beats![0].length).toBeLessThan(l2.beats![0].length);
    expect(l5.notes.length).toBeGreaterThan(l0.notes.length);
    // The same stage with no level never changes difficulty over the 90 seconds.
    const one = wholeSong(1);
    expect(new Set(one.beats!.filter((x) => x.section === 0).map((x) => x.length.toFixed(4))).size).toBe(1);
    expect(new Set(one.beats!.map((x) => x.level))).toEqual(new Set([0]));
  });

  it("난이도는 24단계이고, 한 단계 오를 때 템포는 4%를 넘게 빨라지지 않는다", () => {
    expect(MAX_DIFFICULTY).toBe(24);
    const tempos: number[] = [];
    for (const [stage, max] of MAX_LEVEL_BY_STAGE.entries()) {
      for (let level = 0; level <= max; level++) {
        const director = new ChartDirector();
        director.extend(3, stage + 1, level);
        tempos.push(60 / director.chart.beats![0].length);
      }
    }
    expect(tempos).toHaveLength(24);
    tempos.slice(1).forEach((tempo, i) => {
      expect(tempo).toBeGreaterThan(tempos[i]);
      expect(tempo / tempos[i] - 1).toBeLessThanOrEqual(0.04);
    });
  });

  it("악기가 늘어날수록 같은 곡이 더 빠르고 더 촘촘한 박자로 연주된다", () => {
    const [one, two, three] = [1, 2, 3].map(wholeSong);
    expect(one.notes.length).toBeLessThan(two.notes.length);
    expect(two.notes.length).toBeLessThan(three.notes.length);
    // Sixteenth-note flurries pile up toward the climax.
    const sixteenth = (c: Chart) => c.notes.filter((n) => n.degree === 2 || n.degree === 3).length;
    expect(sixteenth(one)).toBeLessThan(sixteenth(two));
    expect(sixteenth(two)).toBeLessThan(sixteenth(three));
  });

  it("같은 구간 안에서도 박자 패턴이 계속 바뀐다", () => {
    const { notes } = wholeSong(1);
    const cello = notes.filter((n) => n.section === 0);
    const gaps = new Set(cello.slice(1).map((n, i) => (n.time - cello[i].time).toFixed(3)));
    expect(gaps.size).toBeGreaterThan(2);
  });

  it("편성이 바뀌면 아직 보이지 않는 부분만 다시 쓰고, 합류한 박에서 더 빠른 부분으로 건너뛴다", () => {
    const director = new ChartDirector();
    director.extend(10, 1);
    const before = director.chart.notes.filter((n) => n.time < 6).map((n) => n.id);
    const slowBeat = director.chart.beats!.find((b) => b.time >= 6)!.length;

    expect(director.rewind(6)).toBe(true);
    director.extend(12, 2);

    const { beats, notes } = director.chart;
    expect(notes.filter((n) => n.time < 6).map((n) => n.id)).toEqual(before);
    const jump = beats!.filter((b) => b.jump);
    expect(jump).toHaveLength(1);
    expect(jump[0]).toMatchObject({ jump: "up", stage: 2 });
    expect(jump[0].time).toBeGreaterThanOrEqual(6);
    expect(jump[0].length).toBeLessThan(slowBeat);
    // The ground bass carries on from where it was instead of restarting.
    beats!.forEach((b, i) => expect(b.chord).toBe(i % 8));
    notes.forEach((n, i) => expect(n.id).toBe(i));
  });

  it("보호할 시각을 넘겨주면 이미 판정한 노트는 지우지 않는다", () => {
    const director = new ChartDirector();
    director.extend(10, 1);
    const kept = director.chart.notes.filter((n) => n.time < 8).length;
    director.rewind(5, 8);
    expect(director.chart.notes.length).toBeGreaterThanOrEqual(kept);
  });

  it("beatAt은 지금 흐르는 박을 돌려준다", () => {
    const chart = wholeSong(1);
    const beat = chart.beats![5];
    expect(beatAt(chart, beat.time + beat.length / 2)).toBe(beat);
    expect(beatAt(chart, 0)).toBe(chart.beats![0]);
  });
});
