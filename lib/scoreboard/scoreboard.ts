import type { Rank } from "@/lib/game/game";

import { checkNickname } from "./nickname";

export const BOARD_LIMIT = 50;

export interface NewScore {
  nickname: string;
  score: number;
  rank: Rank;
  /** Highest difficulty step reached, 1–15. */
  maxDifficulty: number;
}

export interface ScoreRow extends NewScore {
  createdAt: string;
}

export type InsertOutcome = { ok: true; createdAt: string } | { ok: false; kind: "duplicate" | "error" };

/** Where scoreboard records live. The app uses Supabase; tests use an in-memory copy. */
export interface ScoreStore {
  insert(row: NewScore): Promise<InsertOutcome>;
  /** Best scores first; equal scores put the higher difficulty on top, then the earlier registration. */
  top(limit: number): Promise<ScoreRow[]>;
  /** Rows ranked above a record with this score, difficulty and registration time. */
  countBefore(row: { score: number; maxDifficulty: number; createdAt: string }): Promise<number>;
  countAll(): Promise<number>;
}

export type RegisterResult =
  | { status: "ok"; position: number | null; total: number | null }
  | { status: "duplicate" }
  | { status: "invalid" }
  | { status: "error" };

export async function registerScore(
  store: ScoreStore,
  nickname: string,
  result: { score: number; rank: Rank; maxDifficulty: number },
): Promise<RegisterResult> {
  const checked = checkNickname(nickname);
  if (!checked.ok) return { status: "invalid" };

  const inserted = await store.insert({ nickname: checked.name, ...result });
  if (!inserted.ok) return inserted.kind === "duplicate" ? { status: "duplicate" } : { status: "error" };

  // The record is saved from here on. If only the standing can't be read, a retry would
  // hit "nickname taken", so report success without a position instead of an error.
  try {
    const [before, total] = await Promise.all([
      store.countBefore({ score: result.score, maxDifficulty: result.maxDifficulty, createdAt: inserted.createdAt }),
      store.countAll(),
    ]);
    return { status: "ok", position: before + 1, total };
  } catch {
    return { status: "ok", position: null, total: null };
  }
}

export function loadBoard(store: ScoreStore): Promise<ScoreRow[]> {
  return store.top(BOARD_LIMIT);
}

/** What the player's registered record looks like once the card has finished. */
export interface Registration {
  name: string;
  position: number | null;
  total: number | null;
}
