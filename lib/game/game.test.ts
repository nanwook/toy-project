import { describe, expect, it } from "vitest";

import { ChartDirector, difficultyOf, type Chart, type Note } from "@/lib/game/chart";
import { COMBO_PER_STEP, Game } from "@/lib/game/game";

/** Combos from one instrument joining to the next: four difficulty steps. */
const STAGE_COMBO = COMBO_PER_STEP * 4;

/** A chart of taps one second apart, starting at t=1, in a single cello section. */
function tapChart(count: number): Chart {
  const notes: Note[] = Array.from({ length: count }, (_, i) => ({
    id: i,
    time: i + 1,
    kind: "tap",
    duration: 0,
    section: 0,
    step: i,
  }));
  return {
    sections: [{ instrument: "cello", bpm: 60, kind: "tap", start: 0, end: count + 1 }],
    notes,
    end: count + 1,
  };
}

function hitAll(game: Game, from: number, to: number) {
  for (let t = from; t <= to; t++) {
    game.advance(t);
    game.press(t);
    game.release(t + 0.05);
  }
}

function missUntil(game: Game, noteTime: number) {
  // Let the note slide past the judgment window without pressing.
  return game.advance(noteTime + 0.5);
}

describe("판정", () => {
  it("노트 시점에 정확히 누르면 Perfect다", () => {
    const game = new Game(tapChart(1));
    expect(game.press(1)).toContainEqual({ type: "judgment", judgment: "perfect", noteId: 0 });
  });

  it("노트 시점에서 0.1초 어긋나게 누르면 Good이다", () => {
    const game = new Game(tapChart(1));
    expect(game.press(1.1)).toContainEqual({ type: "judgment", judgment: "good", noteId: 0 });
  });

  it("판정 폭 밖에서 누르면 아무 판정도 나지 않는다", () => {
    const game = new Game(tapChart(1));
    expect(game.press(0.7)).toEqual([]);
  });

  it("누르지 않고 지나간 노트는 Miss다", () => {
    const game = new Game(tapChart(2));
    expect(missUntil(game, 1)).toContainEqual({ type: "judgment", judgment: "miss", noteId: 0 });
  });

  it("이미 판정한 노트는 다시 누를 수 없다", () => {
    const game = new Game(tapChart(1));
    game.press(1);
    game.release(1.05);
    expect(game.press(1.08)).toEqual([]);
  });
});

describe("편성 단계", () => {
  it("1단계에서 시작하고 Miss 없이 콤보 ${STAGE_COMBO}를 쌓으면 2단계로 오른다", () => {
    const game = new Game(tapChart(STAGE_COMBO + 2));
    expect(game.stage).toBe(1);
    hitAll(game, 1, STAGE_COMBO - 1);
    expect(game.stage).toBe(1);
    expect(game.press(STAGE_COMBO)).toContainEqual({ type: "stage", from: 1, to: 2 });
    expect(game.stage).toBe(2);
  });

  it("다시 같은 콤보를 쌓으면 3단계가 되고, 편성은 그 이상 오르지 않는다", () => {
    const game = new Game(tapChart(STAGE_COMBO * 2 + 14));
    hitAll(game, 1, STAGE_COMBO * 2);
    expect(game.stage).toBe(3);
    hitAll(game, STAGE_COMBO * 2 + 1, STAGE_COMBO * 2 + 14);
    expect(game.stage).toBe(3);
  });

  it("2단계 이상의 첫 난이도에서 Miss가 나면 편성이 한 단계 내려간다", () => {
    const game = new Game(tapChart(STAGE_COMBO * 2 + 4));
    hitAll(game, 1, STAGE_COMBO * 2);
    expect(missUntil(game, STAGE_COMBO * 2 + 1)).toContainEqual({ type: "stage", from: 3, to: 2 });
    expect(game.stage).toBe(2);
  });

  it("단계가 내려간 뒤에는 콤보를 처음부터 다시 쌓아야 하고, 내려간 자리는 아래 단계의 마지막 난이도다", () => {
    const game = new Game(tapChart(STAGE_COMBO * 2 + 4));
    hitAll(game, 1, STAGE_COMBO); // stage 2
    missUntil(game, STAGE_COMBO + 1); // back to stage 1, on its top step
    expect(game.difficulty).toBe(4);
    hitAll(game, STAGE_COMBO + 2, STAGE_COMBO + COMBO_PER_STEP); // one hit short
    expect(game.stage).toBe(1);
    game.press(STAGE_COMBO + COMBO_PER_STEP + 1);
    expect(game.stage).toBe(2);
  });
});

describe("남은 기회와 게임 오버", () => {
  it("1단계에서 Miss마다 남은 기회가 하나 줄고, 세 번째 Miss에 게임 오버가 된다", () => {
    const game = new Game(tapChart(5));
    expect(game.chances).toBe(3);
    missUntil(game, 1);
    expect(game.chances).toBe(2);
    missUntil(game, 2);
    expect(game.chances).toBe(1);
    expect(missUntil(game, 3)).toContainEqual({ type: "gameOver" });
    expect(game.status).toBe("gameOver");
  });

  it("게임 오버 뒤에는 입력과 진행이 무시된다", () => {
    const game = new Game(tapChart(6));
    missUntil(game, 1);
    missUntil(game, 2);
    missUntil(game, 3);
    expect(game.press(4)).toEqual([]);
    expect(game.advance(10)).toEqual([]);
  });

  it("2단계에서 1단계로 내려오면 남은 기회가 세 개로 복구된다", () => {
    const game = new Game(tapChart(STAGE_COMBO + 6));
    missUntil(game, 1);
    missUntil(game, 2); // chances 1
    hitAll(game, 3, STAGE_COMBO + 2); // stage 2
    missUntil(game, STAGE_COMBO + 3); // stage 1
    expect(game.stage).toBe(1);
    expect(game.chances).toBe(3);
  });
});

describe("홀드", () => {
  function holdChart(): Chart {
    return {
      sections: [{ instrument: "violin", bpm: 60, kind: "hold", start: 0, end: 6 }],
      notes: [
        { id: 0, time: 1, kind: "hold", duration: 1.5, section: 0, step: 0 },
        { id: 1, time: 4, kind: "hold", duration: 1.5, section: 0, step: 1 },
      ],
      end: 6,
    };
  }

  it("시작에 맞춰 누르고 끝에 맞춰 떼면 Perfect다", () => {
    const game = new Game(holdChart());
    expect(game.press(1)).toEqual([{ type: "holdStart", noteId: 0 }]);
    expect(game.release(2.5)).toContainEqual({ type: "judgment", judgment: "perfect", noteId: 0 });
  });

  it("시작이나 끝 중 하나라도 조금 어긋나면 Good이다", () => {
    const game = new Game(holdChart());
    game.press(1.1);
    expect(game.release(2.5)).toContainEqual({ type: "judgment", judgment: "good", noteId: 0 });
  });

  it("중간에 떼면 Miss다", () => {
    const game = new Game(holdChart());
    game.press(1);
    expect(game.release(1.8)).toContainEqual({ type: "judgment", judgment: "miss", noteId: 0 });
  });

  it("끝을 지나서도 계속 누르고 있으면 Miss다", () => {
    const game = new Game(holdChart());
    game.press(1);
    expect(game.advance(3)).toContainEqual({ type: "judgment", judgment: "miss", noteId: 0 });
    expect(game.release(3.1)).toEqual([]);
  });
});

describe("클리어와 결과", () => {
  it("마지막 노트까지 게임 오버 없이 지나 곡이 끝나면 클리어다", () => {
    const game = new Game(tapChart(3));
    hitAll(game, 1, 3);
    expect(game.advance(3.5)).toEqual([]);
    expect(game.advance(4)).toContainEqual({ type: "clear" });
    expect(game.status).toBe("clear");
  });

  it("Perfect가 Good보다, 높은 편성 단계가 낮은 단계보다 점수를 더 준다", () => {
    const perfect = new Game(tapChart(1));
    perfect.press(1);
    const good = new Game(tapChart(1));
    good.press(1.1);
    expect(perfect.score).toBeGreaterThan(good.score);

    const game = new Game(tapChart(STAGE_COMBO + 2));
    hitAll(game, 1, STAGE_COMBO); // stage 2 reached at the last hit
    const beforeStage2Hit = game.score;
    game.press(STAGE_COMBO + 1);
    const stage2Gain = game.score - beforeStage2Hit;
    const fresh = new Game(tapChart(1));
    fresh.press(1);
    expect(stage2Gain).toBeGreaterThan(fresh.score);
  });

  it("결과는 판정 수, 최고 콤보, 퍼펙트 비율, 최고 편성, 진행 구간을 집계한다", () => {
    const n = STAGE_COMBO;
    const game = new Game(tapChart(n + 4));
    hitAll(game, 1, n + 1); // stage 2
    game.press(n + 2.1); // good
    game.release(n + 2.15);
    missUntil(game, n + 3); // stage 1
    hitAll(game, n + 4, n + 4);
    game.advance(n + 5);
    const result = game.result();
    expect(result).toMatchObject({
      status: "clear",
      perfect: n + 2,
      good: 1,
      miss: 1,
      maxCombo: n + 2,
      maxStage: 2,
      sectionsReached: 1,
    });
    expect(result.perfectRate).toBeCloseTo((n + 2) / (n + 4));
  });

  it("모두 Perfect로 클리어하면 랭크 S다", () => {
    const game = new Game(tapChart(4));
    hitAll(game, 1, 4);
    game.advance(5);
    expect(game.result().rank).toBe("S");
  });

  it("게임 오버인 판의 랭크는 C이고 게임 오버가 난 구간까지를 진행 구간으로 센다", () => {
    const chart: Chart = {
      sections: [
        { instrument: "cello", bpm: 60, kind: "tap", start: 0, end: 3 },
        { instrument: "drums", bpm: 60, kind: "tap", start: 3, end: 8 },
      ],
      notes: [1, 2, 4, 5, 6].map((time, id) => ({
        id,
        time,
        kind: "tap" as const,
        duration: 0,
        section: time < 3 ? 0 : 1,
        step: id,
      })),
      end: 8,
    };
    const game = new Game(chart);
    hitAll(game, 1, 1);
    missUntil(game, 2);
    missUntil(game, 4);
    missUntil(game, 5);
    const result = game.result();
    expect(result.status).toBe("gameOver");
    expect(result.rank).toBe("C");
    expect(result.sectionsReached).toBe(2);
  });
});

describe("편성에 따라 바뀌는 악보", () => {
  /** Presses every note of the director-written chart on time until `stopAt` seconds. */
  function playPerfectly(game: Game, stopAt: number) {
    for (let t = 0; t < stopAt; t += 0.02) {
      game.advance(t);
      const next = game.chart.notes.find((n) => game.statusOf(n.id) === "pending" && Math.abs(n.time - t) < 0.01);
      if (next) {
        game.press(next.time);
        if (next.kind === "hold") game.release(next.time + next.duration);
      }
    }
  }

  it("판 시작에는 아직 보이기 전의 노트까지 미리 써 둔다", () => {
    const game = new Game();
    expect(game.chart.notes.length).toBeGreaterThan(0);
    expect(game.chart.notes[0].time).toBeGreaterThan(1.5);
  });

  it("악기가 합류해도 곡의 템포와 위치는 그대로이고, 이미 나온 노트는 두고 그 뒤부터 더 촘촘한 박자로 바뀐다", () => {
    const game = new Game();
    let joinedAt = -1;
    for (let t = 0; t < 90 && (joinedAt < 0 || t < joinedAt + 4); t += 0.02) {
      const events = game.advance(t);
      const next = game.chart.notes.find((n) => game.statusOf(n.id) === "pending" && Math.abs(n.time - t) < 0.01);
      if (next && game.stage < 3) {
        events.push(...game.press(next.time));
        if (next.kind === "hold") events.push(...game.release(next.time + next.duration));
      }
      if (joinedAt < 0 && events.some((e) => e.type === "stage")) joinedAt = t;
    }
    expect(game.stage).toBe(2);
    const { beats, notes } = game.chart;
    const first = beats!.find((b) => b.stage === 2)!;
    expect(first.time).toBeGreaterThanOrEqual(joinedAt + 1.7);
    expect(new Set(beats!.map((b) => b.length)).size).toBe(1);
    // The ground bass carries straight on across the change.
    beats!.forEach((b, i) => expect(b.chord).toBe(i % 8));
    const perBeat = (stage: number) => {
      const cells = beats!.filter((b) => b.stage === stage && b.section === first.section);
      return notes.filter((n) => n.time >= cells[0].time && n.time < cells.at(-1)!.time + cells.at(-1)!.length).length / cells.length;
    };
    expect(perBeat(2)).toBeGreaterThan(perBeat(1));
    // Notes written for the earlier stage keep their ids and statuses.
    game.chart.notes.forEach((n, i) => expect(n.id).toBe(i));
  });

  it("끝까지 모두 Perfect로 치면 3단계 클라이맥스를 지나 클리어한다", () => {
    const game = new Game();
    playPerfectly(game, 200);
    game.advance(200);
    expect(game.status).toBe("clear");
    expect(game.maxStage).toBe(3);
    // Gaps after holds thin the notes out, so a flawless play climbs high but not always to the cap.
    expect(game.maxDifficulty).toBeGreaterThanOrEqual(15);
    expect(game.counts.miss).toBe(0);
  });

  it("Miss로 난이도가 내려가면 이어지는 부분이 다시 한 단계 낮은 박자로 돌아온다", () => {
    const game = new Game();
    playPerfectly(game, 45);
    expect(game.stage).toBeGreaterThanOrEqual(2);
    const t = 45;
    const pending = game.chart.notes.find((n) => game.statusOf(n.id) === "pending" && n.time > t)!;
    const before = game.difficulty;
    game.advance(pending.time + 0.13);
    expect(game.difficulty).toBe(before - 1);
    // Keep playing so the rewritten part is reached.
    for (let u = pending.time + 0.14; u < pending.time + 4; u += 0.02) {
      game.advance(u);
      const next = game.chart.notes.find((n) => game.statusOf(n.id) === "pending" && Math.abs(n.time - u) < 0.01);
      if (next && next.kind === "tap" && game.combo < 5) game.press(next.time);
    }
    expect(game.chart.beats!.some((b) => difficultyOf(b.stage, b.level) === before - 1)).toBe(true);
  });
});

describe("난이도 단계", () => {
  /** Plays perfectly until the difficulty reaches `target`, recording every step it takes on the way. */
  function climb(target: number) {
    const game = new Game(new ChartDirector());
    const steps: number[] = [];
    let last = game.difficulty;
    for (let t = 0; t < 100 && game.difficulty < target; t += 0.02) {
      game.advance(t);
      const next = game.chart.notes.find((n) => game.statusOf(n.id) === "pending" && Math.abs(n.time - t) < 0.01);
      if (next?.kind === "tap") game.press(next.time);
      if (next?.kind === "hold") {
        game.press(next.time);
        game.release(next.time + next.duration);
      }
      if (game.difficulty !== last) steps.push(game.difficulty - last);
      last = game.difficulty;
    }
    expect(game.difficulty).toBe(target);
    return { game, steps };
  }

  function missNext(game: Game) {
    const pending = game.chart.notes.find((n) => game.statusOf(n.id) === "pending" && n.time > game.chart.notes[0].time)!;
    return game.advance(pending.time + 0.13);
  }

  it("난이도는 1에서 시작해 콤보 2를 쌓을 때마다 한 단계씩 오르고, 악기는 4단계마다 합류한다", () => {
    expect(new Game(new ChartDirector()).difficulty).toBe(1);
    const { game, steps } = climb(10);
    expect(steps).toEqual(Array(9).fill(1));
    expect(game.stage).toBe(3);
    expect(game.level).toBe(1);
    expect(game.result().maxDifficulty).toBe(10);
  });

  it("난이도 최고 단계는 15이고 그 위로는 오르지 않는다", () => {
    const steps = 14 * COMBO_PER_STEP;
    const game = new Game(tapChart(steps + 10));
    hitAll(game, 1, steps);
    expect(game.difficulty).toBe(15);
    expect(game.stage).toBe(3);
    expect(game.level).toBe(6);
    hitAll(game, steps + 1, steps + 10);
    expect(game.difficulty).toBe(15);
  });

  it("풀 편성 위에서 Miss가 나면 악기는 그대로 두고 난이도만 한 단계 내려간다", () => {
    const { game } = climb(11);
    const events = missNext(game);
    expect(events).toContainEqual({ type: "level", from: 11, to: 10 });
    expect(events.some((e) => e.type === "stage")).toBe(false);
    expect(game.stage).toBe(3);
    expect(game.difficulty).toBe(10);
    expect(game.result().maxDifficulty).toBe(11);
  });

  it("풀 편성의 첫 난이도(9)에서 Miss가 나면 그때부터 악기가 하나씩 빠진다", () => {
    const { game } = climb(10);
    missNext(game);
    expect(game.difficulty).toBe(9);
    expect(game.stage).toBe(3);
    const events = missNext(game);
    expect(events).toContainEqual({ type: "stage", from: 3, to: 2 });
    expect(game.stage).toBe(2);
    expect(game.difficulty).toBe(8);
  });
});
