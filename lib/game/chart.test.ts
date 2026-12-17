import { describe, expect, it } from "vitest";

import { ChartDirector, HOLD_GAP_BEATS, MAX_DIFFICULTY, MAX_LEVEL_BY_STAGE, SPREAD_FROM, beatAt, difficultyOf, type Chart } from "@/lib/game/chart";

/** Writes the whole song as if the band stayed at one stage the entire time. */
function wholeSong(stage: number): Chart {
  const director = new ChartDirector();
  director.extend(Infinity, stage);
  return director.chart;
}

describe("곡 악보", () => {
  it("구간 1 첼로, 구간 2 드럼, 구간 3 바이올린 순서로 이어지고 곡 전체가 한 템포다", () => {
    const chart = wholeSong(1);
    expect(chart.sections.map(({ instrument, kind }) => ({ instrument, kind }))).toEqual([
      { instrument: "cello", kind: "tap" },
      { instrument: "drums", kind: "tap" },
      { instrument: "violin", kind: "hold" },
    ]);
    expect(new Set(chart.sections.map((s) => s.bpm)).size).toBe(1);
    expect(new Set(chart.beats!.map((b) => b.length)).size).toBe(1);
  });

  it("각 구간의 노트는 그 구간 시간 안에 놓이고, 홀드는 모든 구간에서 계속 나온다", () => {
    for (const stage of [1, 2, 3]) {
      const chart = wholeSong(stage);
      for (const note of chart.notes) {
        const section = chart.sections[note.section];
        expect(note.time).toBeGreaterThanOrEqual(section.start);
        expect(note.time + note.duration).toBeLessThanOrEqual(section.end);
      }
      expect(new Set(chart.notes.map((n) => n.section))).toEqual(new Set([0, 1, 2]));
      for (const section of [0, 1, 2]) {
        const holds = chart.notes.filter((n) => n.section === section && n.kind === "hold");
        const taps = chart.notes.filter((n) => n.section === section && n.kind === "tap");
        expect(holds.length).toBeGreaterThan(5);
        expect(taps.length).toBeGreaterThan(5);
      }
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

  it("시간이 지나도 난이도는 오르지 않고, 단계(level)를 올려야만 박자가 촘촘해진다", () => {
    const write = (level: number) => {
      const director = new ChartDirector(1);
      director.extend(Infinity, 3, level);
      return director.chart;
    };
    const [l0, l3, l6] = [0, 3, 6].map(write);
    expect(l0.beats!.every((b) => b.level === 0 && b.local === 9)).toBe(true);
    // The tempo is the song's, not the player's.
    expect(l6.beats![0].length).toBe(l0.beats![0].length);
    expect(l6.notes.length).toBeGreaterThan(l0.notes.length);
    expect(l3.notes.length).toBeGreaterThan(l0.notes.length);
    // The same stage with no level never changes difficulty over the 90 seconds.
    const one = wholeSong(1);
    expect(new Set(one.beats!.map((x) => x.local))).toEqual(new Set([1]));
  });

  it("난이도 1–15가 계단처럼 오르면서 노트가 점점 촘촘해진다", () => {
    expect(MAX_DIFFICULTY).toBe(15);
    const counts: number[] = [];
    for (const [stage, max] of MAX_LEVEL_BY_STAGE.entries()) {
      for (let level = 0; level <= max; level++) {
        const director = new ChartDirector(1);
        director.extend(Infinity, stage + 1, level);
        // Compare below the spread line only; from 10 up the music sets the difficulty.
        if (difficultyOf(stage + 1, level) < SPREAD_FROM) counts.push(director.chart.notes.length);
      }
    }
    expect(counts).toHaveLength(9);
    expect(counts.at(-1)!).toBeGreaterThan(counts[0] * 1.5);
    expect(counts[4]).toBeGreaterThan(counts[0]);
    expect(counts[8]).toBeGreaterThan(counts[4]);
  });

  describe("난이도 10 이상", () => {
    const spread = (seed: number) => {
      const director = new ChartDirector(seed);
      director.extend(Infinity, 3, 1); // difficulty 10
      return director.chart;
    };

    it("합창 한 바퀴(8박)마다 10–15 사이의 난이도가 정해지고 곡의 세기를 따라간다", () => {
      const chart = spread(7);
      const beats = chart.beats!;
      expect(beats.every((b) => b.local >= 10 && b.local <= 15)).toBe(true);
      for (let i = 0; i < beats.length; i += 8) {
        const cycle = beats.slice(i, i + 8);
        expect(new Set(cycle.map((b) => b.local)).size).toBe(1);
        // Louder music never sits below its floor: 10 + 1 per energy step.
        expect(cycle[0].local).toBeGreaterThanOrEqual(10 + cycle[0].energy);
        expect(cycle[0].local).toBeLessThanOrEqual(12 + cycle[0].energy);
      }
      const levels = new Set(beats.map((b) => b.local));
      expect(levels.size).toBeGreaterThanOrEqual(4);
      expect(Math.min(...levels)).toBeLessThan(12);
      expect(Math.max(...levels)).toBeGreaterThan(13);
    });

    it("같은 시드는 같은 악보를 쓰고, 다시 쓴 부분도 처음과 같다", () => {
      const notes = (c: Chart) => c.notes.map((n) => [n.time, n.kind, n.duration]);
      expect(notes(spread(7))).toEqual(notes(spread(7)));
      expect(notes(spread(7))).not.toEqual(notes(spread(8)));
      const director = new ChartDirector(7);
      director.extend(30, 3, 1);
      const before = notes(director.chart);
      director.rewind(10);
      director.extend(30, 3, 1);
      expect(notes(director.chart)).toEqual(before);
    });

    it("플레이어의 난이도가 10 미만이면 곡의 세기와 관계없이 그 난이도로 쓴다", () => {
      const director = new ChartDirector(7);
      director.extend(Infinity, 3, 0); // difficulty 9
      expect(new Set(director.chart.beats!.map((b) => b.local))).toEqual(new Set([9]));
    });
  });

  it("홀드를 뗀 뒤에는 한 박 이상 비워 두고 다음 노트가 나온다", () => {
    for (const [stage, level] of [[1, 0], [2, 2], [3, 0], [3, 1], [3, 6]]) {
      for (const seed of [1, 2, 3]) {
        const director = new ChartDirector(seed);
        director.extend(Infinity, stage, level);
        const { notes, beats } = director.chart;
        const gap = HOLD_GAP_BEATS * beats![0].length;
        notes.forEach((note, i) => {
          if (note.kind !== "hold" || i === notes.length - 1) return;
          expect(notes[i + 1].time - (note.time + note.duration)).toBeGreaterThanOrEqual(gap - 1e-9);
        });
        expect(notes.some((n) => n.kind === "hold")).toBe(true);
      }
    }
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

  it("편성이 바뀌면 아직 보이지 않는 부분만 다시 쓰고, 템포와 베이스 진행은 그대로 이어진다", () => {
    const director = new ChartDirector(1);
    director.extend(10, 1);
    const before = director.chart.notes.filter((n) => n.time < 6).map((n) => n.id);
    const beat = director.chart.beats![0].length;
    const sparse = director.chart.notes.filter((n) => n.time >= 6 && n.time < 10).length;

    expect(director.rewind(6)).toBe(true);
    director.extend(12, 2);

    const { beats, notes } = director.chart;
    expect(notes.filter((n) => n.time < 6).map((n) => n.id)).toEqual(before);
    expect(beats!.every((b) => b.length === beat)).toBe(true);
    expect(beats!.find((b) => b.time >= 6)!.stage).toBe(2);
    expect(notes.filter((n) => n.time >= 6 && n.time < 10).length).toBeGreaterThan(sparse);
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
