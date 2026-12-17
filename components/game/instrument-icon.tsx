import type { InstrumentId } from "@/lib/game/chart";
import { cn } from "@/lib/utils";

/** Line icons drawn for the game; lucide has no cello or violin. */
export function InstrumentIcon({ id, className }: { id: InstrumentId; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-6", className)}
    >
      {id === "cello" && (
        <>
          <path d="M12 1.5v6M10.5 2.5h3" />
          <path d="M9.6 7.5c-2.3.4-2.9 2.7-1.6 4.2-1.9 1.4-2 4.6-.2 6.2 1.7 1.5 6.7 1.5 8.4 0 1.8-1.6 1.7-4.8-.2-6.2 1.3-1.5.7-3.8-1.6-4.2-1.4-.3-3.4-.3-4.8 0z" />
          <path d="M10 13.2c.3.6.3 1.6 0 2.3M14 13.2c-.3.6-.3 1.6 0 2.3M10.6 17h2.8M12 19.5v3" />
        </>
      )}
      {id === "drums" && (
        <>
          <ellipse cx="12" cy="11" rx="8" ry="3" />
          <path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
          <path d="M6.5 13.6 8 19M12 14v6M17.5 13.6 16 19" />
          <path d="M5 2.5l5 7M19 2.5l-5 7" />
        </>
      )}
      {id === "violin" && (
        <>
          <g transform="rotate(35 12 12)">
            <path d="M12 2v6M10.8 2.6h2.4" />
            <path d="M10.2 8c-1.8.3-2.3 2-1.2 3.2-1.4 1.1-1.5 3.5-.2 4.7 1.3 1.1 5.1 1.1 6.4 0 1.3-1.2 1.2-3.6-.2-4.7 1.1-1.2.6-2.9-1.2-3.2-1.1-.2-2.5-.2-3.6 0z" />
            <path d="M10.6 12.5c.2.5.2 1.2 0 1.7M13.4 12.5c-.2.5-.2 1.2 0 1.7" />
          </g>
          <path d="M3 21 19.5 4.5" />
        </>
      )}
    </svg>
  );
}
