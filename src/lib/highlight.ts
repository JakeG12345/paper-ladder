// Splits text into plain runs and term matches so terms can be made tappable.

export type Highlightable = { id: string; term: string; aliases: string[] };
export type Segment = { text: string; termId?: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function buildMatcher(terms: Highlightable[]) {
  const byForm = new Map<string, string>();
  for (const t of terms) {
    for (const form of [t.term, ...t.aliases]) {
      const key = form.trim().toLowerCase();
      // Skip forms too short to match safely (single letters, etc).
      if (key.length >= 2 && !byForm.has(key)) byForm.set(key, t.id);
    }
  }
  if (byForm.size === 0) return null;
  // Longest first so "attention head" wins over "attention".
  const forms = [...byForm.keys()].sort((a, b) => b.length - a.length).map(escape);
  // Whole words only, allowing a plural ending.
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${forms.join("|")})(s|es)?(?![\\p{L}\\p{N}])`, "giu");
  return { pattern, byForm };
}

export function segment(text: string, matcher: ReturnType<typeof buildMatcher>): Segment[] {
  if (!matcher) return [{ text }];
  const out: Segment[] = [];
  let last = 0;
  for (const match of text.matchAll(matcher.pattern)) {
    const start = match.index;
    if (start > last) out.push({ text: text.slice(last, start) });
    out.push({ text: match[0], termId: matcher.byForm.get(match[1].toLowerCase()) });
    last = start + match[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
