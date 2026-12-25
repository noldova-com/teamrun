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
import { DocsEdge } from "./docs-edge.fixture.js";
import { DocsLook } from "./docs-look.fixture.js";
import { DrawnFrames } from "./drawn-frames.fixture";
import { HistoryView } from "./history-view.fixture";
import { Resources } from "../../src/resources";

declare module "vitest/browser" {
  interface BrowserCommands {
    teamrunDocsShots: () => Promise<string | null>;
    teamrunWindowSize: (width: number, height: number) => Promise<void>;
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
  private static readonly DRAWN_ROW: string = ".nol-virtual-list-slot:not(.nol-virtual-list-slot-outside, .nol-virtual-list-slot-hidden) > .nol-virtual-list-row";
  private static readonly ROWS: string = ".nol-virtual-list-row, .nol-virtual-list-rows";
  private static readonly PICTURES: string = "img, svg, canvas, input, textarea";
  private static readonly LEAST_SPACE: number = 16;
  private static readonly CHAT: string = "nol-teamrun-history, nol-teamrun-history-message, nol-teamrun-work-line";
  private static readonly SIDES: readonly string[] = ["left", "top", "right", "bottom"];
  private static readonly LAST_SIDE: string = "bottom";
  private static readonly SPACE: number = 12;
  private static readonly LEAST_TEXT_SPACE: number = 6;
  private static readonly NOTHING: string = "nothing";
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
    await DrawnFrames.untilAsync(() => document.querySelector(":hover")?.localName ?? DocsShot.NOTHING, DocsShot.NOTHING, "what the pointer is over");
    await Promise.all(document.getAnimations().filter(t => !DocsShot.isEndless(t)).map(t => t.finished.catch(() => t)));
    await DrawnFrames.untilAsync(() => {
      const jump = isAtEnd ? document.querySelector<HTMLElement>(DocsShot.JUMP_SHOWN) : null;
      jump?.click();
      const hasMoved = document.activeElement !== focused;
      if (hasMoved)
        DocsShot.focusAgain(focused);
      document.getAnimations().filter(t => DocsShot.isEndless(t)).forEach(t => t.cancel());
      const isMoving = document.getAnimations().some(t => t.playState === "running");
      const found = [Object.isNull(jump) ? null : "the list's button to its latest message", hasMoved ? "a moved focus" : null, isMoving ? "a running animation" : null]
        .filter(t => !Object.isNull(t));
      return found.length === 0 ? DocsShot.NOTHING : found.join(" and ");
    }, DocsShot.NOTHING, "what keeps the page from being still");
  }

  public static async takeAsync(name: string, element: HTMLElement, isAtEnd: boolean = false, checkAsync: () => Promise<void> = () => Promise.resolve()): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    const folder = await commands.teamrunDocsShots();
    const { innerWidth, innerHeight } = window;
    const frame = element.closest<HTMLElement>(DocsShot.FRAME) ?? element;
    try {
      if (element.currentCSSZoom !== DocsShot.SCALE) {
        document.body.style.zoom = String(DocsShot.SCALE);
        await DocsShot.growAsync(innerWidth * DocsShot.SCALE, innerHeight * DocsShot.SCALE);
      }
      expect(element.currentCSSZoom, `${name}'s scale, at which the docs show it`).toBe(DocsShot.SCALE);
      if (!Object.isNull(element.closest(DocsShot.CHAT) ?? element.querySelector(DocsShot.CHAT)))
        frame.style.backgroundColor = "var(--nol-panel)";
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
      const isFullWidth = !Object.hasOwn(ownSizeShots, name);
      if (isFullWidth)
        await DocsShot.widenAsync(name, element, frame);
      DocsShot.giveSpace(element);
      if (isFullWidth)
        await DocsShot.widenAsync(name, element, frame);
      expect(DocsShot.touches(element), `${name}'s text within ${DocsShot.LEAST_TEXT_SPACE} px of its edges`).toBe(false);
      const bottom = Math.ceil(element.getBoundingClientRect().bottom);
      if (bottom > window.innerHeight)
        await DocsShot.growAsync(window.innerWidth, bottom);
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Dark);
      await HistoryView.renderedFrameAsync();
      for (const look of DocsShot.LOOKS) {
        AppearanceFixture.apply(DefaultTheme.theme, look.mode);
        await DocsShot.drawnAsync(look, isAtEnd);
        await checkAsync();
        const rows = element.matches(DocsShot.ROWS) ? DocsShot.frameRows(element) : null;
        const framed = rows ?? element;
        try {
          const shot = Object.isNull(folder)
            ? await page.screenshot({ element: framed, save: false })
            : await page.screenshot({ element: framed, path: `${folder}/${name}${look.suffix}${DocsShot.EXTENSION}` });
          expect(shot.length, `${name} in ${look.mode}`).toBeGreaterThan(0);
        }
        finally {
          rows?.remove();
        }
      }
    }
    finally {
      document.body.style.zoom = String.empty;
      if (window.innerWidth !== innerWidth || window.innerHeight !== innerHeight)
        await page.viewport(innerWidth, innerHeight);
    }
  }

  private static async growAsync(width: number, height: number): Promise<void> {
    await commands.teamrunWindowSize(width, height);
    await page.viewport(width, height);
  }

  private static async widenAsync(name: string, element: HTMLElement, frame: HTMLElement): Promise<void> {
    if (window.innerWidth < DocsShot.WINDOW_WIDTH)
      await DocsShot.growAsync(DocsShot.WINDOW_WIDTH, window.innerHeight);
    await DrawnFrames.untilAsync(() => {
      const { width } = element.getBoundingClientRect();
      if (Math.round(width) !== DocsShot.FULL_WIDTH)
        frame.style.width = `${Number.parseFloat(getComputedStyle(frame).width) + (DocsShot.FULL_WIDTH - width) / frame.currentCSSZoom}px`;
      return String(Math.round(width));
    }, String(DocsShot.FULL_WIDTH), `${name}'s width; what has a size of its own is named with its reason in own-size-shots.json`);
  }

  private static giveSpace(element: HTMLElement): void {
    for (let given = 0; given < DocsShot.SIDES.length && DocsShot.touches(element); given++) {
      const rows = [...element.querySelectorAll<HTMLElement>(DocsShot.DRAWN_ROW)];
      const drawn = [...element.querySelectorAll<HTMLElement>("*")].filter(t => DocsShot.isDrawn(t)).map(t => t.getBoundingClientRect());
      for (const { side, space } of DocsShot.edgesOf(element, [...DocsShot.textsOf(element), ...drawn]).filter(t => t.space < DocsShot.LEAST_TEXT_SPACE)) {
        const padded = rows.at(side === DocsShot.LAST_SIDE ? -1 : 0) ?? element;
        const name = `padding-${side}`;
        padded.style.setProperty(name, `${Number.parseFloat(getComputedStyle(padded).getPropertyValue(name)) + DocsShot.SPACE - space}px`);
      }
    }
  }

  private static touches(element: HTMLElement): boolean {
    return DocsShot.edgesOf(element, DocsShot.textsOf(element)).some(t => t.space < DocsShot.LEAST_TEXT_SPACE);
  }

  private static textsOf(element: HTMLElement): readonly DOMRect[] {
    return [...element.querySelectorAll("*"), element].filter(t => DocsShot.isShown(t)).flatMap(t => [...t.childNodes])
      .filter(t => t.nodeType === Node.TEXT_NODE && !String.isNullOrWhitespace(t.textContent)).flatMap(t => {
        const range = document.createRange();
        range.selectNodeContents(t);
        return [...range.getClientRects()];
      });
  }

  private static edgesOf(element: HTMLElement, rects: readonly DOMRect[]): readonly DocsEdge[] {
    const style = getComputedStyle(element);
    if (DocsShot.SIDES.some(t => style.getPropertyValue(`border-${t}-width`) !== "0px"))
      return [];
    const box = element.getBoundingClientRect();
    const inside = rects.filter(t => t.width > 0 && t.left > box.left - 1 && t.right < box.right + 1 && t.top > box.top - 1 && t.bottom < box.bottom + 1
      && (t.width < box.width - 1 || t.height < box.height - 1));
    return inside.length === 0 ? [] : [
      new DocsEdge("left", (Math.min(...inside.map(t => t.left)) - box.left) / element.currentCSSZoom),
      new DocsEdge("top", (Math.min(...inside.map(t => t.top)) - box.top) / element.currentCSSZoom),
      new DocsEdge("right", (box.right - Math.max(...inside.map(t => t.right))) / element.currentCSSZoom),
      new DocsEdge(DocsShot.LAST_SIDE, (box.bottom - Math.max(...inside.map(t => t.bottom))) / element.currentCSSZoom)];
  }

  private static isShown(element: Element): boolean {
    const { width, height } = element.getBoundingClientRect();
    return Math.min(width, height) > element.currentCSSZoom && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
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
    const { backgroundColor, borderBottomWidth } = getComputedStyle(element);
    return DocsShot.isShown(element)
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
    await DrawnFrames.untilAsync(() => getComputedStyle(document.documentElement).colorScheme, look.scheme, `the page's color scheme in ${look.mode}`);
    await document.fonts.ready;
    await DocsShot.stillAsync(isAtEnd);
  }
}
