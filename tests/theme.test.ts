import { describe, expect, test } from "bun:test";
import { THEME_IDS } from "../server/lib/types";
import { getTheme, THEMES, type ThemeColors } from "../src/lib/theme";

const channel = (value: number): number => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => channel(parseInt(hex.slice(at, at + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
/** Panels carry up to 12% of their own color on top of the base. */
const tint = (base: string, color: string): string => `#${[1, 3, 5].map((at) => {
  const mix = parseInt(base.slice(at, at + 2), 16) * 0.88 + parseInt(color.slice(at, at + 2), 16) * 0.12;
  return Math.round(mix).toString(16).padStart(2, "0");
}).join("")}`;

const PANELS: (keyof ThemeColors)[] = ["pay", "payAll", "sales", "salesAll", "streak", "link", "alert"];

describe("themes", () => {
  test("every saved name has a theme", () => expect(THEMES.map((theme) => theme.id)).toEqual([...THEME_IDS]));
  test("an unknown or missing name gets the default", () => expect(getTheme(undefined).id).toBe("nebula"));
  for (const { name, colors } of THEMES) {
    test(`${name} is readable`, () => {
      for (const ground of [colors.bg, colors.panel]) {
        for (const ink of [colors.text, colors.mute, colors.link, colors.alert]) expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
      }
      for (const key of PANELS) {
        const ground = tint(colors.panel, colors[key]);
        for (const ink of [colors[key], colors.text, colors.mute]) expect(contrast(ink, ground)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.field, colors.panel)).toBeGreaterThanOrEqual(3);
    });
  }
});
