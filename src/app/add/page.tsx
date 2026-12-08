import type { Metadata } from "next";
import { AddPaper } from "@/components/AddPaper";

export const metadata: Metadata = { title: "Add a paper" };

export default function AddPage() {
  return <AddPaper />;
}
