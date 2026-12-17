"use client";

import { useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { GameResult } from "@/lib/game/game";
import type { Registration, ScoreStore } from "@/lib/scoreboard/scoreboard";
import { cn } from "@/lib/utils";

import { InstrumentIcon } from "./instrument-icon";
import { RegistrationCard } from "./registration-card";
import { INSTRUMENTS } from "./instruments";

const COUNT_UP_MS = 700;

interface Props {
  result: GameResult;
  totalSections: number;
  store: ScoreStore;
  registration: Registration | null;
  onRegistered: (registration: Registration) => void;
  onOpenBoard: () => void;
  onRetry: () => void;
  onHome: () => void;
}

export function ResultScreen({ result, totalSections, store, registration, onRegistered, onOpenBoard, onRetry, onHome }: Props) {
  const cleared = result.status === "clear";
  const shownScore = useCountUp(result.score);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col items-center pt-4 text-center">
        {cleared ? (
          <Badge className="rounded-sm bg-(--neon-3) font-extrabold tracking-wider text-background shadow-[0_0_14px_var(--neon-3)]">
            클리어
          </Badge>
        ) : (
          <Badge variant="outline" className="rounded-sm border-destructive bg-transparent font-bold text-destructive">
            게임 오버 · 모든 악기가 멈췄어요
          </Badge>
        )}
        <div
          className="neon-display neon-rank mt-2 text-[120px] leading-none"
          data-over={!cleared}
          aria-label={`랭크 ${result.rank}`}
        >
          {result.rank}
        </div>
        <div className="neon-display mt-1 text-[34px] not-italic tabular-nums" aria-label={`${result.score.toLocaleString("ko-KR")}점`}>
          {shownScore.toLocaleString("ko-KR")}
        </div>
        <div className="text-sm text-muted-foreground">점</div>
      </div>

      <Card size="sm" className="px-4 ring-border">
        <div className="text-sm text-muted-foreground">도달한 최고 편성 · {result.maxStage}단계</div>
        <div className="flex gap-2">
          {INSTRUMENTS.map((inst, i) => (
            <div
              key={inst.id}
              data-on={i < result.maxStage}
              data-instrument={inst.id}
              className="neon-inst flex flex-1 flex-col items-center gap-0.5 border py-2 text-center text-[13px] font-semibold"
            >
              <InstrumentIcon id={inst.id} />
              {inst.label}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Stat value={`${result.maxDifficulty}단계`} label="도달한 최고 난이도" />
        <Stat value={result.maxCombo} label="최고 콤보" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat value={`${Math.round(result.perfectRate * 100)}%`} label="퍼펙트 비율" />
        <Stat value={`${result.sectionsReached}/${totalSections}`} label="진행 구간" />
      </div>
      <div className="flex justify-around text-sm text-muted-foreground tabular-nums">
        <span>Perfect {result.perfect}</span>
        <span>Good {result.good}</span>
        <span>Miss {result.miss}</span>
      </div>

      <RegistrationCard
        result={result}
        store={store}
        registration={registration}
        onRegistered={onRegistered}
        onOpenBoard={onOpenBoard}
      />

      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-linear-to-b from-transparent to-(--background) to-30% pt-2">
        <Button size="lg" className="neon-cta h-14 text-lg font-semibold text-white" onClick={onRetry} autoFocus>
          다시 하기
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="border-(--neon-3) bg-transparent text-(--neon-3) shadow-[0_0_10px_rgb(61_245_255/0.25)]"
          onClick={onHome}
        >
          처음으로
        </Button>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <Card size="sm" className="items-center gap-0.5 px-2 text-center ring-border">
      <b className={cn("neon-display neon-stat text-xl not-italic tabular-nums")}>{value}</b>
      <span className="text-xs text-muted-foreground">{label}</span>
    </Card>
  );
}

/** Counts from 0 up to `target` with an ease-out, or jumps straight there when motion is reduced. */
function useCountUp(target: number) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : COUNT_UP_MS;
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const k = duration ? Math.min(1, (performance.now() - start) / duration) : 1;
      setValue(Math.round(target * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}
