"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ControlPanel } from "./control-panel";
import type { Schema, Values } from "./schema";

type Props<S extends Schema> = {
  schema: S;
  values: Values<S>;
  onChange: <K extends keyof S>(key: K, value: Values<S>[K]) => void;
  onReset: () => void;
  onRandomize: () => void;
  /** The subject being tuned. The panel sits beside it on desktop, in a bottom sheet on mobile. */
  children: React.ReactNode;
};

export function ControlsLayout<S extends Schema>({ children, ...panel }: Props<S>) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-4 px-4 pb-24 pt-16 md:flex-row md:items-start md:pb-8">
      <div className="min-w-0 flex-1">{children}</div>

      <aside className="hidden w-72 shrink-0 rounded-xl border border-border bg-card p-4 md:sticky md:top-16 md:block">
        <ControlPanel {...panel} />
      </aside>

      <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center p-3 md:hidden">
        <Sheet>
          <SheetTrigger asChild>
            <Button className="h-11 min-w-11 rounded-full shadow-lg" aria-label="Controls">
              <SlidersHorizontal className="size-4" />
              <span className="hidden sm:inline">Controls</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto p-4">
            <SheetHeader className="p-0 pb-4">
              <SheetTitle>Controls</SheetTitle>
              <SheetDescription className="sr-only">Adjust parameters</SheetDescription>
            </SheetHeader>
            <ControlPanel {...panel} />
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
