// Seeds the feed with NeurIPS 2026 papers by running each arXiv candidate
// through the same pipeline the app uses.
//
//   npm run seed            (reads .env.local)
//
// Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY and ANTHROPIC_API_KEY. Safe to re-run: papers
// already in the database are counted and skipped.
import { readFileSync } from "node:fs";
import { fetchArxivPaper } from "../src/lib/arxiv.ts";
import { ingest } from "../src/lib/ingest.ts";

type SeedFile = { venue: string; target: number; candidates: { arxiv: string; title: string }[] };

const seed: SeedFile = JSON.parse(readFileSync(new URL("../seed/neurips2026.json", import.meta.url), "utf8"));
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Only use a candidate if arXiv itself confirms it: the title matches what we
// expected, and the authors' note says it is a NeurIPS 2026 conference paper.
async function verify(candidate: SeedFile["candidates"][number]): Promise<string | null> {
  const paper = await fetchArxivPaper(candidate.arxiv);
  const expected = normalize(candidate.title);
  if (expected && !normalize(paper.title).includes(expected)) {
    return `title on arXiv is "${paper.title}", expected "${candidate.title}"`;
  }
  const note = paper.comment ?? "";
  // "NeurIPS 2026" must appear as the venue itself, not only as a workshop.
  if (!/neurips\s*2026(?!\s+workshop)/i.test(note)) return `author note does not say NeurIPS 2026: "${note}"`;
  if (/submitted to neurips|under review/i.test(note)) return `author note says it is only submitted: "${note}"`;
  return null;
}

let added = 0;
const skipped: string[] = [];

for (const candidate of seed.candidates) {
  if (added >= seed.target) break;
  const label = `${candidate.arxiv} ${candidate.title}`.trim();
  try {
    const problem = await verify(candidate);
    if (problem) {
      skipped.push(`${label}: ${problem}`);
      console.log(`skip  ${label}\n      ${problem}`);
      continue;
    }
    const result = await ingest({ kind: "arxiv", input: candidate.arxiv }, null, () => {}, { venue: seed.venue });
    added += 1;
    console.log(`${result.existing ? "have " : "added"} ${label}  (${added}/${seed.target})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    skipped.push(`${label}: ${message}`);
    console.log(`fail  ${label}\n      ${message}`);
  }
}

console.log(`\n${added} of ${seed.target} papers are in the feed.`);
if (skipped.length > 0) console.log(`Skipped ${skipped.length}:\n- ${skipped.join("\n- ")}`);
if (added < seed.target) {
  console.log("Not enough candidates passed. Add more arXiv IDs to seed/neurips2026.json and run again.");
  process.exitCode = 1;
}
