import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

const ladder = (what: string) =>
  z.object({
    age5: z.string().describe(`${what} for a five-year-old`),
    age15: z.string().describe(`${what} for a fifteen-year-old`),
    age25: z.string().describe(`${what} for a 25-year-old with no technical background`),
    swe: z.string().describe(`${what} for a software engineer who has never done ML`),
    ml: z.string().describe(`${what} for someone who has taken one ML course`),
  });

const PaperLadder = z.object({
  is_research: z
    .boolean()
    .describe("False if the source is not research (a paper, poster or slide) or is too unreadable to explain"),
  title: z.string().describe("The paper's exact title"),
  authors: z.array(z.string()).describe("Author names in order; empty if not shown"),
  venue: z.string().nullable().describe("Conference or journal and year if the source states it, else null"),
  hook: z
    .string()
    .describe("The single most interesting finding, one or two plain sentences, at most 220 characters"),
  original: z
    .string()
    .describe("The source's own words: the abstract verbatim for a paper, or a faithful transcription of the main text for a poster or slide"),
  versions: ladder("The paper explained"),
  terms: z.array(
    z.object({
      term: z.string().describe("The term exactly as it is written in the texts"),
      aliases: z.array(z.string()).describe("Other surface forms used in the texts, such as the abbreviation or expansion"),
      definitions: ladder("Definition of the term").extend({
        original: z.string().describe("Precise technical definition, as a textbook or the paper would give it"),
      }),
      example: z.string().describe("One short concrete example of the term, tied to this paper where possible"),
    }),
  ),
});

export type PaperLadder = z.infer<typeof PaperLadder>;

const SYSTEM = `You write for Paper Ladder, an app that helps people who are not ML experts understand ML research. Readers are often standing in front of a poster at a conference, reading on a phone.

You are given one piece of research: a paper PDF, or a photo of a poster or slide. Explain it at five levels, pick out its most interesting finding, and define its technical terms.

The five levels are different explanations for different readers, not one summary reworded:
- age5: a curious five-year-old. Three or four short sentences built on one everyday picture. No technical words.
- age15: a bright fifteen-year-old. One or two short paragraphs. What problem this is, what they tried, what happened. Everyday analogies.
- age25: a 25-year-old with no technical background. Two paragraphs. Why it matters, what was done, what was found, with real numbers where they help.
- swe: a software engineer who has never done ML. Two or three paragraphs. Use what they already know (systems, data structures, complexity, testing) and say concretely what the method does.
- ml: someone who has taken one ML course. Three paragraphs: setup and method, key results with numbers, limitations or open questions. Correct terminology.

Every level must be true to the paper: simplify by choosing what to leave out, never by saying something the paper does not support. Do not hype. If the source is a photo and some of it is unreadable, work from what is legible and do not guess the rest. If the source is not research at all, or you cannot read enough of it to explain it, set is_research to false and leave the other fields empty.

Write plain text only: no markdown, no headings, no bullet points. Separate paragraphs with a blank line.

The hook is what a reader would tell a friend about this paper: the most surprising or useful concrete result, stated plainly, not a description of the topic.

Terms: the app highlights every technical term so the reader can tap it for a definition. List every technical term or piece of jargon that appears in the original text or in any of your five versions, spelled the way it appears there, with any other forms used (abbreviation, expansion) as aliases. Include field-specific terms a non-expert would not know; leave out ordinary English. Prefer the 10 to 18 terms that matter most for understanding this paper. Each definition is one or two sentences at that level, and the example is one short concrete case.`;

export type SourceBlock =
  | { kind: "pdf"; base64: string }
  | { kind: "image"; base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };

export class ClaudeDeclinedError extends Error {}

// Sends the source to Claude and returns the validated ladder.
// Streams so long generations do not hit HTTP timeouts; onProgress receives
// the number of characters written so far.
export async function writeLadder(
  source: SourceBlock,
  hint: string | null,
  onProgress?: (chars: number) => void,
): Promise<PaperLadder> {
  const client = new Anthropic();

  const sourceBlock: Anthropic.Beta.BetaContentBlockParam =
    source.kind === "pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: source.base64 } }
      : { type: "image", source: { type: "base64", media_type: source.mediaType, data: source.base64 } };

  const instruction =
    source.kind === "pdf"
      ? "This is the paper. Write its Paper Ladder entry."
      : "This is a photo of a research poster or slide. Read it carefully and write its Paper Ladder entry.";

  const stream = client.beta.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: 32000,
    system: SYSTEM,
    // If a safety classifier declines the request, the API retries it on a
    // fallback model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    // Explanatory rewriting needs little deliberation, and readers are waiting.
    output_config: { effort: "low", format: zodOutputFormat(PaperLadder) },
    messages: [
      {
        role: "user",
        content: [sourceBlock, { type: "text", text: hint ? `${instruction}\n\n${hint}` : instruction }],
      },
    ],
  });

  if (onProgress) {
    let chars = 0;
    stream.on("text", (delta) => {
      chars += delta.length;
      onProgress(chars);
    });
  }

  const message = await stream.finalMessage();

  if (message.stop_reason === "refusal") {
    throw new ClaudeDeclinedError("Claude declined to process this source.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new Error("Claude's response was cut off before it finished.");
  }

  const text = message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  return PaperLadder.parse(JSON.parse(text));
}
