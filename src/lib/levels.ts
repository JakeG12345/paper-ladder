// The ladder: five rewritten reading levels plus the source text.
export const LEVELS = [
  { id: "age5", label: "Age 5", short: "5", person: "Brand new to this", color: "#e8590c" },
  { id: "age15", label: "Age 15", short: "15", person: "Student", color: "#d6336c" },
  { id: "age25", label: "Age 25", short: "25", person: "Curious adult", color: "#9c36b5" },
  { id: "swe", label: "Software engineer", short: "SWE", person: "Software engineer", color: "#3b5bdb" },
  { id: "ml", label: "Some ML", short: "ML", person: "ML practitioner", color: "#0c8599" },
  { id: "original", label: "Original", short: "Orig", person: "ML researcher", color: "#2b8a3e" },
] as const;

export type LevelId = (typeof LEVELS)[number]["id"];
export type LevelText = Record<LevelId, string>;

export const LEVEL_IDS = LEVELS.map((l) => l.id) as LevelId[];
export const DEFAULT_LEVEL: LevelId = "age25";

export function isLevel(value: unknown): value is LevelId {
  return typeof value === "string" && (LEVEL_IDS as string[]).includes(value);
}

export function levelInfo(id: LevelId) {
  return LEVELS.find((l) => l.id === id)!;
}
