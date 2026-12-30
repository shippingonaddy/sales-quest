// ─── Themes ───────────────────────────────────────────────────────────────────
// Nebula is the original look. Three are open from the start; the rest unlock
// with levels. tests/theme.test.ts checks that every one stays readable.

import type { ThemeId } from "../types";

export interface ThemeColors {
  bg: string; glowA: string; glowB: string; star: string;
  panel: string; text: string; mute: string; line: string; field: string;
  /** Filled buttons and the XP bar, and the text on top of them. */
  accent: string; onAccent: string;
  link: string; alert: string;
  /** One color per panel. The words carry the meaning; color is a second cue. */
  pay: string; payAll: string; sales: string; salesAll: string; streak: string;
}

export interface Theme { id: ThemeId; name: string; level: number; scheme: "dark" | "light"; colors: ThemeColors; }

export const THEMES: Theme[] = [
  { id: "nebula", name: "Nebula", level: 1, scheme: "dark", colors: {
    bg: "#07040f", glowA: "#35107a", glowB: "#560f5a", star: "#cfd6ff",
    panel: "#120b22", text: "#f5f2ff", mute: "#afa5ca", line: "#322358", field: "#7d6dab",
    accent: "#8a2bf2", onAccent: "#ffffff", link: "#c8a4ff", alert: "#ff8ca0",
    pay: "#22e6f5", payAll: "#ff72e9", sales: "#b99dff", salesAll: "#4fe3a5", streak: "#ff9d52",
  } },
  { id: "calm", name: "Calm", level: 1, scheme: "dark", colors: {
    bg: "#10141c", glowA: "#10141c", glowB: "#10141c", star: "transparent",
    panel: "#191f2b", text: "#e9edf4", mute: "#a6b0c0", line: "#2f3848", field: "#74829a",
    accent: "#8fb0ee", onAccent: "#0d1320", link: "#a9c3f5", alert: "#f2a3ad",
    pay: "#9cc8e4", payAll: "#c3bce8", sales: "#b0c1ee", salesAll: "#a5d1bd", streak: "#e6c096",
  } },
  { id: "daylight", name: "Daylight", level: 1, scheme: "light", colors: {
    bg: "#eceef8", glowA: "#dcd3f7", glowB: "#f3d9ee", star: "#a995dd",
    panel: "#ffffff", text: "#1a1530", mute: "#575170", line: "#d3cfe4", field: "#817b9b",
    accent: "#7414e0", onAccent: "#ffffff", link: "#6711c9", alert: "#b3163b",
    pay: "#00667a", payAll: "#9c1487", sales: "#5a3dc4", salesAll: "#0b6a45", streak: "#a84400",
  } },
  { id: "ember", name: "Ember", level: 3, scheme: "dark", colors: {
    bg: "#120705", glowA: "#6b1d08", glowB: "#5a2c05", star: "#ffd9b8",
    panel: "#20100b", text: "#fff2ea", mute: "#cba899", line: "#4a261a", field: "#976e5e",
    accent: "#f2602a", onAccent: "#1c0803", link: "#ffa27a", alert: "#ff9fae",
    pay: "#ffc44d", payAll: "#ff9490", sales: "#ffb184", salesAll: "#f0d48c", streak: "#ff8350",
  } },
  { id: "cash", name: "Cash", level: 5, scheme: "dark", colors: {
    bg: "#03110c", glowA: "#0a4a32", glowB: "#2c4207", star: "#c8ffe4",
    panel: "#082019", text: "#ecfff6", mute: "#97c1af", line: "#17473a", field: "#58927c",
    accent: "#1bc780", onAccent: "#02140c", link: "#63ecad", alert: "#ff9fa9",
    pay: "#61f2b3", payAll: "#f2d16b", sales: "#90e4d4", salesAll: "#bbee80", streak: "#ffb45c",
  } },
  { id: "arcade", name: "Arcade", level: 7, scheme: "dark", colors: {
    bg: "#080a28", glowA: "#5c0c5e", glowB: "#0b3f78", star: "#9ff3ff",
    panel: "#11143c", text: "#f5f6ff", mute: "#aeb3e4", line: "#2e3484", field: "#7078cc",
    accent: "#ff3da2", onAccent: "#1d0011", link: "#ff93cd", alert: "#ffa1ad",
    pay: "#3df5ff", payAll: "#ff85d5", sales: "#aeaaff", salesAll: "#7dffb0", streak: "#ffc83d",
  } },
  { id: "gold", name: "Gold", level: 10, scheme: "dark", colors: {
    bg: "#0a0906", glowA: "#3d2d08", glowB: "#241c0a", star: "#ffe9ad",
    panel: "#16130c", text: "#fcf6e8", mute: "#bbaf92", line: "#3d3422", field: "#8a7d5d",
    accent: "#e2b33c", onAccent: "#171003", link: "#f4d170", alert: "#ff9f9f",
    pay: "#ffd866", payAll: "#f2e4ba", sales: "#eac67f", salesAll: "#dad5a4", streak: "#ffa54d",
  } },
];

export const DEFAULT_THEME: ThemeId = "nebula";
export const getTheme = (id: ThemeId | undefined): Theme => THEMES.find((theme) => theme.id === id) ?? THEMES[0]!;

/** Glow suits a dark room. It is off in daylight and in Calm. */
const haloFor = ({ scheme, colors }: Theme): string => (scheme === "light" || colors.star === "transparent" ? "0%" : "22%");

export const themeVars = (theme: Theme): Record<string, string> => ({
  "--halo": haloFor(theme),
  ...Object.fromEntries(Object.entries(theme.colors).map(([name, value]) => [`--${name}`, value])),
});

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.style.colorScheme = theme.scheme;
  Object.entries(themeVars(theme)).forEach(([name, value]) => root.style.setProperty(name, value));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.colors.bg);
}
