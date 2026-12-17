import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";

import type { GameResult } from "@/lib/game/game";
import { createMemoryStore } from "@/lib/scoreboard/memory-store";
import type { ScoreRow } from "@/lib/scoreboard/scoreboard";

import { CanonGame } from "./canon-game";

const row = (nickname: string, score: number): ScoreRow => ({
  nickname,
  score,
  rank: "A",
  maxDifficulty: 5,
  createdAt: "2026-12-15T01:00:00Z",
});
const SEED = [row("바흐보다빠름", 71450), row("YW", 52310), row("kim", 30000)];
const CLEAR: GameResult = {
  status: "clear",
  score: 48720,
  maxCombo: 27,
  perfect: 29,
  good: 9,
  miss: 2,
  perfectRate: 0.76,
  maxStage: 3,
  maxDifficulty: 5,
  sectionsReached: 3,
  rank: "A",
};

test("첫 화면의 점수판 보기로 판을 하지 않고 점수판을 보고, 뒤로 가면 첫 화면으로 돌아온다", async () => {
  render(<CanonGame store={createMemoryStore(SEED)} />);

  fireEvent.click(screen.getByRole("button", { name: "점수판 보기" }));

  expect(await screen.findByRole("heading", { name: "점수판" })).toBeInTheDocument();
  expect(await screen.findAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByText("내 기록")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "뒤로" }));
  expect(screen.getByRole("heading", { level: 1, name: /캐논을 연주하세요/ })).toBeInTheDocument();
});

test("결과 화면에서 등록하고 점수판을 본 뒤 뒤로 가면 결과 화면에 등록 완료 상태가 남아 있다", async () => {
  render(<CanonGame store={createMemoryStore(SEED)} initialScreen={{ name: "result", result: CLEAR, round: 0 }} />);

  fireEvent.change(screen.getByRole("textbox", { name: "점수판에 등록하기" }), { target: { value: "새벽드러머" } });
  fireEvent.click(screen.getByRole("button", { name: "등록" }));
  fireEvent.click(await screen.findByRole("button", { name: "점수판 보기" }));

  const rows = await screen.findAllByRole("listitem");
  expect(rows).toHaveLength(4);
  expect(within(rows[2]).getByText("새벽드러머")).toBeInTheDocument();
  expect(within(rows[2]).getByText("내 기록")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "뒤로" }));
  expect(await screen.findByText("현재 3위 · 4명 중")).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
});
