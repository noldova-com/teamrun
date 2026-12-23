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
  private static readonly ROW: string = ".nol-virtual-list-row";
  private static readonly JUMP_SHOWN: string = ".nol-virtual-list-jump-shown";

  public static showColumn(): void {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
  }

  public static hideColumn(): void {
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  }

  public static rowOf(element: HTMLElement): HTMLElement {
    const row = element.closest<HTMLElement>(DocsShot.ROW);
    expect(row, "the list row a docs shot frames with its avatar").not.toBeNull();
    return row ?? element;
  }

  public static async stillAsync(isAtEnd: boolean = false): Promise<void> {
    const focused = document.activeElement;
    await commands.teamrunPointerAway();
    await expect.poll(() => document.querySelector(":hover"), { message: "what the pointer is over" }).toBeNull();
    await Promise.all(document.getAnimations().filter(t => !DocsShot.isEndless(t)).map(t => t.finished.catch(() => t)));
    await expect.poll(() => {
      const jump = isAtEnd ? document.querySelector<HTMLElement>(DocsShot.JUMP_SHOWN) : null;
      jump?.click();
      const hasMoved = document.activeElement !== focused;
      if (hasMoved)
        DocsShot.focusAgain(focused);
      document.getAnimations().filter(t => DocsShot.isEndless(t)).forEach(t => t.cancel());
      return [!Object.isNull(jump), hasMoved, document.getAnimations().some(t => t.playState === "running")];
    }, { message: "the list's button to its latest message shows, the focus moved, and something still moves" }).toEqual([false, false, false]);
  }

  public static async takeAsync(name: string, element: HTMLElement, isAtEnd: boolean = false, checkAsync: () => Promise<void> = () => Promise.resolve()): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    const folder = await commands.teamrunDocsShots();
    for (const look of DocsShot.LOOKS) {
      AppearanceFixture.apply(DefaultTheme.theme, look.mode);
      await DocsShot.drawnAsync(look, isAtEnd);
      await checkAsync();
      const shot = Object.isNull(folder)
        ? await page.screenshot({ element, save: false })
        : await page.screenshot({ element, path: `${folder}/${name}${look.suffix}${DocsShot.EXTENSION}` });
      expect(shot.length, `${name} in ${look.mode}`).toBeGreaterThan(0);
    }
  }

  private static focusAgain(focused: Element | null): void {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    if (focused instanceof HTMLElement)
      focused.focus({ preventScroll: true });
  }

  private static isEndless(animation: Animation): boolean {
    return animation.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY;
  }

  private static async drawnAsync(look: DocsLook, isAtEnd: boolean): Promise<void> {
    await expect.poll(() => getComputedStyle(document.documentElement).colorScheme, { message: `the page drawn in ${look.mode}` }).toBe(look.scheme);
    await document.fonts.ready;
    await DocsShot.stillAsync(isAtEnd);
  }
}
