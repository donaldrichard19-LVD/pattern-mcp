import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PrototypesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Link
        href="/"
        aria-label="Back to gallery"
        className="fixed left-2 top-2 z-40 flex size-11 items-center justify-center rounded-full border border-border bg-background/80 text-foreground backdrop-blur"
      >
        <ArrowLeft className="size-4" />
      </Link>
      {children}
    </>
  );
}
