import { CalendarCheck, Flame, Lock, Trophy } from "lucide-react";
import type { BadgeState } from "../lib/progress";

const ICONS = { sales: Trophy, streak: Flame, month: CalendarCheck } as const;
const TONES = { sales: "pay", streak: "streak", month: "salesAll" } as const;

export function BadgeIcon({ badge }: { badge: BadgeState }): JSX.Element {
  const Icon = badge.earned ? ICONS[badge.kind] : Lock;
  return <span className="medal" data-tone={TONES[badge.kind]} data-earned={badge.earned}><Icon size={26} aria-hidden="true" /></span>;
}
