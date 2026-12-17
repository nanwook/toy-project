import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const HOW_TO = [
  { icon: "●", text: <>원이 링에 닿을 때 <b>누르기</b></> },
  { icon: "▮", text: <>긴 막대는 <b>끝까지 누르고 있다가</b> 떼기</> },
  { icon: "♫", text: <>잘 맞추면 악기가 늘고, 놓치면 줄어요</> },
];

export function StartScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col justify-center gap-6 py-6">
        <div className="flex flex-col items-start gap-3">
          <Badge variant="secondary">캐논 변주곡 · 약 1분</Badge>
          <h1 className="font-heading text-4xl leading-tight font-bold tracking-tight">
            버튼 하나로
            <br />
            캐논을 연주하세요
          </h1>
        </div>
        <ul className="flex flex-col gap-2.5">
          {HOW_TO.map(({ icon, text }) => (
            <li key={icon} className="flex items-center gap-3 text-[15px]">
              <span className="grid size-9 flex-none place-items-center rounded-xl bg-muted text-lg">
                {icon}
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">
          첼로 → 드럼 → 바이올린 · 점점 빨라져요
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button size="lg" className="h-14 text-lg font-semibold" onClick={onStart}>
          시작하기
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          스페이스 · 클릭 · 터치 모두 같은 버튼이에요
        </p>
      </div>
    </div>
  );
}
