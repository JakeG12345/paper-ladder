import "server-only";

export type ArxivPaper = {
  id: string; // without version, e.g. "2605.18991"
  url: string;
  title: string;
  authors: string[];
  abstract: string;
  comment: string | null; // author note, often names the venue
};

const NEW_ID = /(\d{4}\.\d{4,5})(v\d+)?/;
const OLD_ID = /([a-z-]+(?:\.[A-Z]{2})?\/\d{7})(v\d+)?/;

// Accepts an arXiv URL (abs, pdf, html) or a bare identifier.
export function parseArxivId(input: string): string | null {
  const text = input.trim();
  const isUrl = /^https?:\/\//i.test(text);
  if (isUrl) {
    let host: string;
    try {
      host = new URL(text).hostname.toLowerCase();
    } catch {
      return null;
    }
    if (host !== "arxiv.org" && !host.endsWith(".arxiv.org")) return null;
  }
  const match = text.match(NEW_ID) ?? text.match(OLD_ID);
  return match ? match[1] : null;
}

function decodeXml(text: string) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(xml: string, name: string): string | null {
  const match = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return match ? decodeXml(match[1]) : null;
}

export async function fetchArxivPaper(id: string): Promise<ArxivPaper> {
  const response = await fetch(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`arXiv returned ${response.status} for ${id}.`);
  const xml = await response.text();
  const entry = xml.match(/<entry>([\s\S]*?)<\/entry>/)?.[1];
  const title = entry && tag(entry, "title");
  const abstract = entry && tag(entry, "summary");
  if (!entry || !title || !abstract) throw new Error(`arXiv has no paper with id ${id}.`);
  const authors = [...entry.matchAll(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/g)].map((m) =>
    decodeXml(m[1]),
  );
  return {
    id,
    url: `https://arxiv.org/abs/${id}`,
    title,
    authors,
    abstract,
    comment: tag(entry, "arxiv:comment"),
  };
}

const MAX_PDF_BYTES = 20 * 1024 * 1024;

export async function fetchArxivPdf(id: string): Promise<Buffer> {
  const response = await fetch(`https://arxiv.org/pdf/${id}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`arXiv returned ${response.status} for the PDF of ${id}.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error(`arXiv did not return a PDF for ${id}.`);
  if (bytes.length > MAX_PDF_BYTES) throw new Error("That PDF is larger than 20 MB.");
  return bytes;
}
