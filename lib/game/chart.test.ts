import { describe, expect, it } from "vitest";

import { createChart } from "@/lib/game/chart";

describe("곡 악보", () => {
  const chart = createChart();

  it("구간 1 첼로 80BPM 탭, 구간 2 드럼 95BPM 탭, 구간 3 바이올린 110BPM 홀드로 구성된다", () => {
    expect(
      chart.sections.map(({ instrument, bpm, kind }) => ({ instrument, bpm, kind }))
    ).toEqual([
      { instrument: "cello", bpm: 80, kind: "tap" },
      { instrument: "drums", bpm: 95, kind: "tap" },
      { instrument: "violin", bpm: 110, kind: "hold" },
    ]);
  });

  it("각 구간의 노트는 그 구간의 입력 방식만 쓰고 구간 시간 안에 놓인다", () => {
    for (const note of chart.notes) {
      const section = chart.sections[note.section];
      expect(note.kind).toBe(section.kind);
      expect(note.time).toBeGreaterThanOrEqual(section.start);
      expect(note.time + note.duration).toBeLessThanOrEqual(section.end);
    }
    expect(new Set(chart.notes.map((n) => n.section))).toEqual(new Set([0, 1, 2]));
  });

  it("클리어까지 걸리는 시간은 1–2분이다", () => {
    expect(chart.end).toBeGreaterThanOrEqual(60);
    expect(chart.end).toBeLessThanOrEqual(120);
  });

  it("노트는 시간 순서로 겹치지 않고 이어진다", () => {
    for (let i = 1; i < chart.notes.length; i++) {
      const prev = chart.notes[i - 1];
      expect(chart.notes[i].time).toBeGreaterThan(prev.time + prev.duration);
    }
  });
});
