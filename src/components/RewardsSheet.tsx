import type { BadgeState, Progress } from "../lib/progress";
import { THEMES } from "../lib/theme";
import { BadgeIcon } from "./BadgeIcon";
import { LevelBadge, XpBar } from "./LevelPanel";
import { Sheet } from "./Sheet";

/** The badge you are closest to, by share of the way there. */
const closest = (badges: BadgeState[]): BadgeState | undefined =>
  badges.filter((badge) => !badge.earned).sort((a, b) => b.have / b.goal - a.have / a.goal)[0];

const GOALS: Record<BadgeState["kind"], (badge: BadgeState) => string> = {
  sales: (badge) => `${badge.have} of ${badge.goal} sales`,
  streak: (badge) => `Best run ${badge.have} of ${badge.goal} days`,
  month: (badge) => `Best month ${badge.have} of ${badge.goal} sales`,
};

export function RewardsSheet({ progress, onClose, onThemes }: { progress: Progress; onClose: () => void; onThemes: () => void }): JSX.Element {
  const next = closest(progress.badges);
  return (
    <Sheet title="Rewards" onClose={onClose}>
      <div className="stack">
        <div className="rank">
          <LevelBadge level={progress.level} />
          <div className="level-body">
            <span className="level-top"><strong>{progress.title}</strong><span className="figure">{progress.xp.toLocaleString("en-US")} XP</span></span>
            <XpBar progress={progress} />
            <span className="level-next">{progress.size - progress.into} XP to level {progress.level + 1}</span>
          </div>
        </div>

        {next && (
          <div className="panel next-badge" data-tone="link">
            <BadgeIcon badge={{ ...next, earned: true }} />
            <span><span className="mute">Closest badge</span><strong>{next.name}</strong><span>{GOALS[next.kind](next)}, worth {next.xp} XP</span></span>
          </div>
        )}

        <h3>Badges, {progress.badges.filter((badge) => badge.earned).length} of {progress.badges.length}</h3>
        <ul className="medals">
          {progress.badges.map((badge) => (
            <li key={badge.id}>
              <BadgeIcon badge={badge} />
              <strong>{badge.name}</strong>
              <span className="mute">{badge.earned ? `+${badge.xp} XP earned` : `${badge.have} of ${badge.goal}`}</span>
            </li>
          ))}
        </ul>

        <button type="button" className="button wide" onClick={onThemes}>Themes, {progress.themes.length} of {THEMES.length} open</button>

        <div className="section">
          <h3>How you earn XP</h3>
          <p>A full deal is 50 and a split is 25. Every day you add to a streak is 25 more. XP is yours to keep, even when a streak ends.</p>
          <p>Sundays and Wednesdays are rest days, and one missed day a week is forgiven.</p>
        </div>
      </div>
    </Sheet>
  );
}
