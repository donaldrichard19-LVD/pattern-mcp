import type { Schema } from "@/components/controls";

export const SLUG = "flow-field";

export const controlSchema = {
  count: { type: "number", label: "Particles", min: 50, max: 1500, step: 50, default: 400 },
  speed: { type: "number", label: "Speed", min: 0.2, max: 4, step: 0.1, default: 1.5 },
  scale: { type: "number", label: "Field scale", min: 0.002, max: 0.02, step: 0.001, default: 0.006 },
  trail: { type: "number", label: "Trail", min: 0, max: 0.95, step: 0.05, default: 0.8 },
  size: { type: "number", label: "Size", min: 0.5, max: 4, step: 0.5, default: 1.5 },
  mode: {
    type: "select",
    label: "Draw",
    default: "lines",
    options: [
      { value: "lines", label: "Lines" },
      { value: "dots", label: "Dots" },
    ],
  },
} as const satisfies Schema;
