"use client";

import { LEVELS, type LevelId } from "@/lib/levels";

// The six-rung level picker used for papers and for term definitions.
export function LevelLadder({
  value,
  onChange,
  label,
}: {
  value: LevelId;
  onChange: (level: LevelId) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {LEVELS.map((level) => {
        const active = level.id === value;
        return (
          <button
            key={level.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={level.label}
            onClick={() => onChange(level.id)}
            style={active ? { background: level.color, borderColor: level.color } : undefined}
            className={`h-11 min-w-0 flex-1 rounded-lg border text-sm font-semibold transition-colors ${
              active ? "text-white" : "border-line bg-card text-muted"
            }`}
          >
            {level.short}
          </button>
        );
      })}
    </div>
  );
}

export function LevelBadge({ level }: { level: LevelId }) {
  const info = LEVELS.find((l) => l.id === level)!;
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
      style={{ background: info.color }}
    >
      {info.person}
    </span>
  );
}
