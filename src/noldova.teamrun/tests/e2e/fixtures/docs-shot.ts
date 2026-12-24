/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type CDPSession, type Locator, type Page, expect } from "playwright/test";

import ownSizeShots from "../../../../noldova.teamrun.docs/src/own-size-shots.json" with { type: "json" };
import { DocsWords } from "./docs-words.ts";
import type { IDocsEdge } from "./i-docs-edge.ts";
import type { IDocsFrame } from "./i-docs-frame.ts";
import { PointerPlace } from "./pointer-place.ts";
import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class DocsShot {
  public static readonly FOLDER_VARIABLE: string = "TEAMRUN_DOCS_SHOTS";
  public static readonly DARK_SUFFIX: string = "-dark";
  public static readonly EXTENSION: string = ".png";
  private static readonly NAME: RegExp = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
  private static readonly LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
  private static readonly FULL_WIDTH: number = 736;
  private static readonly LEAST_SPACE: number = 8;
  private static readonly ABOVE: number = 8;
  private static readonly MARGIN: number = 16;
  private static readonly AROUND: number = 4;
  private static readonly MOST_TIMES: number = 4;
  private static readonly SPACE: number = 12;
  private static readonly LEAST_TEXT_SPACE: number = 6;

  public static get folder(): string | null {
    const folder = process.env[DocsShot.FOLDER_VARIABLE];
    return Object.isUndefined(folder) || folder.length === 0 ? null : path.resolve(folder);
  }

  public static fileOf(name: string, look: "light" | "dark"): string {
    return `${name}${look === "dark" ? DocsShot.DARK_SUFFIX : String.empty}${DocsShot.EXTENSION}`;
  }

  public static async takeAsync(page: Page, name: string, target: Locator | null = null,
    showAsync: (() => Promise<void>) | null = null): Promise<void> {
    if (Object.isNull(target)) {
      await DocsShot.shootAsync(page, name, showAsync, async () => page.screenshot({ animations: "disabled", caret: "hide" }));
      return;
    }
    const style = await target.getAttribute("style");
    try {
      await DocsShot.shootAsync(page, name, showAsync, async () => {
        await DocsShot.giveSpaceAsync(target);
        const clip = await DocsShot.insideAsync(target);
        await DocsShot.checkSpaceAsync(name, target);
        return page.screenshot({ animations: "disabled", caret: "hide", clip });
      }, () => DocsShot.insideAsync(target));
    }
    finally {
      await target.evaluate((t, before) => before === null ? t.removeAttribute("style") : t.setAttribute("style", before), style);
    }
  }

  public static async takeAroundAsync(page: Page, name: string, target: Locator, isWhole: boolean = !Object.isNull(DocsShot.folder)): Promise<void> {
    await DocsShot.shootAsync(page, name, null, async look => {
      const clip = await DocsShot.aroundAsync(target);
      if (isWhole)
        await expect(target, `${name} shown whole in ${look}`).toBeInViewport({ ratio: 1 });
      return page.screenshot({ animations: "disabled", caret: "hide", clip });
    }, () => DocsShot.aroundAsync(target));
  }

  public static async takeRowAsync(page: Page, name: string, message: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null, async () => {
      const clip = await DocsShot.rowOfAsync(message);
      await DocsShot.checkSpaceAsync(name, message, clip);
      return page.screenshot({ animations: "disabled", caret: "hide", clip });
    }, () => DocsShot.rowOfAsync(message));
  }

  public static async takeFromAsync(page: Page, name: string, target: Locator, from: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null, async () => {
      const clip = await DocsShot.fromAsync(target, from);
      await DocsShot.checkSpaceAsync(name, target, clip);
      return page.screenshot({ animations: "disabled", caret: "hide", clip });
    }, () => DocsShot.fromAsync(target, from));
  }

  public static async takeSpanAsync(page: Page, name: string, first: Locator, last: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null, async () => {
      const clip = await DocsShot.spanAsync(first, last);
      await DocsShot.checkSpaceAsync(name, first, clip);
      await DocsShot.checkSpaceAsync(name, last, clip);
      return page.screenshot({ animations: "disabled", caret: "hide", clip });
    }, () => DocsShot.spanAsync(first, last));
  }

  public static async takeDownToAsync(app: TeamRunApp, name: string, target: Locator, last: Locator): Promise<void> {
    await DocsShot.shootAsync(app.page, name, null, async () => {
      const clip = await DocsShot.downToAsync(target, last);
      await DocsShot.checkSpaceAsync(name, target, clip);
      const { x, y, width, height } = clip;
      const shot = await app.page.screenshot({ animations: "disabled", caret: "hide" });
      const scale = await app.page.evaluate(() => devicePixelRatio);
      return Buffer.from(await app.electronApp.evaluate(({ nativeImage }, { image, frame }) => nativeImage.createFromBuffer(Buffer.from(image, "base64")).crop(frame).toPNG().toString("base64"), {
        image: shot.toString("base64"),
        frame: { x: Math.round(x * scale), y: Math.round(y * scale), width: Math.round(width * scale), height: Math.round(height * scale) }
      }), "base64");
    }, () => DocsShot.downToAsync(target, last));
  }

  private static async giveSpaceAsync(target: Locator): Promise<void> {
    for (let given = 0; given < DocsShot.MOST_TIMES && (await DocsShot.edgesAsync(target)).some(t => t.space < DocsShot.LEAST_TEXT_SPACE); given++)
      for (const { side, space } of (await DocsShot.edgesAsync(target, null, true)).filter(t => t.space < DocsShot.LEAST_TEXT_SPACE))
        await target.evaluate((t, { name, missing }) => {
          if (t instanceof HTMLElement)
            t.style.setProperty(name, `${Number.parseFloat(getComputedStyle(t).getPropertyValue(name)) + missing}px`);
        }, { name: `padding-${side}`, missing: DocsShot.SPACE - space });
  }

  private static async checkSpaceAsync(name: string, target: Locator, frame: IDocsFrame | null = null): Promise<void> {
    if (!Object.isNull(DocsShot.folder))
      expect((await DocsShot.edgesAsync(target, frame)).filter(t => t.space < DocsShot.LEAST_TEXT_SPACE), `${name}'s edges its text is too near to`).toEqual([]);
  }

  private static async edgesAsync(target: Locator, frame: IDocsFrame | null = null, isAllDrawn: boolean = false): Promise<readonly IDocsEdge[]> {
    return target.evaluate((t, { framed, isAll }) => {
      const isBordered = (u: Element): boolean => {
        const { borderLeftWidth, borderTopWidth, borderRightWidth, borderBottomWidth } = getComputedStyle(u);
        return [borderLeftWidth, borderTopWidth, borderRightWidth, borderBottomWidth].some(width => width !== "0px");
      };
      if (framed === null && isBordered(t))
        return [];
      const box = framed === null ? t.getBoundingClientRect() : new DOMRect(framed.x, framed.y, framed.width, framed.height);
      const shown = [...t.querySelectorAll("*"), t].filter(u => {
        const { width, height } = u.getBoundingClientRect();
        return width > 1 && height > 1 && u.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      });
      const texts = shown.flatMap(u => [...u.childNodes]).filter(u => u.nodeType === Node.TEXT_NODE && (u.textContent ?? "").trim().length > 0).flatMap(u => {
        const range = document.createRange();
        range.selectNodeContents(u);
        return [...range.getClientRects()];
      });
      const drawn = shown.filter(u => isAll && (u.matches("img, svg, canvas, input, textarea") || isBordered(u)
        || getComputedStyle(u).backgroundColor !== "rgba(0, 0, 0, 0)"));
      const inside = [...texts, ...drawn.map(u => u.getBoundingClientRect())]
        .filter(u => u.width > 0 && u.left > box.left - 1 && u.right < box.right + 1 && u.top > box.top - 1 && u.bottom < box.bottom + 1
          && (u.width < box.width - 1 || u.height < box.height - 1));
      return inside.length === 0 ? [] : [
        { side: "left", space: Math.min(...inside.map(u => u.left)) - box.left },
        { side: "top", space: Math.min(...inside.map(u => u.top)) - box.top },
        { side: "right", space: box.right - Math.max(...inside.map(u => u.right)) },
        { side: "bottom", space: box.bottom - Math.max(...inside.map(u => u.bottom)) }];
    }, { framed: frame, isAll: isAllDrawn });
  }

  private static async aroundAsync(target: Locator): Promise<IDocsFrame> {
    const { x, y, width, height } = await DocsShot.insideAsync(target);
    return { x: x - DocsShot.MARGIN, y: y - DocsShot.MARGIN, width: width + 2 * DocsShot.MARGIN, height: height + 2 * DocsShot.MARGIN };
  }

  private static async insideAsync(target: Locator): Promise<IDocsFrame> {
    await target.scrollIntoViewIfNeeded();
    const end = await DocsShot.endAsync(target);
    return target.evaluate((t, lowest) => {
      const box = t.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      const x = Math.ceil(box.left * scale - 0.01) / scale;
      const y = Math.ceil(box.top * scale - 0.01) / scale;
      return { x, y, width: Math.floor(box.right * scale + 0.01) / scale - x, height: Math.floor(Math.min(box.bottom, lowest) * scale + 0.01) / scale - y };
    }, end);
  }

  private static async endAsync(target: Locator): Promise<number> {
    return target.evaluate((t, least) => {
      const clear = "rgba(0, 0, 0, 0)";
      const box = t.getBoundingClientRect();
      if (getComputedStyle(t).borderBottomWidth !== "0px")
        return box.bottom;
      let under: Element | null = t;
      while (under !== null && getComputedStyle(under).backgroundColor === clear)
        under = under.parentElement;
      const ground = under === null ? clear : getComputedStyle(under).backgroundColor;
      const drawn = [...t.querySelectorAll("*")].filter(u => {
        const { backgroundColor, borderBottomWidth } = getComputedStyle(u);
        const { width, height } = u.getBoundingClientRect();
        return width > 1 && height > 1 && u.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          && (u.matches("img, svg, canvas, input, textarea, webview, iframe") || borderBottomWidth !== "0px" || ![clear, ground].includes(backgroundColor)
            || [...u.childNodes].some(v => v.nodeType === Node.TEXT_NODE && (v.textContent ?? "").trim().length > 0));
      }).map(u => u.getBoundingClientRect());
      const above = Math.min(...drawn.map(u => u.top)) - box.top;
      return drawn.length === 0 ? box.bottom : Math.min(box.bottom, Math.max(...drawn.map(u => u.bottom)) + Math.max(above, least));
    }, DocsShot.LEAST_SPACE);
  }

  private static async fromAsync(target: Locator, from: Locator): Promise<IDocsFrame> {
    const box = await target.boundingBox();
    const start = await from.boundingBox();
    if (Object.isNull(box) || Object.isNull(start))
      throw new Error("The docs shot's frame or the element it starts at isn't shown.");
    const top = Math.max(box.y, start.y - DocsShot.ABOVE);
    return { x: box.x, y: top, width: box.width, height: box.y + box.height - top };
  }

  private static async downToAsync(target: Locator, last: Locator): Promise<IDocsFrame> {
    const { x, y, width } = await DocsShot.insideAsync(target);
    const end = await last.boundingBox();
    if (Object.isNull(end))
      throw new Error("The docs shot's last element isn't shown.");
    return { x, y, width, height: Math.ceil(end.y + end.height + DocsShot.MARGIN - y) };
  }

  private static async spanAsync(first: Locator, last: Locator): Promise<IDocsFrame> {
    const start = await first.boundingBox();
    const end = await last.boundingBox();
    if (Object.isNull(start) || Object.isNull(end))
      throw new Error("The docs shot's first or last element isn't shown.");
    const top = Math.min(start.y, end.y) - DocsShot.AROUND;
    const bottom = Math.max(start.y + start.height, end.y + end.height) + DocsShot.AROUND;
    return { x: start.x - DocsShot.AROUND, y: top, width: end.x + end.width - start.x + 2 * DocsShot.AROUND, height: bottom - top };
  }

  private static async rowOfAsync(message: Locator): Promise<IDocsFrame> {
    const end = await DocsShot.endAsync(message);
    return message.evaluate((t, lowest) => {
      const box = t.getBoundingClientRect();
      const style = getComputedStyle(t);
      const gutter = Number.parseFloat(style.marginInlineStart);
      return { x: box.x - gutter, y: box.y, width: box.width + gutter + Number.parseFloat(style.marginInlineEnd), height: Math.min(box.bottom, lowest) - box.y };
    }, end);
  }

  private static async widenAsync(page: Page, session: CDPSession, name: string, frameAsync: () => Promise<IDocsFrame>): Promise<void> {
    if ((await frameAsync()).width > DocsShot.FULL_WIDTH)
      return;
    await expect.poll(async () => {
      const missing = DocsShot.FULL_WIDTH - (await frameAsync()).width;
      if (Math.abs(missing) >= 1) {
        const { width, height, scale } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, scale: devicePixelRatio }));
        await session.send("Emulation.setDeviceMetricsOverride", { width: Math.ceil(width + missing), height, deviceScaleFactor: scale, mobile: false });
      }
      return Math.abs(missing);
    }, { message: `${name}'s width; what has a size of its own is named with its reason in own-size-shots.json` }).toBeLessThan(1);
  }

  private static async shootAsync(page: Page, name: string, showAsync: (() => Promise<void>) | null,
    shootAsync: (look: "light" | "dark") => Promise<Buffer>, frameAsync: (() => Promise<IDocsFrame>) | null = null): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    expect(name.endsWith(DocsShot.DARK_SUFFIX), "a docs shot's name, which gets -dark added for its dark twin").toBe(false);
    const folder = DocsShot.folder;
    const width = await page.evaluate(() => innerWidth);
    const session = await page.context().newCDPSession(page);
    try {
      if (!Object.isNull(frameAsync) && !Object.hasOwn(ownSizeShots, name))
        await DocsShot.widenAsync(page, session, name, frameAsync);
      for (const look of DocsShot.LOOKS) {
        await page.emulateMedia({ colorScheme: look });
        await expect.poll(() => page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches), { message: `the window shown in ${look}` })
          .toBe(look === "dark");
        if (!Object.isNull(showAsync))
          await showAsync();
        await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), { message: `the window drawn in ${look}` })
          .toBe(look);
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all(document.getAnimations().filter(t => t instanceof CSSTransition).map(t => t.finished.catch(() => t)));
        });
        const words = await DocsWords.holdAsync(page);
        try {
          const shot = await PointerPlace.keepAsync(page, () => shootAsync(look));
          expect(shot.length, `${name} in ${look}`).toBeGreaterThan(0);
          if (!Object.isNull(folder)) {
            mkdirSync(folder, { recursive: true });
            writeFileSync(path.join(folder, DocsShot.fileOf(name, look)), shot);
          }
        }
        finally {
          await DocsWords.releaseAsync(words);
        }
      }
    }
    finally {
      await page.emulateMedia({ colorScheme: null });
      await session.send("Emulation.clearDeviceMetricsOverride");
      await expect.poll(() => page.evaluate(() => innerWidth), { message: "the window as wide as before the shot" }).toBe(width);
      await session.detach();
    }
  }
}
