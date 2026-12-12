/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { commands, page } from "vitest/browser";

declare module "vitest/browser" {
  interface BrowserCommands {
    teamrunDocsShots: () => Promise<string | null>;
  }
}

export class DocsShot {
  public static readonly DARK_SUFFIX: string = "-dark";
  public static readonly EXTENSION: string = ".png";
  private static readonly NAME: RegExp = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
  private static readonly LOOKS: readonly (readonly [ThemeMode, string])[] = [[ThemeMode.Light, String.empty], [ThemeMode.Dark, DocsShot.DARK_SUFFIX]];

  public static async takeAsync(name: string, element: HTMLElement): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    const folder = await commands.teamrunDocsShots();
    for (const [mode, suffix] of DocsShot.LOOKS) {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      await DocsShot.framesAsync();
      const shot = Object.isNull(folder)
        ? await page.screenshot({ element, save: false })
        : await page.screenshot({ element, path: `${folder}/${name}${suffix}${DocsShot.EXTENSION}` });
      expect(shot.length, `${name} in ${mode}`).toBeGreaterThan(0);
    }
  }

  private static framesAsync(): Promise<void> {
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }
}
