/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { test } from "./fixtures/teamrun-app.fixture.ts";

class BuiltIcons {
  public static readonly APP: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "app");
  public static readonly BRAND: string = path.join(BuiltIcons.APP, "node_modules", "@noldova", "brand", "icons");
  public static readonly ICONS: string = path.join(BuiltIcons.APP, "_build", "icons");
  public static readonly ABOUT: string = path.join(BuiltIcons.APP, "_build", "window", "browser", "about");
  public static readonly MEDIA: string = path.join(BuiltIcons.APP, "_build", "window", "browser", "media");
  public static readonly BRAND_TRAY: string = path.join(BuiltIcons.BRAND, "tray", "teamrun");

  public static isSame(file: string, brandFile: string): boolean {
    return Buffer.compare(readFileSync(file), readFileSync(brandFile)) === 0;
  }
}

test.describe("the built app's icons", () => {
  test("are the brand package's TeamRun icons byte for byte: the window and program icons at both sizes, the dock icon, the About logo, the empty chat mark and each tray icon", () => {
    const icons = new Map([
      ["icon-dark.ico", "teamrun.ico"],
      ["icon-dark-512.png", "teamrun-512.png"],
      ["icon-dark-128.png", "teamrun-128.png"],
      ["icon-dock-512.png", "teamrun-dock-512.png"]
    ]);
    const glyph = "teamrun-glyph-on-light.svg";
    const tray = readdirSync(BuiltIcons.BRAND_TRAY).sort();

    for (const [file, brandFile] of icons)
      expect(BuiltIcons.isSame(path.join(BuiltIcons.ICONS, file), path.join(BuiltIcons.BRAND, brandFile)), file).toBe(true);
    expect(BuiltIcons.isSame(path.join(BuiltIcons.ABOUT, "icon-dark-512.png"), path.join(BuiltIcons.BRAND, "teamrun-512.png"))).toBe(true);
    expect(BuiltIcons.isSame(path.join(BuiltIcons.MEDIA, glyph), path.join(BuiltIcons.BRAND, glyph)), glyph).toBe(true);
    expect(readdirSync(path.join(BuiltIcons.ICONS, "tray")).sort()).toEqual(tray);
    expect(tray).toHaveLength(20);
    for (const file of tray)
      expect(BuiltIcons.isSame(path.join(BuiltIcons.ICONS, "tray", file), path.join(BuiltIcons.BRAND_TRAY, file)), file).toBe(true);
  });
});
