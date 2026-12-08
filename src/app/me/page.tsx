import type { Metadata } from "next";
import { Account } from "@/components/Account";

export const metadata: Metadata = { title: "You" };

export default function MePage() {
  return <Account />;
}
