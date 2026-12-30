import { useEffect, useRef, useState } from "react";

const COUNT_MS = 700;

/** Rolls to a new value when it changes. Screen readers only hear the final one. */
export function CountUp({ value, format = String }: { value: number; format?: (value: number) => string }): JSX.Element {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (start === value || isStill) { from.current = value; setShown(value); return; }
    let frame = 0;
    let began: number | null = null;
    const step = (now: number): void => {
      began ??= now;
      const progress = Math.min(1, (now - began) / COUNT_MS);
      const next = progress === 1 ? value : Math.round(start + (value - start) * (1 - (1 - progress) ** 3));
      from.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <><span aria-hidden="true">{format(shown)}</span><span className="visually-hidden">{format(value)}</span></>;
}
