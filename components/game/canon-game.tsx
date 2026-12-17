"use client";

import { useEffect, useState } from "react";

import { CanonAudio } from "@/lib/audio/canon-audio";
import type { GameResult } from "@/lib/game/game";

import { PlayScreen } from "./play-screen";
import { ResultScreen } from "./result-screen";
import { StartScreen } from "./start-screen";

type Screen = { name: "start" } | { name: "play"; round: number } | { name: "result"; result: GameResult; round: number };

const TOTAL_SECTIONS = 3;

export function CanonGame() {
  const [screen, setScreen] = useState<Screen>({ name: "start" });
  const [audio, setAudio] = useState<CanonAudio | null>(null);

  useEffect(() => () => audio?.dispose(), [audio]);

  async function play() {
    // Create and unlock the audio inside the click so the browser allows sound from the first note.
    const ready = audio ?? new CanonAudio();
    await ready.unlock();
    setAudio(ready);
    setScreen((prev) => ({ name: "play", round: "round" in prev ? prev.round + 1 : 0 }));
  }

  return (
    <div className="game-neon flex min-h-dvh flex-1 flex-col">
      <main className="mx-auto flex h-dvh w-full max-w-md flex-col px-4 py-4">
        {screen.name === "start" && <StartScreen onStart={play} />}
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
            onRetry={play}
            onHome={() => setScreen({ name: "start" })}
          />
        )}
      </main>
    </div>
  );
}
