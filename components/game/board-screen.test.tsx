import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import { createMemoryStore } from "@/lib/scoreboard/memory-store";
import type { ScoreRow } from "@/lib/scoreboard/scoreboard";

import { BoardScreen } from "./board-screen";

const row = (nickname: string, score: number, rank: ScoreRow["rank"], maxDifficulty: number, createdAt: string): ScoreRow => ({
  nickname,
  score,
  rank,
  maxDifficulty,
  createdAt,
});

const SEED = [
  row("kim", 9840, "C", 2, "2026-12-13T01:00:00Z"),
  row("바흐보다빠름", 71450, "S", 7, "2026-12-15T15:30:00Z"),
  row("파헬벨의 후예입니다만요", 48720, "A", 3, "2026-12-17T01:00:00Z"),
];

function renderBoard(overrides: Partial<React.ComponentProps<typeof BoardScreen>> = {}) {
  const props = { store: createMemoryStore(SEED), highlightName: null, onBack: vi.fn(), onStart: vi.fn(), ...overrides };
  render(<BoardScreen {...props} />);
  return props;
}

test("점수판은 점수 내림차순으로 순위, 별명, 랭크와 난이도, 점수, 날짜를 한 줄씩 보여준다", async () => {
  renderBoard();

  const rows = await screen.findAllByRole("listitem");

  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent("1");
  expect(rows[0]).toHaveTextContent("바흐보다빠름");
  expect(rows[0]).toHaveTextContent("S · 난이도 7단계");
  expect(rows[0]).toHaveTextContent("71,450");
  expect(rows[1]).toHaveTextContent("파헬벨의 후예입니다만요");
  expect(rows[2]).toHaveTextContent("C · 난이도 2단계");
  expect(rows[2]).toHaveTextContent("9,840");
});

test("날짜는 한국 시간 기준의 월과 일로 보여준다", async () => {
  renderBoard();

  const rows = await screen.findAllByRole("listitem");

  // 2026-12-15T15:30Z is already 12월 16일 in Korea.
  expect(rows[0]).toHaveTextContent("12월 16일");
  expect(rows[1]).toHaveTextContent("12월 17일");
});

test("불러오는 동안에는 불러오는 중 표시를 보여준다", () => {
  const store = { ...createMemoryStore(SEED), top: () => new Promise<ScoreRow[]>(() => {}) };
  renderBoard({ store });

  expect(screen.getByRole("status", { name: "점수판을 불러오는 중" })).toBeInTheDocument();
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

test("기록이 하나도 없으면 빈 상태 안내를 보여준다", async () => {
  renderBoard({ store: createMemoryStore() });

  expect(await screen.findByText("아직 등록된 기록이 없어요")).toBeInTheDocument();
  expect(screen.getByText("첫 번째 이름을 올려 보세요")).toBeInTheDocument();
});

test("불러오지 못하면 안내를 보여주고 다시 불러오기로 이어서 불러온다", async () => {
  const store = createMemoryStore(SEED);
  store.failing = "read";
  renderBoard({ store });

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("점수판을 불러오지 못했어요");
  expect(alert).toHaveTextContent("연주는 점수판 없이도 할 수 있어요");

  store.failing = null;
  fireEvent.click(screen.getByRole("button", { name: "다시 불러오기" }));

  expect(await screen.findAllByRole("listitem")).toHaveLength(3);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("방금 등록한 별명의 행에만 내 기록 배지를 붙인다", async () => {
  renderBoard({ highlightName: "KIM" });

  const rows = await screen.findAllByRole("listitem");

  expect(within(rows[2]).getByText("내 기록")).toBeInTheDocument();
  expect(screen.getAllByText("내 기록")).toHaveLength(1);
});

test("등록한 기록이 없으면 내 기록 배지가 없다", async () => {
  renderBoard();

  await screen.findAllByRole("listitem");

  expect(screen.queryByText("내 기록")).not.toBeInTheDocument();
});

test("뒤로 버튼과 시작하기 버튼이 각각 동작한다", async () => {
  const { onBack, onStart } = renderBoard();
  await screen.findAllByRole("listitem");

  fireEvent.click(screen.getByRole("button", { name: "뒤로" }));
  fireEvent.click(screen.getByRole("button", { name: "시작하기" }));

  await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
  expect(onStart).toHaveBeenCalledTimes(1);
});

test("상위 50개 기록만 보여준다는 안내가 있다", async () => {
  renderBoard();

  expect(await screen.findByText("점수 상위 50개 기록을 보여줘요")).toBeInTheDocument();
});
