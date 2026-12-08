import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/components/AuthProvider";
import { NavBar } from "@/components/NavBar";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Paper Ladder", template: "%s · Paper Ladder" },
  description: "ML research explained at your level, from age 5 to the original paper.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#14120f" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-paper text-ink">
        <AuthProvider>
          <main className="mx-auto max-w-xl pb-[calc(var(--nav-h)+env(safe-area-inset-bottom))]">{children}</main>
          <NavBar />
        </AuthProvider>
      </body>
    </html>
  );
}
