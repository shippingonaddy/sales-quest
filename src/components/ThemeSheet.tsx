import type { CSSProperties } from "react";
import { Check, Lock } from "lucide-react";
import type { ThemeId } from "../types";
import { THEMES, themeVars } from "../lib/theme";
import { FormError } from "./Fields";
import { Sheet } from "./Sheet";

interface ThemeSheetProps {
  open: ThemeId[];
  saved: ThemeId;
  shown: ThemeId;
  error: string | null;
  onPick: (theme: ThemeId, isOpen: boolean) => void;
  onClose: () => void;
}

/** Tapping an open theme saves it. Tapping a locked one shows it until you leave. */
export function ThemeSheet({ open, saved, shown, error, onPick, onClose }: ThemeSheetProps): JSX.Element {
  const locked = THEMES.find((theme) => theme.id === shown && theme.id !== saved && !open.includes(theme.id));
  return (
    <Sheet title="Themes" onClose={onClose}>
      <div className="stack">
        <ul className="themes">
          {THEMES.map((theme) => {
            const isOpen = open.includes(theme.id);
            return (
              <li key={theme.id}>
                <button type="button" className="theme" aria-pressed={shown === theme.id} style={themeVars(theme) as CSSProperties} onClick={() => onPick(theme.id, isOpen)}>
                  <span className="theme-art" aria-hidden="true"><i data-tone="pay" /><i data-tone="sales" /><i data-tone="streak" /><b /></span>
                  <span className="theme-name">
                    <strong>{theme.name}</strong>
                    {!isOpen && <span className="mute"><Lock size={14} aria-hidden="true" /> Level {theme.level}</span>}
                    {saved === theme.id && <Check size={18} aria-label="In use" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mute" role="status">
          {locked ? `You’re trying on ${locked.name}. It’s yours at level ${locked.level}.` : "Calm turns off the stars and the glow, for days when less is better."}
        </p>
        {error && <FormError>{error}</FormError>}
      </div>
    </Sheet>
  );
}
