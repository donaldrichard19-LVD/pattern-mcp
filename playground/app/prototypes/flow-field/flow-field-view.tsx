"use client";

import { ControlsLayout, useControls } from "@/components/controls";
import { controlSchema, SLUG } from "./data";
import { FlowCanvas } from "./flow-canvas";

export function FlowFieldView() {
  const { values, set, reset, randomize } = useControls(SLUG, controlSchema);
  return (
    <ControlsLayout schema={controlSchema} values={values} onChange={set} onReset={reset} onRandomize={randomize}>
      <div className="mx-auto aspect-square max-h-[75dvh] w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-card">
        <FlowCanvas {...values} />
      </div>
    </ControlsLayout>
  );
}
