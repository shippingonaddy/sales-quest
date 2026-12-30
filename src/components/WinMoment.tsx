import { useEffect, useRef } from "react";
import { formatMoney } from "../lib/format";
import type { Win } from "../lib/progress";
import { getTheme } from "../lib/theme";
import type { ThemeId } from "../types";
import { BadgeIcon } from "./BadgeIcon";
import { LevelBadge } from "./LevelPanel";

const FLASH_MS = 3200;

interface MomentProps { win: Win; onClose: () => void; onUseTheme: (theme: ThemeId) => void; }

/** A sale with no gross yet has no known pay, so it never celebrates $0. */
const payText = (win: Win): string => (win.pay > 0 ? `+${formatMoney(win.pay)}` : "Sold");

/** An ordinary sale: shows the reward, then gets out of the way by itself. */
function Flash({ win, onClose }: Pick<MomentProps, "win" | "onClose">): JSX.Element {
  useEffect(() => {
    const timer = setTimeout(onClose, FLASH_MS);
    return () => clearTimeout(timer);
  }, [onClose]);
  return (
    <div className="flash panel" data-tone="pay">
      <span className="figure">{payText(win)}</span>
      <span>+{win.xp} XP{win.streak > 1 && `, ${win.streak} days in a row`}</span>
    </div>
  );
}

/** A level or a badge is worth stopping for. */
function Milestone({ win, onClose, onUseTheme }: MomentProps): JSX.Element {
  const ref = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // Not the theme button, so a stray Enter never changes anything.
    next.current?.focus();
    return () => dialog?.close();
  }, []);
  const theme = win.themes[0];
  return (
    <dialog ref={ref} className="milestone" aria-labelledby="milestone-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      {win.levelUp ? <LevelBadge level={win.levelUp.level} /> : win.badges[0] && <BadgeIcon badge={win.badges[0]} />}
      <h2 id="milestone-title">{win.levelUp ? `Level ${win.levelUp.level}: ${win.levelUp.title}` : win.badges[0]?.name}</h2>
      <p className="figure milestone-pay">{payText(win)} <span>+{win.xp} XP</span></p>
      {win.levelUp && win.badges.length > 0 && <p>New badge: {win.badges.map((badge) => badge.name).join(", ")}</p>}
      {theme && <button type="button" className="button wide" onClick={() => onUseTheme(theme)}>Use the new {getTheme(theme).name} theme</button>}
      <button ref={next} type="button" className="button solid wide" onClick={onClose}>Keep going</button>
    </dialog>
  );
}

/** Always on the page, so screen readers are already listening when a win lands.
    `count` rises with each win, so two quick ones each get their full moment. */
export function WinMoment({ win, count, ...rest }: Omit<MomentProps, "win"> & { win: Win | null; count: number }): JSX.Element {
  const isBig = win !== null && (win.levelUp !== null || win.badges.length > 0);
  return (
    <>
      <div role="status">{win && !isBig && <Flash key={count} win={win} onClose={rest.onClose} />}</div>
      {win && isBig && <Milestone win={win} {...rest} />}
    </>
  );
}
