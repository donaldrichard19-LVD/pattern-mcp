"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { defaultsOf, randomize as randomizeValues, sanitize, type Schema, type Values } from "./schema";

/**
 * State + persistence for a control schema.
 * Loads from localStorage on mount (never during server render); keys are namespaced per prototype.
 */
export function useControls<S extends Schema>(prototypeSlug: string, schema: S) {
  const storageKey = `playground:${prototypeSlug}:controls`;
  const [values, setValues] = useState<Values<S>>(() => defaultsOf(schema));
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setValues(sanitize(schema, JSON.parse(raw)));
    } catch {
      /* storage unavailable or corrupt: keep defaults */
    }
    loaded.current = true;
  }, [storageKey, schema]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(values));
    } catch {
      /* ignore */
    }
  }, [storageKey, values]);

  const set = useCallback(<K extends keyof S>(key: K, value: Values<S>[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
  }, []);
  const reset = useCallback(() => setValues(defaultsOf(schema)), [schema]);
  const randomize = useCallback(() => setValues((v) => randomizeValues(schema, v)), [schema]);

  return { values, set, reset, randomize };
}
