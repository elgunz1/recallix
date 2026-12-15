import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "katex/dist/katex.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Recallix — Learn. Recall. Master.", template: "%s • Recallix" },
  description: "Turn your own learning materials into quizzes, flashcards, and adaptive practice.",
  icons: { icon: "/mark.svg" },
};

export default function Layout({children}: Readonly<{children: React.ReactNode}>) {
  return <html lang="en" suppressHydrationWarning><body>{children}</body></html>;
}
