import { ChevronRight } from "lucide-react";
import type { Progress } from "../lib/progress";
import { THEMES } from "../lib/theme";
import { CountUp } from "./CountUp";

export function LevelBadge({ level }: { level: number }): JSX.Element {
  return (
    <span className="hex">
      <svg viewBox="0 0 52 58" aria-hidden="true"><path d="M26 2 49 15.5v27L26 56 3 42.5v-27z" /></svg>
      <span className="figure"><span className="visually-hidden">Level </span>{level}</span>
    </span>
  );
}

export const XpBar = ({ progress }: { progress: Progress }): JSX.Element => (
  <span className="bar" aria-hidden="true"><span style={{ transform: `scaleX(${progress.into / progress.size})` }} /></span>
);

/** Rank and the next thing to reach. Opens the rewards. */
export function LevelPanel({ progress, onOpen }: { progress: Progress; onOpen: () => void }): JSX.Element {
  const next = progress.level + 1;
  const unlock = THEMES.find((theme) => theme.level === next);
  return (
    <button type="button" className="panel level" data-tone="link" onClick={onOpen}>
      <LevelBadge level={progress.level} />
      <span className="level-body">
        <span className="level-top">
          <strong>{progress.title}</strong>
          <span className="figure"><CountUp value={progress.xp} format={(xp) => `${xp.toLocaleString("en-US")} XP`} /></span>
        </span>
        <XpBar progress={progress} />
        <span className="level-next">
          {progress.size - progress.into} XP to level {next}{unlock && `, opens the ${unlock.name} theme`}
        </span>
      </span>
      <ChevronRight size={20} aria-hidden="true" />
    </button>
  );
}
