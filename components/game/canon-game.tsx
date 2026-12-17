"use client";

import { useEffect, useState } from "react";

import { CanonAudio } from "@/lib/audio/canon-audio";
import type { GameResult } from "@/lib/game/game";
import { getDefaultStore } from "@/lib/scoreboard/default-store";
import type { Registration, ScoreStore } from "@/lib/scoreboard/scoreboard";

import { BoardScreen } from "./board-screen";
import { PlayScreen } from "./play-screen";
import { ResultScreen } from "./result-screen";
import { StartScreen } from "./start-screen";

type Screen =
  | { name: "start" }
  | { name: "play"; round: number }
  | { name: "result"; result: GameResult; round: number }
  /** `back` is where the scoreboard was opened from, so "←" returns there unchanged. */
  | { name: "board"; back: Screen };

const TOTAL_SECTIONS = 3;

function nextRound(screen: Screen): number {
  if (screen.name === "board") return nextRound(screen.back);
  return "round" in screen ? screen.round + 1 : 0;
}

interface Props {
  /** Where scoreboard records live; defaults to the Supabase table. */
  store?: ScoreStore;
  /** Test-only: start on another screen. Skips the audio unlock that play() performs. */
  initialScreen?: Screen;
}

export function CanonGame({ store, initialScreen }: Props) {
  const [screen, setScreen] = useState<Screen>(initialScreen ?? { name: "start" });
  const [audio, setAudio] = useState<CanonAudio | null>(null);
  // The player's registered record stays until the next play starts.
  const [registration, setRegistration] = useState<Registration | null>(null);
  const scoreStore = store ?? getDefaultStore();

  useEffect(() => () => audio?.dispose(), [audio]);

  async function play() {
    // Create and unlock the audio inside the click so the browser allows sound from the first note.
    const ready = audio ?? new CanonAudio();
    await ready.unlock();
    setAudio(ready);
    setRegistration(null);
    setScreen((prev) => ({ name: "play", round: nextRound(prev) }));
  }

  const openBoard = () => setScreen((prev) => ({ name: "board", back: prev }));

  return (
    <div className="game-neon flex min-h-dvh flex-1 flex-col">
      <main className="mx-auto flex h-dvh w-full max-w-md flex-col px-4 py-4">
        {screen.name === "start" && <StartScreen onStart={play} onOpenBoard={openBoard} />}
        {screen.name === "play" && audio && (
          <PlayScreen
            key={screen.round}
            audio={audio}
            onFinish={(result) => setScreen({ name: "result", result, round: screen.round })}
          />
        )}
        {screen.name === "result" && (
          <ResultScreen
            result={screen.result}
            totalSections={TOTAL_SECTIONS}
            store={scoreStore}
            registration={registration}
            onRegistered={setRegistration}
            onOpenBoard={openBoard}
            onRetry={play}
            onHome={() => setScreen({ name: "start" })}
          />
        )}
        {screen.name === "board" && (
          <BoardScreen
            store={scoreStore}
            highlightName={registration?.name ?? null}
            onBack={() => setScreen(screen.back)}
            onStart={play}
          />
        )}
      </main>
    </div>
  );
}
