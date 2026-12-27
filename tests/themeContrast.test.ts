import test from "node:test";
import assert from "node:assert/strict";
import { getThemeConfig } from "../src/lib/themeConfig.ts";

/** WCAG 2.x contrast ratio between two #RRGGBB colours. */
function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(n.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

for (const [name, mode] of [["Night", "Night"], ["Day", "Day"]] as const) {
  for (const brand of ["indigo"]) {
    const t = getThemeConfig(mode);
    test(`${name}/${brand}: body and secondary text are readable (WCAG AA 4.5:1) on every surface`, () => {
      for (const surface of [t.cardBgCode, t.secondaryBgCode, t.inputBg]) {
        assert.ok(contrast(t.textColorCode, surface) >= 7, `main text on ${surface}`);
        assert.ok(contrast(t.secondaryTextColorCode, surface) >= 4.5, `secondary text on ${surface}`);
      }
    });
    test(`${name}/${brand}: accent colour is usable for icons, borders and large/bold text (3:1) on cards`, () => {
      assert.ok(contrast(t.accentColor, t.cardBgCode) >= 3, `accent ${t.accentColor} on ${t.cardBgCode}`);
    });
  }
}

test("white text on the accent buttons reaches 4.5:1", () => {
  for (const mode of ["Day", "Night"]) assert.ok(contrast("#FFFFFF", getThemeConfig(mode).accentColor) >= 4.5, mode);
});
