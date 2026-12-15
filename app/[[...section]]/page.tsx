import { notFound } from "next/navigation";
import { Landing } from "../../components/landing";
import { Workspace } from "../../components/workspace";

const sections = ["dashboard", "library", "practice", "exam", "flashcards", "tutor", "progress", "settings", "demo"] as const;
export type Section = (typeof sections)[number];
export default async function Page({params}: {params: Promise<{section?: string[]}>}) {
  const path = (await params).section ?? [];
  if (!path.length) return <Landing />;
  if (path.length !== 1 || !sections.includes(path[0] as Section)) notFound();
  return <Workspace section={path[0] as Section} />;
}
