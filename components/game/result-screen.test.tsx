import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";

import type { GameResult } from "@/lib/game/game";
import { createMemoryStore, type MemoryStore } from "@/lib/scoreboard/memory-store";
import type { Registration, ScoreRow } from "@/lib/scoreboard/scoreboard";

import { ResultScreen } from "./result-screen";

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
const OVER: GameResult = { ...CLEAR, status: "gameOver", score: 9840, rank: "C", maxStage: 2, maxDifficulty: 2, sectionsReached: 2 };

const row = (nickname: string, score: number): ScoreRow => ({
  nickname,
  score,
  rank: "A",
  maxDifficulty: 3,
  createdAt: "2026-12-15T01:00:00Z",
});
const SEED = [row("바흐보다빠름", 71450), row("YW", 52310), row("kim", 30000)];

function Harness({ store, result, handlers }: { store: MemoryStore; result: GameResult; handlers: Handlers }) {
  const [registration, setRegistration] = useState<Registration | null>(null);
  return (
    <ResultScreen
      result={result}
      totalSections={3}
      store={store}
      registration={registration}
      onRegistered={setRegistration}
      onOpenBoard={handlers.onOpenBoard}
      onRetry={handlers.onRetry}
      onHome={handlers.onHome}
    />
  );
}
type Handlers = { onOpenBoard: () => void; onRetry: () => void; onHome: () => void };

function setup(result: GameResult = CLEAR, store = createMemoryStore(SEED)) {
  const handlers: Handlers = { onOpenBoard: vi.fn(), onRetry: vi.fn(), onHome: vi.fn() };
  render(<Harness store={store} result={result} handlers={handlers} />);
  return { store, handlers };
}

const input = () => screen.getByRole("textbox", { name: "점수판에 등록하기" }) as HTMLInputElement;
const type = (value: string) => fireEvent.change(input(), { target: { value } });
const submit = () => fireEvent.submit(input().closest("form")!);

test("클리어한 판의 결과 화면에 등록 카드가 있고 다시 하기가 주된 버튼으로 남는다", () => {
  setup();

  expect(input()).toHaveValue("");
  expect(screen.getByRole("button", { name: "등록" })).toBeEnabled();
  expect(screen.getByText(/한 번 쓴 별명은 다시 쓸 수 없어요/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "다시 하기" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "처음으로" })).toBeInTheDocument();
});

test("게임 오버인 판의 결과 화면에도 등록 카드가 있다", () => {
  setup(OVER);

  expect(input()).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "등록" })).toBeInTheDocument();
});

test("별명이 비어 있으면 등록하지 않고 안내한다", async () => {
  const { store } = setup();

  type("   ");
  submit();

  expect(await screen.findByRole("alert")).toHaveTextContent("별명을 입력해 주세요.");
  expect(input()).toHaveAttribute("aria-invalid", "true");
  expect(store.insertCalls).toBe(0);
});

test("12자를 넘으면 등록하지 않고 현재 글자 수를 알려준다", async () => {
  const { store } = setup();

  type("가".repeat(13));
  submit();

  expect(await screen.findByRole("alert")).toHaveTextContent("별명은 12자까지 쓸 수 있어요. (지금 13자)");
  expect(store.insertCalls).toBe(0);
});

test("오류가 보인 뒤 다시 입력하기 시작하면 오류가 사라진다", async () => {
  setup();
  submit();
  await screen.findByRole("alert");

  type("새");

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(input()).not.toHaveAttribute("aria-invalid", "true");
});

test("등록하는 동안 입력칸과 버튼이 잠기고 같은 판이 두 번 보내지지 않는다", async () => {
  const store = createMemoryStore(SEED);
  const release = store.pauseInserts();
  setup(CLEAR, store);

  type("새벽드러머");
  submit();
  submit();

  expect(await screen.findByRole("button", { name: "등록 중…" })).toBeDisabled();
  expect(input()).toBeDisabled();
  expect(store.insertCalls).toBe(1);

  await act(async () => release());
  expect(await screen.findByText("현재 3위 · 4명 중")).toBeInTheDocument();
  expect(store.rows).toHaveLength(4);
});

test("등록하면 별명과 순위, 점수판 보기 버튼이 있는 완료 카드로 바뀌고 입력칸은 없어진다", async () => {
  const { store, handlers } = setup();

  type("  새벽드러머 ");
  submit();

  expect(await screen.findByText("현재 3위 · 4명 중")).toBeInTheDocument();
  expect(screen.getByText("새벽드러머")).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(store.rows.at(-1)).toMatchObject({ nickname: "새벽드러머", score: 48720, rank: "A", maxDifficulty: 5 });

  fireEvent.click(screen.getByRole("button", { name: "점수판 보기" }));
  expect(handlers.onOpenBoard).toHaveBeenCalledTimes(1);
});

test("순위를 읽지 못해도 등록했다는 사실은 보여주고 순위 문구는 생략한다", async () => {
  const store = createMemoryStore(SEED);
  const insert = store.insert.bind(store);
  store.insert = async (r) => {
    const out = await insert(r);
    store.failing = "read";
    return out;
  };
  setup(CLEAR, store);

  type("새벽드러머");
  submit();

  expect(await screen.findByText("새벽드러머")).toBeInTheDocument();
  expect(screen.getByText("점수판에 등록했어요")).toBeInTheDocument();
  expect(screen.queryByText(/위 ·/)).not.toBeInTheDocument();
});

test("이미 쓰인 별명이면 안내하고 입력칸을 다시 열어 다른 별명으로 등록하게 한다", async () => {
  const { store } = setup();

  type("yw");
  submit();

  expect(await screen.findByRole("alert")).toHaveTextContent("이미 사용 중인 별명입니다. 다른 별명을 입력해 주세요.");
  expect(input()).toBeEnabled();
  expect(input()).toHaveValue("yw");
  expect(input()).toHaveFocus();
  expect(store.rows).toHaveLength(3);

  type("새벽드러머");
  submit();
  expect(await screen.findByText("현재 3위 · 4명 중")).toBeInTheDocument();
});

test("서버에 닿지 않으면 안내와 다시 시도 버튼을 보이고 입력한 별명을 남기며, 다시 하기와 처음으로는 계속 동작한다", async () => {
  const store = createMemoryStore(SEED);
  store.failing = "insert";
  const { handlers } = setup(CLEAR, store);

  type("새벽드러머");
  submit();

  expect(await screen.findByRole("alert")).toHaveTextContent("등록하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.");
  expect(input()).toHaveValue("새벽드러머");
  expect(input()).toBeEnabled();

  fireEvent.click(screen.getByRole("button", { name: "다시 하기" }));
  fireEvent.click(screen.getByRole("button", { name: "처음으로" }));
  expect(handlers.onRetry).toHaveBeenCalledTimes(1);
  expect(handlers.onHome).toHaveBeenCalledTimes(1);

  store.failing = null;
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText("현재 3위 · 4명 중")).toBeInTheDocument();
});

test("이미 등록한 판은 결과 화면을 다시 열어도 완료 카드로 보인다", async () => {
  const store = createMemoryStore(SEED);
  const handlers: Handlers = { onOpenBoard: vi.fn(), onRetry: vi.fn(), onHome: vi.fn() };
  render(
    <ResultScreen
      result={CLEAR}
      totalSections={3}
      store={store}
      registration={{ name: "새벽드러머", position: 2, total: 9 }}
      onRegistered={vi.fn()}
      onOpenBoard={handlers.onOpenBoard}
      onRetry={handlers.onRetry}
      onHome={handlers.onHome}
    />,
  );

  expect(screen.getByText("현재 2위 · 9명 중")).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  await waitFor(() => expect(store.insertCalls).toBe(0));
});
