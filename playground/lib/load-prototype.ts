import type { ComponentType } from "react";
import { isValidSlug } from "@/lib/prototypes";

/** Loads a prototype's page component so /p/<slug> renders the same UI as /prototypes/<slug>. */
export async function loadPrototype(slug: string): Promise<ComponentType | null> {
  if (!isValidSlug(slug)) return null;
  try {
    const mod = (await import(`@/app/prototypes/${slug}/page`)) as { default?: ComponentType };
    return mod.default ?? null;
  } catch {
    return null;
  }
}
