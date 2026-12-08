"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const TABS = [
  { href: "/", label: "Feed", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/add", label: "Add paper", icon: "M12 5v14M5 12h14" },
  { href: "/me", label: "You", icon: "M12 12a4 4 0 100-8 4 4 0 000 8zm-7 8a7 7 0 0114 0" },
];

// On dynamic routes the pathname is only known at request time, so the bar
// first renders without an active tab and fills it in as the page streams.
export function NavBar() {
  return (
    <Suspense fallback={<NavTabs pathname={null} />}>
      <CurrentNavTabs />
    </Suspense>
  );
}

function CurrentNavTabs() {
  return <NavTabs pathname={usePathname()} />;
}

function NavTabs({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto flex h-[var(--nav-h)] max-w-xl">
        {TABS.map((tab) => {
          const active = pathname !== null && (tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href));
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={tab.icon} />
                </svg>
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
