import { createClient } from "@supabase/supabase-js";

import type { Rank } from "@/lib/game/game";

import type { ScoreRow, ScoreStore } from "./scoreboard";

const TABLE = "scores";
const UNIQUE_VIOLATION = "23505";

interface DbRow {
  nickname: string;
  score: number;
  rank: Rank;
  max_difficulty: number;
  created_at: string;
}

/** Scoreboard records in the Supabase `scores` table (see supabase/migrations). */
export function createSupabaseStore(url: string, publishableKey: string): ScoreStore {
  const db = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });

  return {
    async insert(row) {
      const { data, error } = await db
        .from(TABLE)
        .insert({ nickname: row.nickname, score: row.score, rank: row.rank, max_difficulty: row.maxDifficulty })
        .select("created_at")
        .single();
      if (error) return { ok: false, kind: error.code === UNIQUE_VIOLATION ? "duplicate" : "error" };
      return { ok: true, createdAt: data.created_at };
    },

    async top(limit) {
      const { data, error } = await db
        .from(TABLE)
        .select("nickname, score, rank, max_difficulty, created_at")
        .order("score", { ascending: false })
        .order("max_difficulty", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(limit)
        .overrideTypes<DbRow[], { merge: false }>();
      if (error) throw error;
      return data.map(toScoreRow);
    },

    async countBefore({ score, maxDifficulty, createdAt }) {
      const count = () => db.from(TABLE).select("*", { count: "exact", head: true });
      const [higher, harder, earlier] = await Promise.all([
        count().gt("score", score),
        count().eq("score", score).gt("max_difficulty", maxDifficulty),
        count().eq("score", score).eq("max_difficulty", maxDifficulty).lt("created_at", createdAt),
      ]);
      if (higher.error) throw higher.error;
      if (harder.error) throw harder.error;
      if (earlier.error) throw earlier.error;
      return (higher.count ?? 0) + (harder.count ?? 0) + (earlier.count ?? 0);
    },

    async countAll() {
      const { count, error } = await db.from(TABLE).select("*", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  };
}

function toScoreRow(row: DbRow): ScoreRow {
  return { nickname: row.nickname, score: row.score, rank: row.rank, maxDifficulty: row.max_difficulty, createdAt: row.created_at };
}
