import type { InstrumentId } from "@/lib/game/chart";

export const INSTRUMENTS: Array<{ id: InstrumentId; label: string; emoji: string }> = [
  { id: "cello", label: "첼로", emoji: "🎻" },
  { id: "drums", label: "드럼", emoji: "🥁" },
  { id: "violin", label: "바이올린", emoji: "🎶" },
];

export function instrumentLabel(id: InstrumentId) {
  return INSTRUMENTS.find((i) => i.id === id)?.label ?? id;
}
