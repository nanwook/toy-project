import { describe, expect, test } from "vitest";

import { createMemoryStore } from "./memory-store";
import { BOARD_LIMIT, loadBoard, registerScore, type ScoreRow } from "./scoreboard";

const row = (nickname: string, score: number, createdAt: string): ScoreRow => ({
  nickname,
  score,
  rank: "A",
  maxDifficulty: 5,
  createdAt,
});
const play = { score: 48720, rank: "A", maxDifficulty: 5 } as const;

describe("registerScore", () => {
  test("등록하면 점수 내림차순에서의 순위와 전체 인원을 돌려준다", async () => {
    const store = createMemoryStore([
      row("바흐보다빠름", 71450, "2026-12-16T01:00:00Z"),
      row("YW", 52310, "2026-12-15T01:00:00Z"),
      row("kim", 9840, "2026-12-13T01:00:00Z"),
    ]);

    const result = await registerScore(store, "새벽드러머", play);

    expect(result).toEqual({ status: "ok", position: 3, total: 4 });
    expect(store.rows.at(-1)).toMatchObject({ nickname: "새벽드러머", score: 48720, rank: "A", maxDifficulty: 5 });
  });

  test("점수가 같으면 먼저 등록한 기록이 위라서 나중에 등록한 쪽이 아래 순위다", async () => {
    const store = createMemoryStore([row("먼저", 48720, "2026-12-16T01:00:00Z")]);

    expect(await registerScore(store, "나중", play)).toEqual({ status: "ok", position: 2, total: 2 });
  });

  test("점수가 같으면 난이도가 높은 기록이 위라서 난이도가 낮으면 먼저 등록했어도 아래 순위다", async () => {
    const store = createMemoryStore([{ ...row("먼저", 48720, "2026-12-16T01:00:00Z"), maxDifficulty: 3 }, { ...row("높은난이도", 48720, "2026-12-16T02:00:00Z"), maxDifficulty: 7 }]);

    expect(await registerScore(store, "나중", play)).toEqual({ status: "ok", position: 2, total: 3 });
    expect((await loadBoard(store)).map((r) => r.nickname)).toEqual(["높은난이도", "나중", "먼저"]);
  });

  test("점수가 다르면 난이도가 낮아도 점수가 높은 기록이 위다", async () => {
    const store = createMemoryStore([{ ...row("고난이도", 40000, "2026-12-16T01:00:00Z"), maxDifficulty: 8 }]);

    expect(await registerScore(store, "고득점", { ...play, maxDifficulty: 1 })).toEqual({ status: "ok", position: 1, total: 2 });
  });

  test("앞뒤 공백을 지운 별명으로 등록한다", async () => {
    const store = createMemoryStore();

    await registerScore(store, "  새벽드러머  ", play);

    expect(store.rows[0].nickname).toBe("새벽드러머");
  });

  test("대소문자만 달라도 이미 쓰인 별명이면 duplicate이고 기록이 늘지 않는다", async () => {
    const store = createMemoryStore([row("YW", 52310, "2026-12-15T01:00:00Z")]);

    expect(await registerScore(store, "yw", play)).toEqual({ status: "duplicate" });
    expect(store.rows).toHaveLength(1);
  });

  test("비었거나 12자를 넘는 별명은 서버에 보내지 않고 invalid로 돌려준다", async () => {
    const store = createMemoryStore();

    expect(await registerScore(store, "   ", play)).toEqual({ status: "invalid" });
    expect(await registerScore(store, "가".repeat(13), play)).toEqual({ status: "invalid" });
    expect(store.insertCalls).toBe(0);
  });

  test("서버에 닿지 않으면 error를 돌려주고 아무것도 기록하지 않는다", async () => {
    const store = createMemoryStore();
    store.failing = "insert";

    expect(await registerScore(store, "새벽드러머", play)).toEqual({ status: "error" });
    expect(store.rows).toHaveLength(0);
  });

  test("등록은 됐지만 순위를 읽지 못해도 다시 시도하면 중복이 되므로 등록 완료로 처리한다", async () => {
    const store = createMemoryStore();
    const insert = store.insert.bind(store);
    store.insert = async (r) => {
      const out = await insert(r);
      store.failing = "read";
      return out;
    };

    expect(await registerScore(store, "새벽드러머", play)).toEqual({ status: "ok", position: null, total: null });
  });
});

describe("loadBoard", () => {
  test("점수 내림차순으로 돌려주고 같은 점수는 먼저 등록한 기록이 위다", async () => {
    const store = createMemoryStore([
      row("나중", 1000, "2026-12-17T01:00:00Z"),
      row("꼴찌", 10, "2026-12-10T01:00:00Z"),
      row("먼저", 1000, "2026-12-16T01:00:00Z"),
      row("일등", 9000, "2026-12-15T01:00:00Z"),
    ]);

    expect((await loadBoard(store)).map((r) => r.nickname)).toEqual(["일등", "먼저", "나중", "꼴찌"]);
  });

  test("상위 50개까지만 돌려준다", async () => {
    const store = createMemoryStore(
      Array.from({ length: 60 }, (_, i) => row(`p${i}`, 1000 + i, "2026-12-16T01:00:00Z")),
    );

    const board = await loadBoard(store);

    expect(BOARD_LIMIT).toBe(50);
    expect(board).toHaveLength(50);
    expect(board[0].nickname).toBe("p59");
  });

  test("서버에 닿지 않으면 예외를 그대로 던져 화면이 오류 상태를 보이게 한다", async () => {
    const store = createMemoryStore();
    store.failing = "read";

    await expect(loadBoard(store)).rejects.toThrow();
  });
});
