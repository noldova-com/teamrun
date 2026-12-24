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

import ownSizeShots from "../../../noldova.teamrun.docs/src/own-size-shots.json";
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
  private static readonly FRAME: string = "[style*='zoom']";
  private static readonly SCALE: number = 2;
  private static readonly FULL_WIDTH: number = 1472;
  private static readonly WINDOW_WIDTH: number = 1800;
  private static readonly ROWS: string = ".nol-virtual-list-row, .nol-virtual-list-rows";
  private static readonly PICTURES: string = "img, svg, canvas, input, textarea";
  private static readonly LEAST_SPACE: number = 16;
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
    const { innerWidth, innerHeight } = window;
    const frame = element.closest<HTMLElement>(DocsShot.FRAME) ?? element;
    try {
      if (element.currentCSSZoom !== DocsShot.SCALE) {
        document.body.style.zoom = String(DocsShot.SCALE);
        await page.viewport(innerWidth * DocsShot.SCALE, innerHeight * DocsShot.SCALE);
      }
      expect(element.currentCSSZoom, `${name}'s scale, at which the docs show it`).toBe(DocsShot.SCALE);
      if (!Object.hasOwn(ownSizeShots, name))
        await DocsShot.widenAsync(name, element, frame);
      const bottom = Math.ceil(element.getBoundingClientRect().bottom);
      if (bottom > window.innerHeight)
        await page.viewport(window.innerWidth, bottom);
      for (const look of DocsShot.LOOKS) {
        AppearanceFixture.apply(DefaultTheme.theme, look.mode);
        await DocsShot.drawnAsync(look, isAtEnd);
        await checkAsync();
        const rows = element.matches(DocsShot.ROWS) ? DocsShot.frameRows(element) : null;
        const framed = rows ?? element;
        const shot = Object.isNull(folder)
          ? await page.screenshot({ element: framed, save: false })
          : await page.screenshot({ element: framed, path: `${folder}/${name}${look.suffix}${DocsShot.EXTENSION}` });
        rows?.remove();
        expect(shot.length, `${name} in ${look.mode}`).toBeGreaterThan(0);
      }
    }
    finally {
      document.body.style.zoom = String.empty;
      if (window.innerWidth !== innerWidth || window.innerHeight !== innerHeight)
        await page.viewport(innerWidth, innerHeight);
    }
  }

  private static async widenAsync(name: string, element: HTMLElement, frame: HTMLElement): Promise<void> {
    if (window.innerWidth < DocsShot.WINDOW_WIDTH)
      await page.viewport(DocsShot.WINDOW_WIDTH, window.innerHeight);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await expect.poll(() => {
      const { width } = element.getBoundingClientRect();
      if (Math.round(width) !== DocsShot.FULL_WIDTH)
        frame.style.width = `${Number.parseFloat(getComputedStyle(frame).width) + (DocsShot.FULL_WIDTH - width) / frame.currentCSSZoom}px`;
      return Math.round(width);
    }, { message: `${name}'s width; what has a size of its own is named with its reason in own-size-shots.json` }).toBe(DocsShot.FULL_WIDTH);
  }

  private static frameRows(rows: HTMLElement): HTMLElement {
    rows.scrollIntoView({ block: "nearest" });
    const { left, top, width, height } = rows.getBoundingClientRect();
    const drawn = [...rows.querySelectorAll<HTMLElement>("*")].filter(t => DocsShot.isDrawn(t)).map(t => t.getBoundingClientRect());
    const above = Math.min(...drawn.map(t => t.top)) - top;
    const end = Math.max(...drawn.map(t => t.bottom)) - top + Math.max(above, DocsShot.LEAST_SPACE);
    const frame = document.createElement("div");
    frame.style.cssText = `position: absolute; pointer-events: none; left: ${Math.round(left + window.scrollX)}px; top: ${Math.round(top + window.scrollY)}px; `
      + `width: ${Math.round(width)}px; height: ${Math.round(Math.min(height, end))}px`;
    document.documentElement.append(frame);
    return frame;
  }

  private static isDrawn(element: HTMLElement): boolean {
    const { width, height } = element.getBoundingClientRect();
    const { backgroundColor, borderBottomWidth } = getComputedStyle(element);
    return width > 1 && height > 1 && element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      && (element.matches(DocsShot.PICTURES) || backgroundColor !== "rgba(0, 0, 0, 0)" || borderBottomWidth !== "0px"
        || [...element.childNodes].some(t => t.nodeType === Node.TEXT_NODE && !String.isNullOrWhitespace(t.textContent)));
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
