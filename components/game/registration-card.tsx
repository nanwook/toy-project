"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { GameResult } from "@/lib/game/game";
import { checkNickname, NICKNAME_MAX } from "@/lib/scoreboard/nickname";
import { registerScore, type Registration, type ScoreStore } from "@/lib/scoreboard/scoreboard";

type Problem = "empty" | "duplicate" | "server" | { tooLong: number };

const MESSAGES = {
  empty: "별명을 입력해 주세요.",
  duplicate: "이미 사용 중인 별명입니다. 다른 별명을 입력해 주세요.",
  server: "등록하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.",
} as const;

function messageOf(problem: Problem) {
  return typeof problem === "string" ? MESSAGES[problem] : `별명은 ${NICKNAME_MAX}자까지 쓸 수 있어요. (지금 ${problem.tooLong}자)`;
}

interface Props {
  result: GameResult;
  store: ScoreStore;
  registration: Registration | null;
  onRegistered: (registration: Registration) => void;
  onOpenBoard: () => void;
}

export function RegistrationCard({ result, store, registration, onRegistered, onOpenBoard }: Props) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const boardButtonRef = useRef<HTMLButtonElement>(null);
  // Set only when this card itself finishes a registration, so reopening a done card never steals focus.
  const focusBoardButton = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // After a taken nickname, put the cursor back in the field with the text selected.
  useEffect(() => {
    if (problem === "duplicate" && !submitting) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [problem, submitting]);

  // The focused input disappears once registered; hand focus to the next action.
  useEffect(() => {
    if (registration && focusBoardButton.current) {
      focusBoardButton.current = false;
      boardButtonRef.current?.focus();
    }
  }, [registration]);

  if (registration) {
    return (
      <Card size="sm" className="px-4 ring-border">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid min-w-0 gap-0.5">
            <span className="text-xs text-muted-foreground">점수판에 등록했어요</span>
            <b className="truncate text-base">{registration.name}</b>
            {registration.position !== null && registration.total !== null && (
              <span className="text-[13px] text-(--neon-3) [text-shadow:0_0_8px_var(--neon-3)]">
                현재 {registration.position}위 · {registration.total}명 중
              </span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="border-(--neon-3) bg-transparent text-(--neon-3) shadow-[0_0_10px_rgb(61_245_255/0.25)]"
            ref={boardButtonRef}
            onClick={onOpenBoard}
          >
            점수판 보기
          </Button>
        </div>
      </Card>
    );
  }

  async function submit(event: React.SyntheticEvent) {
    event.preventDefault();
    if (busy.current) return;
    const checked = checkNickname(value);
    if (!checked.ok) {
      setProblem(checked.reason === "empty" ? "empty" : { tooLong: checked.length });
      inputRef.current?.focus();
      return;
    }
    busy.current = true;
    setValue(checked.name);
    setProblem(null);
    setSubmitting(true);
    const outcome = await registerScore(store, checked.name, result);
    busy.current = false;
    if (!mounted.current) return;
    setSubmitting(false);
    if (outcome.status === "ok") {
      focusBoardButton.current = true;
      onRegistered({ name: checked.name, position: outcome.position, total: outcome.total });
    } else {
      setProblem(outcome.status === "duplicate" ? "duplicate" : "server");
    }
  }

  return (
    <Card size="sm" className="px-4 ring-border">
      <form onSubmit={submit} noValidate>
        <Field data-invalid={problem !== null}>
          <FieldLabel htmlFor="nickname" className="font-bold text-(--neon-3)">
            점수판에 등록하기
          </FieldLabel>
          <div className="flex gap-2">
            <Input
              id="nickname"
              ref={inputRef}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setProblem(null);
              }}
              disabled={submitting}
              aria-invalid={problem !== null}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="별명을 입력하세요"
              // scroll-mb keeps the field clear of the sticky action bar when focus scrolls it into view.
              className="scroll-mb-36 h-10 rounded-lg bg-background text-base focus-visible:border-(--neon-3) focus-visible:ring-(--neon-3)/30"
            />
            <Button type="submit" variant="secondary" size="lg" className="rounded-lg" disabled={submitting}>
              {submitting ? "등록 중…" : problem === "server" ? "다시 시도" : "등록"}
            </Button>
          </div>
          {problem && <FieldError className="font-semibold">{messageOf(problem)}</FieldError>}
          <FieldDescription className="text-xs">
            1–{NICKNAME_MAX}자 · 한 번 쓴 별명은 다시 쓸 수 없어요. 등록하지 않고 넘어가도 괜찮아요.
          </FieldDescription>
        </Field>
      </form>
    </Card>
  );
}
