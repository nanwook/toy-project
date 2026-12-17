import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { GameResult } from "@/lib/game/game";
import { cn } from "@/lib/utils";

import { INSTRUMENTS } from "./instruments";

interface Props {
  result: GameResult;
  totalSections: number;
  onRetry: () => void;
  onHome: () => void;
}

export function ResultScreen({ result, totalSections, onRetry, onHome }: Props) {
  const cleared = result.status === "clear";
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-col items-center pt-4 text-center">
        {cleared ? (
          <Badge>클리어</Badge>
        ) : (
          <Badge variant="destructive">게임 오버 · 모든 악기가 멈췄어요</Badge>
        )}
        <div className="mt-2 text-[88px] leading-none font-extrabold tracking-tighter" aria-label={`랭크 ${result.rank}`}>
          {result.rank}
        </div>
        <div className="mt-1 text-3xl font-bold tabular-nums">{result.score.toLocaleString("ko-KR")}</div>
        <div className="text-sm text-muted-foreground">점</div>
      </div>

      <Card size="sm" className="px-4">
        <div className="text-sm text-muted-foreground">도달한 최고 편성 · {result.maxStage}단계</div>
        <div className="flex gap-2">
          {INSTRUMENTS.map((inst, i) => (
            <div
              key={inst.id}
              className={cn(
                "flex-1 rounded-xl border bg-background py-2 text-center text-[13px] font-semibold",
                i < result.maxStage ? "text-foreground" : "text-muted-foreground opacity-45 grayscale"
              )}
            >
              <span className="block text-xl">{inst.emoji}</span>
              {inst.label}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-3 gap-2">
        <Stat value={result.maxCombo} label="최고 콤보" />
        <Stat value={`${Math.round(result.perfectRate * 100)}%`} label="퍼펙트 비율" />
        <Stat value={`${result.sectionsReached}/${totalSections}`} label="진행 구간" />
      </div>
      <div className="flex justify-around text-sm text-muted-foreground tabular-nums">
        <span>Perfect {result.perfect}</span>
        <span>Good {result.good}</span>
        <span>Miss {result.miss}</span>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        <Button size="lg" className="h-14 text-lg font-semibold" onClick={onRetry} autoFocus>
          다시 하기
        </Button>
        <Button variant="outline" size="lg" onClick={onHome}>
          처음으로
        </Button>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <Card size="sm" className="items-center gap-0.5 px-2 text-center">
      <b className="text-xl tabular-nums">{value}</b>
      <span className="text-xs text-muted-foreground">{label}</span>
    </Card>
  );
}
