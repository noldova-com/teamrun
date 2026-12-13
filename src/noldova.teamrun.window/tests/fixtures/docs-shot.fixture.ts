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

import { DocsLook } from "./docs-look.fixture.js";
import { Resources } from "../../src/resources";

declare module "vitest/browser" {
  interface BrowserCommands {
    teamrunDocsShots: () => Promise<string | null>;
  }
}

export class DocsShot {
  public static readonly DARK_SUFFIX: string = "-dark";
  public static readonly EXTENSION: string = ".png";
  private static readonly NAME: RegExp = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
  private static readonly LOOKS: readonly DocsLook[] = [new DocsLook(ThemeMode.Light, "light", String.empty),
    new DocsLook(ThemeMode.Dark, "dark", DocsShot.DARK_SUFFIX)];
  private static readonly COLUMN_STYLE: string = "nol-teamrun-docs-shot-column";
  private static readonly COLUMN_RULE: string = ".nol-teamrun-column { margin-inline-end: 0 !important; }";
  private static readonly ROW: string = ".nol-virtual-list-row";

  public static showColumn(): void {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    const style = document.createElement("style");
    style.id = DocsShot.COLUMN_STYLE;
    style.textContent = DocsShot.COLUMN_RULE;
    document.head.append(style);
  }

  public static hideColumn(): void {
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
    document.getElementById(DocsShot.COLUMN_STYLE)?.remove();
  }

  public static rowOf(element: HTMLElement): HTMLElement {
    const row = element.closest<HTMLElement>(DocsShot.ROW);
    expect(row, "the list row a docs shot frames with its avatar").not.toBeNull();
    return row ?? element;
  }

  public static async takeAsync(name: string, element: HTMLElement): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    const folder = await commands.teamrunDocsShots();
    for (const look of DocsShot.LOOKS) {
      AppearanceFixture.apply(DefaultTheme.theme, look.mode);
      await DocsShot.drawnAsync(look);
      const shot = Object.isNull(folder)
        ? await page.screenshot({ element, save: false })
        : await page.screenshot({ element, path: `${folder}/${name}${look.suffix}${DocsShot.EXTENSION}` });
      expect(shot.length, `${name} in ${look.mode}`).toBeGreaterThan(0);
    }
  }

  private static async drawnAsync(look: DocsLook): Promise<void> {
    await expect.poll(() => getComputedStyle(document.documentElement).colorScheme, { message: `the page drawn in ${look.mode}` }).toBe(look.scheme);
    await document.fonts.ready;
    await Promise.all(document.getAnimations().filter(t => t instanceof CSSTransition).map(t => t.finished.catch(() => t)));
  }
}
