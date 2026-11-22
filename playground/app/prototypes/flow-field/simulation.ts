// Pure logic: no React, no DOM. Safe to unit test.
import type { FieldParams, Particle } from "./types";

/** Cheap smooth pseudo-noise in [-1, 1]. */
export function fieldAngle(x: number, y: number, t: number, scale: number): number {
  const a = Math.sin(x * scale + t) + Math.cos(y * scale * 1.3 - t * 0.7);
  const b = Math.sin((x + y) * scale * 0.6 + t * 0.4);
  return (a + b) * Math.PI;
}

export function makeParticles(n: number, w: number, h: number): Particle[] {
  return Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h }));
}

export function resizeParticles(list: Particle[], n: number, w: number, h: number): Particle[] {
  if (list.length === n) return list;
  if (list.length > n) return list.slice(0, n);
  return [...list, ...makeParticles(n - list.length, w, h)];
}

/** Advances one particle; returns the previous position so callers can draw a segment. */
export function stepParticle(p: Particle, t: number, w: number, h: number, params: FieldParams) {
  const prev = { x: p.x, y: p.y };
  const angle = fieldAngle(p.x, p.y, t, params.scale);
  p.x += Math.cos(angle) * params.speed;
  p.y += Math.sin(angle) * params.speed;
  const wrapped = p.x < 0 || p.x > w || p.y < 0 || p.y > h;
  if (wrapped) {
    p.x = Math.random() * w;
    p.y = Math.random() * h;
  }
  return { prev, wrapped };
}
