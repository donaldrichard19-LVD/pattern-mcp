"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { makeParticles, resizeParticles, stepParticle } from "./simulation";
import type { Particle } from "./types";

type Props = { count: number; speed: number; scale: number; trail: number; size: number; mode: string };

export function FlowCanvas(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  const particles = useRef<Particle[]>([]);
  const colorRef = useRef("");
  const sizeRef = useRef({ w: 0, h: 0 });
  const redrawRef = useRef<(() => void) | null>(null);
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    propsRef.current = props;
  });

  // Behavior (stroke color) depends on theme, so read the resolved token color when it changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) colorRef.current = getComputedStyle(canvas).color;
  }, [resolvedTheme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let t = 0;

    const frame = () => {
      const p = propsRef.current;
      const { w, h } = sizeRef.current;
      particles.current = resizeParticles(particles.current, p.count, w, h);
      // Fade existing pixels toward transparent; the colour here is only a mask.
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgb(0 0 0 / ${1 - p.trail})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = colorRef.current;
      ctx.fillStyle = colorRef.current;
      ctx.lineWidth = p.size;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const part of particles.current) {
        const { prev, wrapped } = stepParticle(part, t, w, h, p);
        if (wrapped) continue;
        if (p.mode === "dots") {
          ctx.moveTo(part.x + p.size, part.y);
          ctx.arc(part.x, part.y, p.size, 0, Math.PI * 2);
        } else {
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(part.x, part.y);
        }
      }
      if (p.mode === "dots") ctx.fill();
      else ctx.stroke();
      t += 0.004;
    };

    const clear = () => ctx.clearRect(0, 0, sizeRef.current.w, sizeRef.current.h);

    const renderStatic = () => {
      clear();
      particles.current = makeParticles(propsRef.current.count, sizeRef.current.w, sizeRef.current.h);
      for (let i = 0; i < 150; i++) frame();
    };
    redrawRef.current = () => {
      if (reduce.matches) renderStatic();
    };

    const loop = () => {
      frame();
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      if (reduce.matches) renderStatic();
      else raf = requestAnimationFrame(loop);
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w: rect.width, h: rect.height };
      particles.current = makeParticles(propsRef.current.count, rect.width, rect.height);
      colorRef.current = getComputedStyle(canvas).color;
      start();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    reduce.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(raf);
      redrawRef.current = null;
      observer.disconnect();
      reduce.removeEventListener("change", start);
    };
  }, []);

  // With reduced motion there is no loop, so redraw the static field when parameters change.
  useEffect(() => {
    redrawRef.current?.();
  }, [props]);

  return <canvas ref={canvasRef} className="block h-full w-full text-foreground" aria-label="Flow field animation" role="img" />;
}
