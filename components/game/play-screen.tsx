"use client";

import { PauseIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import type { CanonAudio } from "@/lib/audio/canon-audio";
import { beatAt } from "@/lib/game/chart";
import { CHANCES, COMBO_PER_STAGE, Game, MAX_STAGE, type GameEvent, type GameResult, type Judgment } from "@/lib/game/game";
import { cn } from "@/lib/utils";

import { InstrumentIcon } from "./instrument-icon";
import { INSTRUMENTS, instrumentLabel } from "./instruments";

/** Seconds a note takes to fall from the top of the lane to the ring. */
const LEAD = 1.6;
/** Distance from the lane bottom to the ring centre, in px. */
const RING_OFFSET = 64;
const RESULT_DELAY_MS = { clear: 400, gameOver: 900 };
const COUNTDOWN_FROM = 3;
const COUNTDOWN_STEP_MS = 600;

type Effect = { id: number; kind: "ring-perfect" | "ring-good" | "flash-perfect" | "flash-miss" | "spark"; angle?: number };

interface Props {
  audio: CanonAudio;
  onFinish: (result: GameResult) => void;
}

export function PlayScreen({ audio, onFinish }: Props) {
  const [game] = useState(() => new Game());
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [laneHeight, setLaneHeight] = useState(480);
  const [effects, setEffects] = useState<Effect[]>([]);
  const [judge, setJudge] = useState<{ id: number; judgment: Judgment } | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; down: boolean } | null>(null);
  const [pulse, setPulse] = useState<{ id: number; index: number } | null>(null);
  const [pressed, setPressed] = useState(false);
  const [shakeId, setShakeId] = useState(0);
  /** null while playing, "paused" while waiting for a press, or the countdown number. */
  const [pause, setPause] = useState<null | "paused" | number>(null);
  const countdownTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const nextId = useRef(0);
  const finished = useRef(false);
  const lastHeat = useRef(0);
  const onFinishRef = useRef(onFinish);

  useLayoutEffect(() => {
    onFinishRef.current = onFinish;
  });

  // The lane remounts on every miss to replay its shake, so observe whichever node is mounted.
  const laneRef = useCallback((lane: HTMLDivElement | null) => {
    if (!lane) return;
    const observer = new ResizeObserver(([entry]) => setLaneHeight(entry.contentRect.height));
    observer.observe(lane);
    return () => observer.disconnect();
  }, []);

  function addEffects(list: Array<Omit<Effect, "id">>) {
    const added = list.map((e) => ({ ...e, id: nextId.current++ }));
    setEffects((prev) => [...prev, ...added]);
    setTimeout(() => {
      const ids = new Set(added.map((e) => e.id));
      setEffects((prev) => prev.filter((e) => !ids.has(e.id)));
    }, 600);
  }

  function handleEvents(events: GameEvent[]) {
    for (const event of events) {
      if (event.type === "judgment") {
        const note = game.chart.notes[event.noteId];
        setJudge({ id: nextId.current++, judgment: event.judgment });
        if (event.judgment === "miss") {
          if (note.kind === "hold") audio.stopHold();
          setShakeId((n) => n + 1);
          addEffects([{ kind: "flash-miss" }]);
          navigator.vibrate?.([30, 40, 30]);
        } else {
          if (note.kind === "tap") {
            const instrument = game.chart.sections[note.section].instrument;
            audio.playTap(instrument, note.step, note.degree);
          } else {
            audio.stopHold();
          }
          addEffects(
            event.judgment === "perfect"
              ? [
                  { kind: "ring-perfect" },
                  { kind: "flash-perfect" },
                  ...Array.from({ length: 10 }, (_, i) => ({ kind: "spark" as const, angle: (i / 10) * Math.PI * 2 })),
                ]
              : [{ kind: "ring-good" }]
          );
          navigator.vibrate?.(12);
        }
      } else if (event.type === "holdStart") {
        audio.startHold(game.chart.notes[event.noteId].step);
      } else if (event.type === "stage") {
        const up = event.to > event.from;
        const joined = INSTRUMENTS[event.to - 1];
        setToast({ id: nextId.current++, text: up ? `${joined.label} 합류!` : "악기가 빠졌어요", down: !up });
        if (up) setPulse({ id: nextId.current++, index: event.to - 1 });
      } else if (event.type === "gameOver" || event.type === "clear") {
        finish(event.type);
      }
    }
  }

  function finish(kind: "gameOver" | "clear") {
    if (finished.current) return;
    finished.current = true;
    audio.stop();
    setTimeout(() => onFinishRef.current(game.result()), RESULT_DELAY_MS[kind]);
  }

  function pauseGame() {
    if (finished.current || pause === "paused") return;
    // Leaving during the countdown pauses again instead of letting the song run unseen.
    countdownTimers.current.forEach(clearTimeout);
    countdownTimers.current.length = 0;
    // A hold cannot survive the pause, so judge it as released now.
    handleEvents(game.release(audio.songTime()));
    setPressed(false);
    void audio.pause();
    setPause("paused");
  }

  function resumeWithCountdown() {
    setPause(COUNTDOWN_FROM);
    void audio.resume((COUNTDOWN_FROM * COUNTDOWN_STEP_MS) / 1000);
    for (let i = 1; i <= COUNTDOWN_FROM; i++) {
      const next = COUNTDOWN_FROM - i;
      countdownTimers.current.push(setTimeout(() => setPause(next > 0 ? next : null), i * COUNTDOWN_STEP_MS));
    }
  }

  function press() {
    if (pause === "paused") return resumeWithCountdown();
    if (pause !== null) return;
    setPressed(true);
    const events = game.press(audio.songTime());
    if (events.length === 0 && game.status === "playing" && game.holdingNoteId === null) audio.playEmpty();
    handleEvents(events);
  }

  function release() {
    setPressed(false);
    handleEvents(game.release(audio.songTime()));
  }

  // Keep the latest handlers reachable from listeners registered once.
  function announceHeat(heat: number) {
    setToast({ id: nextId.current++, text: `난이도 UP! Lv.${heat + 1}`, down: false });
  }

  const handlers = useRef({ press, release, handleEvents, pauseGame, announceHeat });
  useLayoutEffect(() => {
    handlers.current = { press, release, handleEvents, pauseGame, announceHeat };
  });

  useEffect(() => {
    audio.start(game.chart, () => game.stage);
    let raf = 0;
    const loop = () => {
      const songTime = audio.songTime();
      handlers.current.handleEvents(game.advance(songTime));
      const heat = beatAt(game.chart, songTime)?.heat ?? 0;
      if (heat > lastHeat.current && songTime > 0) {
        lastHeat.current = heat;
        handlers.current.announceHeat(heat);
      }
      rerender();
      if (game.status === "playing") raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      e.preventDefault();
      if (!e.repeat) handlers.current.press();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") handlers.current.release();
    };
    const onPointerUp = () => handlers.current.release();
    const onVisibility = () => {
      if (document.hidden) handlers.current.pauseGame();
    };
    const timers = countdownTimers.current;
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      cancelAnimationFrame(raf);
      audio.stop();
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [audio, game]);


  const now = audio.songTime();
  const sectionIndex = game.sectionAt(now);
  const section = game.chart.sections[sectionIndex];
  const ringY = laneHeight - RING_OFFSET;
  const yAt = (time: number) => ringY - ((time - now) / LEAD) * ringY;
  const danger = game.stage === 1 && game.chances < CHANCES;
  // 1 on each beat, easing to 0 before the next; drives the ring glow and equalizer.
  const beat = beatAt(game.chart, now);
  const heat = beat?.heat ?? 0;
  const beatPhase = beat ? Math.min(Math.max((now - beat.time) / beat.length, 0), 1) % 1 : 0;
  const beatPulse = (1 - beatPhase) ** 4;
  const surfaceVars = { "--pulse": beatPulse.toFixed(3), "--t": now.toFixed(3) } as React.CSSProperties;

  return (
    <div className="relative flex flex-1 flex-col gap-3" data-section={sectionIndex} style={surfaceVars}>
      <div className="flex gap-1.5" aria-label={`구간 ${sectionIndex + 1}/${game.chart.sections.length}`}>
        {game.chart.sections.map((s, i) => (
          <span
            key={s.instrument}
            className="neon-progress h-1.5 flex-1"
            data-state={i < sectionIndex ? "done" : i === sectionIndex ? "now" : "next"}
          />
        ))}
      </div>

      <div className="flex items-start gap-3">
        <div>
          <div className="text-xs text-muted-foreground" data-testid="section-label">
            구간 {sectionIndex + 1} · {instrumentLabel(section.instrument)} · 난이도 {heat + 1}
          </div>
          <div className="neon-display mt-1 text-[30px] leading-none tabular-nums" data-testid="score">
            {game.score.toLocaleString("ko-KR")}
          </div>
        </div>
        <div className="ml-auto text-right">
          <div className="text-xs text-muted-foreground">콤보</div>
          <div
            key={game.combo}
            className={cn("neon-display neon-text mt-1 text-[30px] leading-none tabular-nums", game.combo > 0 && "game-bump")}
            data-testid="combo"
          >
            {game.combo}
          </div>
        </div>
        <Button variant="ghost" size="icon" aria-label="일시정지" onClick={pauseGame}>
          <PauseIcon />
        </Button>
      </div>

      <div className="flex gap-2" aria-label={`편성 ${game.stage}단계`}>
        {INSTRUMENTS.map((inst, i) => {
          const on = i < game.stage;
          const mine = inst.id === section.instrument;
          return (
            <div
              key={`${inst.id}-${pulse?.index === i ? pulse.id : 0}`}
              data-on={on}
              data-instrument={inst.id}
              className={cn(
                "neon-inst relative flex flex-1 flex-col items-center gap-0.5 border py-2 text-center text-[13px] font-semibold transition-[opacity,color,box-shadow,border-color] duration-200",
                pulse?.index === i && "game-pulse"
              )}
            >
              {mine && (
                <span className="neon-inst-tag absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 text-[10px] whitespace-nowrap">
                  내 파트
                </span>
              )}
              <InstrumentIcon id={inst.id} className="size-6.5" />
              {inst.label}
            </div>
          );
        })}
      </div>

      <div className="neon-status flex min-h-[22px] items-center justify-center gap-2 text-[13px]" data-danger={danger} data-testid="stage-status">
        {game.stage === 1 ? (
          <>
            <span className={danger ? "font-extrabold text-destructive" : "text-muted-foreground"}>남은 기회</span>
            {Array.from({ length: CHANCES }, (_, i) => (
              <span key={i} className="neon-chance" data-left={i < game.chances} />
            ))}
          </>
        ) : (
          <span className="text-muted-foreground">
            편성 {game.stage}단계
            {game.stage < MAX_STAGE && ` · 다음 악기까지 ${COMBO_PER_STAGE - game.stageCombo}`}
          </span>
        )}
      </div>

      <div
        key={`lane-${shakeId}`}
        ref={laneRef}
        onPointerDown={(e) => {
          e.preventDefault();
          press();
        }}
        className={cn(
          "neon-lane relative min-h-[300px] flex-1 cursor-pointer touch-none overflow-hidden select-none",
          shakeId > 0 && "game-shake"
        )}
        data-danger={danger}
        data-testid="lane"
      >
        <div className="neon-floor pointer-events-none absolute" />
        <div className="neon-sun pointer-events-none absolute" data-on={game.stage >= 2} />
        {INSTRUMENTS.map((inst, i) => (
          <div key={inst.id}>
            <div
              className="neon-eq pointer-events-none absolute"
              data-instrument={inst.id}
              data-on={i < game.stage}
              style={{ left: 14 + i * 20, "--level": "32%" } as React.CSSProperties}
            />
            <div
              className="neon-eq pointer-events-none absolute"
              data-instrument={inst.id}
              data-on={i < game.stage}
              style={{ right: 14 + (2 - i) * 20, "--level": "24%" } as React.CSSProperties}
            />
          </div>
        ))}
        <div className="neon-track absolute inset-y-0 left-1/2 w-22 -translate-x-1/2" />
        {game.chart.notes.map((note) => {
          const status = game.statusOf(note.id);
          if (status === "hit") return null;
          const head = yAt(note.time);
          if (note.kind === "tap") {
            if (head < -40 || head > laneHeight + 40) return null;
            return (
              <div
                key={note.id}
                className={cn("neon-note absolute left-1/2 size-16 -translate-1/2 rounded-full", status === "missed" && "opacity-25")}
                style={{ top: head }}
              />
            );
          }
          if (status === "missed") return null;
          const tail = yAt(note.time + note.duration);
          if (tail > laneHeight || head < -80) return null;
          const holding = status === "holding";
          const top = Math.max(tail, -40);
          const bottom = holding ? ringY : head;
          return (
            <div key={note.id}>
              <div
                className="neon-hold absolute left-1/2 w-10 -translate-x-1/2"
                data-holding={holding}
                style={{ top, height: Math.max(bottom - top, 0) }}
              />
              {!holding && <div className="neon-note absolute left-1/2 size-16 -translate-1/2 rounded-full" style={{ top: head }} />}
              <div className="neon-note absolute left-1/2 size-11 -translate-1/2 rounded-full opacity-90" style={{ top: tail }} />
            </div>
          );
        })}
        <div
          className={cn(
            "neon-ring absolute left-1/2 size-24 -translate-1/2 rounded-full transition-transform duration-75",
            pressed && "scale-90"
          )}
          data-pressed={pressed}
          style={{ top: ringY }}
        />
        {effects.map((fx) => {
          if (fx.kind === "flash-perfect" || fx.kind === "flash-miss") {
            return <div key={fx.id} className={cn("game-flash pointer-events-none absolute inset-0", fx.kind)} />;
          }
          if (fx.kind === "spark") {
            const r = 85;
            return (
              <div
                key={fx.id}
                className="game-spark pointer-events-none absolute left-1/2 size-2.5 rounded-full bg-primary shadow-[0_0_8px_var(--primary)]"
                style={{ top: ringY, "--dx": `${Math.cos(fx.angle ?? 0) * r}px`, "--dy": `${Math.sin(fx.angle ?? 0) * r}px` } as React.CSSProperties}
              />
            );
          }
          return (
            <div
              key={fx.id}
              className={cn(
                "game-ring pointer-events-none absolute left-1/2 size-24 rounded-full",
                fx.kind === "ring-perfect" ? "border-6 border-primary shadow-[0_0_16px_var(--primary)]" : "border-3 border-(--neon-3) opacity-70"
              )}
              style={{ top: ringY }}
            />
          );
        })}
        {judge && (
          <div
            key={judge.id}
            className="game-judge neon-judge pointer-events-none absolute left-1/2 text-[32px] whitespace-nowrap"
            data-judgment={judge.judgment}
            style={{ top: ringY - 84 }}
            data-testid="judgment"
          >
            {judge.judgment.toUpperCase()}
          </div>
        )}
        {toast && (
          <div
            key={toast.id}
            className="game-toast neon-toast pointer-events-none absolute top-[16%] left-1/2 px-3.5 py-1.5 text-sm font-extrabold whitespace-nowrap"
            data-down={toast.down}
          >
            {toast.text}
          </div>
        )}
      </div>

      <button
        type="button"
        aria-label="누르기"
        onPointerDown={(e) => {
          e.preventDefault();
          press();
        }}
        onKeyDown={(e) => e.preventDefault()}
        className="neon-pad grid h-24 w-full flex-none cursor-pointer touch-none place-items-center text-[17px] font-extrabold transition-[transform,background-color,box-shadow] duration-75 select-none"
        data-pressed={pressed}
        data-danger={danger}
      >
        <span>
          누르기
          <small className="mt-0.5 block text-xs font-medium opacity-70">스페이스 · 클릭 · 터치</small>
        </span>
      </button>

      {pause !== null && (
        <div
          role="dialog"
          aria-label="일시정지"
          onPointerDown={(e) => {
            e.preventDefault();
            press();
          }}
          className={cn(
            "absolute inset-0 z-10 flex cursor-pointer touch-none flex-col items-center justify-center gap-2 rounded-2xl select-none",
            // Stay see-through during the countdown so the player can watch the notes come back.
            pause === "paused" ? "bg-background/85 backdrop-blur-sm" : "bg-background/30"
          )}
          data-testid="pause-overlay"
        >
          {pause === "paused" ? (
            <>
              <div className="neon-display neon-text text-3xl">일시정지</div>
              <p className="text-muted-foreground">버튼을 누르면 이어서 연주해요</p>
            </>
          ) : (
            <div key={pause} className="game-bump neon-display neon-text text-7xl tabular-nums">
              {pause}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
