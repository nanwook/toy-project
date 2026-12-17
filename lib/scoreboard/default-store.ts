import type { ScoreStore } from "./scoreboard";
import { createSupabaseStore } from "./supabase-store";

/** Used when the Supabase settings are missing: every call fails like a dropped network. */
const offlineStore: ScoreStore = {
  insert: async () => ({ ok: false, kind: "error" }),
  top: async () => {
    throw new Error("Supabase is not configured");
  },
  countBefore: async () => {
    throw new Error("Supabase is not configured");
  },
  countAll: async () => {
    throw new Error("Supabase is not configured");
  },
};

// Cached on globalThis so dev hot reloads do not create extra Supabase clients.
const cache = globalThis as { __canonScoreStore?: ScoreStore };

/** The app's scoreboard. Next.js inlines NEXT_PUBLIC_* only for literal `process.env.NAME` reads. */
export function getDefaultStore(): ScoreStore {
  if (!cache.__canonScoreStore) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) {
      console.warn(
        "[scoreboard] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set. " +
          "Copy .env.example to .env.local, fill in the values and restart `next dev`.",
      );
    }
    cache.__canonScoreStore = url && key ? createSupabaseStore(url, key) : offlineStore;
  }
  return cache.__canonScoreStore;
}
