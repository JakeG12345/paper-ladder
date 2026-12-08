import Link from "next/link";
import type { FeedCard } from "@/lib/types";

// Soft tints cycled across cards so each swipe feels like a new page.
const TINTS = ["#e8590c", "#3b5bdb", "#2b8a3e", "#9c36b5", "#0c8599", "#d6336c"];

function authorLine(authors: string[]) {
  if (authors.length === 0) return null;
  if (authors.length <= 2) return authors.join(" and ");
  return `${authors[0]} and ${authors.length - 1} others`;
}

export function Feed({ cards }: { cards: FeedCard[] }) {
  return (
    <div className="feed">
      {cards.map((card, index) => {
        const tint = TINTS[index % TINTS.length];
        return (
          <Link
            key={card.id}
            href={`/paper/${card.id}`}
            className="relative flex flex-col justify-between px-6 pb-6 pt-[max(1.5rem,env(safe-area-inset-top))]"
            style={{ background: `linear-gradient(160deg, color-mix(in srgb, ${tint} 14%, var(--paper)), var(--paper) 70%)` }}
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
              <span style={{ color: tint }}>{card.venue ?? (card.source === "photo" ? "Poster" : "Paper")}</span>
              <span>
                {index + 1} / {cards.length}
              </span>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Most interesting finding</p>
              <p className="mt-2 font-serif text-[1.7rem] font-semibold leading-[1.2] text-balance">{card.hook}</p>
            </div>

            <div>
              <h2 className="line-clamp-3 text-base font-semibold leading-snug">{card.title}</h2>
              {authorLine(card.authors) && <p className="mt-1 truncate text-sm text-muted">{authorLine(card.authors)}</p>}
              <div className="mt-4 flex items-center justify-between">
                <span className="text-sm text-muted">
                  {card.comment_count === 0
                    ? "No comments yet"
                    : `${card.comment_count} comment${card.comment_count === 1 ? "" : "s"}`}
                </span>
                <span className="inline-flex h-11 items-center rounded-full px-4 text-sm font-semibold text-white" style={{ background: tint }}>
                  Read at your level
                </span>
              </div>
              {index < cards.length - 1 && <p className="mt-3 text-center text-xs text-muted">Swipe up for the next paper</p>}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
