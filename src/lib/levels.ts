// ─── Levels ───────────────────────────────────────────────────────────────────
// Each level takes 100 XP more than the last, so the first ones come fast and
// 2,450 XP is level 7, the same as the landing page shows.

const XP_STEP = 100;

const LEVEL_TITLES = [
  "Recruit", "Cadet", "Pilot", "Navigator", "Ranger", "Specialist", "Voyager", "Commander",
  "Captain", "Admiral", "Ace", "Elite", "Veteran", "Legend", "Mythic",
];

export const getLevelTitle = (level: number): string => LEVEL_TITLES[level - 1] ?? "Galactic";

/** Total XP needed to reach a level. */
export const xpToReach = (level: number): number => (XP_STEP * level * (level - 1)) / 2;

export const levelFor = (xp: number): number => Math.floor((1 + Math.sqrt(1 + (8 * xp) / XP_STEP)) / 2);
