// Pure logic (no React): schema types, defaults, clamping, randomizing.
export type NumberControl = {
  type: "number";
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /** Set false to exclude from Randomize (e.g. anything that could hurt performance). */
  randomize?: boolean;
};
export type BooleanControl = { type: "boolean"; label: string; default: boolean; randomize?: boolean };
export type SelectControl = {
  type: "select";
  label: string;
  options: { value: string; label: string }[];
  default: string;
  randomize?: boolean;
};

export type Control = NumberControl | BooleanControl | SelectControl;
export type Schema = Record<string, Control>;

export type Values<S extends Schema> = {
  [K in keyof S]: S[K] extends NumberControl ? number : S[K] extends BooleanControl ? boolean : string;
};

export function defaultsOf<S extends Schema>(schema: S): Values<S> {
  const out: Record<string, unknown> = {};
  for (const [key, c] of Object.entries(schema)) out[key] = c.default;
  return out as Values<S>;
}

function snap(c: NumberControl, v: number): number {
  const clamped = Math.min(c.max, Math.max(c.min, v));
  const steps = Math.round((clamped - c.min) / c.step);
  const decimals = (String(c.step).split(".")[1] ?? "").length;
  return Number((c.min + steps * c.step).toFixed(decimals));
}

/** Merge untrusted stored values over defaults, dropping anything invalid. */
export function sanitize<S extends Schema>(schema: S, stored: unknown): Values<S> {
  const out = defaultsOf(schema) as Record<string, unknown>;
  if (!stored || typeof stored !== "object") return out as Values<S>;
  const src = stored as Record<string, unknown>;
  for (const [key, c] of Object.entries(schema)) {
    const v = src[key];
    if (c.type === "number" && typeof v === "number" && Number.isFinite(v)) out[key] = snap(c, v);
    else if (c.type === "boolean" && typeof v === "boolean") out[key] = v;
    else if (c.type === "select" && typeof v === "string" && c.options.some((o) => o.value === v)) out[key] = v;
  }
  return out as Values<S>;
}

export function randomize<S extends Schema>(schema: S, current: Values<S>, rng: () => number = Math.random): Values<S> {
  const out = { ...current } as Record<string, unknown>;
  for (const [key, c] of Object.entries(schema)) {
    if (c.randomize === false) continue;
    if (c.type === "number") out[key] = snap(c, c.min + rng() * (c.max - c.min));
    else if (c.type === "boolean") out[key] = rng() < 0.5;
    else out[key] = c.options[Math.floor(rng() * c.options.length)].value;
  }
  return out as Values<S>;
}
