import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const HOW_TO = [
  { icon: "●", text: <>원이 링에 닿을 때 <b>누르기</b></> },
  { icon: "▮", text: <>긴 막대는 <b>끝까지 누르고 있다가</b> 떼기</> },
  { icon: "♫", text: <>잘 맞추면 악기가 늘고 곡이 더 빠른 부분으로 <b>건너뛰어요</b></> },
];

export function StartScreen({ onStart, onOpenBoard }: { onStart: () => void; onOpenBoard: () => void }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col justify-center gap-6 py-6">
        <div className="flex flex-col items-start gap-3">
          <Badge variant="outline" className="rounded-sm border-(--neon-3) bg-transparent font-extrabold tracking-wider text-(--neon-3) shadow-[0_0_10px_rgb(61_245_255/0.35)]">
            캐논 변주곡 · 1분 30초
          </Badge>
          <h1 className="neon-display text-4xl leading-tight [text-shadow:0_0_24px_rgb(255_61_154/0.5)]">
            버튼 하나로
            <br />
            <span className="text-(--neon-2)">캐논</span>을 연주하세요
          </h1>
        </div>
        <ul className="flex flex-col gap-2.5">
          {HOW_TO.map(({ icon, text }) => (
            <li key={icon} className="flex items-center gap-3 text-[15px]">
              <span className="grid size-9 flex-none place-items-center rounded-lg border bg-card text-lg text-(--neon-3)">
                {icon}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          악기 셋이 모이면 클라이맥스! 놓치면 다시 느려져요
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button size="lg" className="neon-cta h-14 text-lg font-semibold text-white" onClick={onStart}>
          시작하기
        </Button>
        <Button
          variant="outline"
          size="lg"
          className="border-(--neon-3) bg-transparent text-(--neon-3) shadow-[0_0_10px_rgb(61_245_255/0.25)]"
          onClick={onOpenBoard}
        >
          점수판 보기
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          스페이스 · 클릭 · 터치 모두 같은 버튼이에요
        </p>
      </div>
    </div>
  );
}
