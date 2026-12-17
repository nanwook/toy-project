import type { InsertOutcome, NewScore, ScoreRow, ScoreStore } from "./scoreboard";

type Failure = "insert" | "read" | null;

export interface MemoryStore extends ScoreStore {
  rows: ScoreRow[];
  /** Make the next calls of this kind fail like a dropped network. */
  failing: Failure;
  /** Hold insert() open until the returned function is called. */
  pauseInserts(): () => void;
  insertCalls: number;
}

/** In-memory stand-in for the Supabase table, with the same uniqueness rule as the database. */
export function createMemoryStore(seed: ScoreRow[] = []): MemoryStore {
  let gate: Promise<void> | null = null;
  let clock = Date.parse("2026-12-17T03:00:00Z");
  const store: MemoryStore = {
    rows: [...seed],
    failing: null,
    insertCalls: 0,
    pauseInserts() {
      let release!: () => void;
      gate = new Promise<void>((resolve) => (release = resolve));
      return () => {
        gate = null;
        release();
      };
    },
    async insert(row: NewScore): Promise<InsertOutcome> {
      store.insertCalls += 1;
      if (gate) await gate;
      if (store.failing === "insert") return { ok: false, kind: "error" };
      if (store.rows.some((r) => r.nickname.toLowerCase() === row.nickname.toLowerCase())) {
        return { ok: false, kind: "duplicate" };
      }
      clock += 1000;
      const createdAt = new Date(clock).toISOString();
      store.rows.push({ ...row, createdAt });
      return { ok: true, createdAt };
    },
    async top(limit) {
      if (store.failing === "read") throw new Error("network");
      return [...store.rows].sort(byRanking).slice(0, limit);
    },
    async countBefore(row) {
      if (store.failing === "read") throw new Error("network");
      return store.rows.filter((r) => byRanking(r, { ...row, nickname: "", rank: "C" }) < 0).length;
    },
    async countAll() {
      if (store.failing === "read") throw new Error("network");
      return store.rows.length;
    },
  };
  return store;
}

function byRanking(a: ScoreRow, b: ScoreRow) {
  return b.score - a.score || b.maxDifficulty - a.maxDifficulty || a.createdAt.localeCompare(b.createdAt);
}
