"use client";

import { useEffect, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BOARD_LIMIT, loadBoard, type ScoreRow, type ScoreStore } from "@/lib/scoreboard/scoreboard";
import { cn } from "@/lib/utils";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; rows: ScoreRow[] };

const dateFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });

/** Top three get the neon accents from the start screen's palette. */
const PODIUM = [
  "border-(--neon-1) shadow-[0_0_12px_-4px_var(--neon-1)] [&_.pos]:text-(--neon-1)",
  "border-(--neon-2) shadow-[0_0_12px_-4px_var(--neon-2)] [&_.pos]:text-(--neon-2)",
  "border-(--neon-3) shadow-[0_0_12px_-4px_var(--neon-3)] [&_.pos]:text-(--neon-3)",
];
const MINE =
  "border-white bg-linear-to-r from-(--neon-2)/20 to-(--neon-3)/10 shadow-[0_0_16px_-2px_rgb(255_255_255/0.55)] [&_.pos]:text-white";

interface Props {
  store: ScoreStore;
  /** Nickname registered in this session, shown as "내 기록". */
  highlightName: string | null;
  onBack: () => void;
  onStart: () => void;
}

export function BoardScreen({ store, highlightName, onBack, onStart }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadBoard(store).then(
      (rows) => !cancelled && setLoad({ status: "ready", rows }),
      () => !cancelled && setLoad({ status: "error" }),
    );
    return () => {
      cancelled = true;
    };
  }, [store, attempt]);

  function reload() {
    setLoad({ status: "loading" });
    setAttempt((n) => n + 1);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="lg"
          aria-label="뒤로"
          className="border-(--neon-3) bg-transparent text-(--neon-3) shadow-[0_0_10px_rgb(61_245_255/0.25)]"
          onClick={onBack}
        >
          ←
        </Button>
        <h1 className="neon-display text-2xl [text-shadow:0_0_16px_rgb(61_245_255/0.4)]">점수판</h1>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {load.status === "loading" && (
          <div role="status" aria-label="점수판을 불러오는 중" className="flex flex-col gap-1.5">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-[58px] rounded-xl border bg-card" />
            ))}
          </div>
        )}

        {load.status === "error" && (
          <Alert variant="destructive" className="border-destructive bg-destructive/10 shadow-[0_0_14px_-4px_var(--destructive)]">
            <AlertTitle className="font-bold">점수판을 불러오지 못했어요</AlertTitle>
            <AlertDescription>
              네트워크를 확인하고 다시 시도해 주세요. 연주는 점수판 없이도 할 수 있어요.
              <div className="mt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-(--neon-3) bg-transparent text-(--neon-3)"
                  onClick={reload}
                >
                  다시 불러오기
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {load.status === "ready" && load.rows.length === 0 && (
          <Card className="items-center px-4 py-12 text-center ring-border">
            <b>아직 등록된 기록이 없어요</b>
            <p className="text-muted-foreground">첫 번째 이름을 올려 보세요</p>
          </Card>
        )}

        {load.status === "ready" && load.rows.length > 0 && (
          <>
            <ol className="flex flex-col gap-1.5">
              {load.rows.map((row, i) => {
                const mine = highlightName !== null && row.nickname.toLowerCase() === highlightName.toLowerCase();
                return (
                  <li
                    key={row.nickname}
                    className={cn(
                      "grid grid-cols-[32px_1fr_auto] items-center gap-2 rounded-[10px] border bg-card px-3 py-2.5",
                      i < PODIUM.length && PODIUM[i],
                      mine && MINE,
                    )}
                  >
                    <span className="pos neon-display text-muted-foreground tabular-nums">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate font-bold">{row.nickname}</span>
                        {mine && (
                          <Badge className="flex-none rounded-sm bg-(--neon-3) px-1.5 text-[11px] font-extrabold text-background shadow-[0_0_14px_var(--neon-3)]">
                            내 기록
                          </Badge>
                        )}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {row.rank} · 난이도 {row.maxDifficulty}단계
                      </span>
                    </span>
                    <span className="text-right">
                      <b className="neon-display block not-italic tabular-nums">{row.score.toLocaleString("ko-KR")}</b>
                      <span className="block text-xs text-muted-foreground">{dateFormat.format(new Date(row.createdAt))}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="text-center text-xs text-muted-foreground">점수 상위 {BOARD_LIMIT}개 기록을 보여줘요</p>
          </>
        )}
      </div>

      <Button size="lg" className="neon-cta h-14 text-lg font-semibold text-white" onClick={onStart}>
        시작하기
      </Button>
    </div>
  );
}
