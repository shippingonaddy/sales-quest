import { useEffect, useRef } from "react";
import type { Theme } from "../lib/theme";

// The stars hold still while you work. They only move when a sale closes, so
// motion always means something good happened.

const STAR_COUNT = 150;
const WARP_MS = 1500;
const TRAIL = 0.09;
const DEEP = { bright: 0.95, dim: 0.45 };

interface Star { angle: number; distance: number; size: number; alpha: number; }

const STARS: Star[] = Array.from({ length: STAR_COUNT }, () => ({
  angle: Math.random() * Math.PI * 2,
  // The square root spreads them evenly instead of bunching in the middle.
  distance: Math.sqrt(Math.random()),
  size: Math.random() ** 2 * 2 + 0.7,
  alpha: Math.random() * (DEEP.bright - DEEP.dim) + DEEP.dim,
}));

/** progress runs 0 to 1. Stars travel one full lap, so they land where they began. */
function draw(canvas: HTMLCanvasElement, color: string, progress: number): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const reach = Math.hypot(width, height) / 2;
  const travelled = (1 - Math.cos(Math.PI * progress)) / 2;
  const speed = Math.sin(Math.PI * progress);
  const scale = window.devicePixelRatio || 1;
  context.clearRect(0, 0, width, height);
  context.strokeStyle = color;
  context.lineCap = "round";
  for (const star of STARS) {
    const near = (star.distance + travelled) % 1;
    const far = Math.min(1.1, near + TRAIL * speed + 0.0005);
    const [x, y] = [Math.cos(star.angle) * reach, Math.sin(star.angle) * reach];
    context.globalAlpha = star.alpha;
    context.lineWidth = star.size * scale * (1 + speed * 0.6);
    context.beginPath();
    context.moveTo(width / 2 + x * near, height / 2 + y * near);
    context.lineTo(width / 2 + x * far, height / 2 + y * far);
    context.stroke();
  }
}

/** Raise `burst` to send the stars to warp once. */
export function Background({ theme, burst = 0 }: { theme: Theme; burst?: number }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const lastBurst = useRef(burst);
  const { star } = theme.colors;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const fit = (): void => {
      const scale = window.devicePixelRatio || 1;
      canvas.width = Math.round(window.innerWidth * scale);
      canvas.height = Math.round(window.innerHeight * scale);
      draw(canvas, star, 0);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [star]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || burst === lastBurst.current) return;
    lastBurst.current = burst;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let began: number | null = null;
    const step = (now: number): void => {
      began ??= now;
      const progress = Math.min(1, (now - began) / WARP_MS);
      draw(canvas, star, progress === 1 ? 0 : progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); draw(canvas, star, 0); };
  }, [burst, star]);

  return <div className="backdrop" aria-hidden="true"><canvas ref={ref} /></div>;
}
