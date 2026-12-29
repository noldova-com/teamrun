/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

export class IconColor {
  public static async expectAsync(icon: Element): Promise<void> {
    (await AppearanceFixture.parkPointerAsync()).remove();
    for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      expect(getComputedStyle(icon).color, `the icon's color in ${mode}`).toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "icon-color"));
    }
  }
}
