import Link from "next/link";

export default function PaperNotFound() {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-8 text-center">
      <h1 className="font-serif text-2xl font-semibold">That paper isn&apos;t here</h1>
      <p className="mt-2 text-muted">The link may be wrong, or the paper was removed.</p>
      <Link href="/" className="mt-5 inline-flex h-12 items-center rounded-xl bg-accent px-5 font-semibold text-accent-ink">
        Back to the feed
      </Link>
    </div>
  );
}
