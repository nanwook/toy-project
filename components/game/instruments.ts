import type { InstrumentId } from "@/lib/game/chart";

export const INSTRUMENTS: Array<{ id: InstrumentId; label: string }> = [
  { id: "cello", label: "첼로" },
  { id: "drums", label: "드럼" },
  { id: "violin", label: "바이올린" },
];

export function instrumentLabel(id: InstrumentId) {
  return INSTRUMENTS.find((i) => i.id === id)?.label ?? id;
}
