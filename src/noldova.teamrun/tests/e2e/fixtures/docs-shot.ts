/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type Locator, type Page, expect } from "playwright/test";

import { DocsWords } from "./docs-words.ts";
import type { IDocsFrame } from "./i-docs-frame.ts";
import { PointerPlace } from "./pointer-place.ts";
import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class DocsShot {
  public static readonly FOLDER_VARIABLE: string = "TEAMRUN_DOCS_SHOTS";
  public static readonly DARK_SUFFIX: string = "-dark";
  public static readonly EXTENSION: string = ".png";
  private static readonly NAME: RegExp = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
  private static readonly LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
  private static readonly ABOVE: number = 12;
  private static readonly MARGIN: number = 16;
  private static readonly AROUND: number = 4;

  public static get folder(): string | null {
    const folder = process.env[DocsShot.FOLDER_VARIABLE];
    return Object.isUndefined(folder) || folder.length === 0 ? null : path.resolve(folder);
  }

  public static fileOf(name: string, look: "light" | "dark"): string {
    return `${name}${look === "dark" ? DocsShot.DARK_SUFFIX : String.empty}${DocsShot.EXTENSION}`;
  }

  public static async takeAsync(page: Page, name: string, target: Locator | null = null,
    showAsync: (() => Promise<void>) | null = null): Promise<void> {
    await DocsShot.shootAsync(page, name, showAsync, async () => Object.isNull(target)
      ? page.screenshot({ animations: "disabled", caret: "hide" })
      : page.screenshot({ animations: "disabled", caret: "hide", clip: await DocsShot.insideAsync(target) }));
  }

  public static async takeAroundAsync(page: Page, name: string, target: Locator, isWhole: boolean = !Object.isNull(DocsShot.folder)): Promise<void> {
    await DocsShot.shootAsync(page, name, null, async look => {
      const { x, y, width, height } = await DocsShot.insideAsync(target);
      if (isWhole)
        await expect(target, `${name} shown whole in ${look}`).toBeInViewport({ ratio: 1 });
      return page.screenshot({ animations: "disabled", caret: "hide",
        clip: { x: x - DocsShot.MARGIN, y: y - DocsShot.MARGIN, width: width + 2 * DocsShot.MARGIN, height: height + 2 * DocsShot.MARGIN } });
    });
  }

  public static async takeRowAsync(page: Page, name: string, message: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null,
      async () => page.screenshot({ animations: "disabled", caret: "hide", clip: await DocsShot.rowOfAsync(message) }));
  }

  public static async takeFromAsync(page: Page, name: string, target: Locator, from: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null,
      async () => page.screenshot({ animations: "disabled", caret: "hide", clip: await DocsShot.fromAsync(target, from) }));
  }

  public static async takeSpanAsync(page: Page, name: string, first: Locator, last: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null,
      async () => page.screenshot({ animations: "disabled", caret: "hide", clip: await DocsShot.spanAsync(first, last) }));
  }

  public static async takeDownToAsync(app: TeamRunApp, name: string, target: Locator, last: Locator): Promise<void> {
    await DocsShot.shootAsync(app.page, name, null, async () => {
      const { x, y, width, height } = await DocsShot.downToAsync(target, last);
      const shot = await app.page.screenshot({ animations: "disabled", caret: "hide" });
      const scale = await app.page.evaluate(() => devicePixelRatio);
      return Buffer.from(await app.electronApp.evaluate(({ nativeImage }, { image, frame }) => nativeImage.createFromBuffer(Buffer.from(image, "base64")).crop(frame).toPNG().toString("base64"), {
        image: shot.toString("base64"),
        frame: { x: Math.round(x * scale), y: Math.round(y * scale), width: Math.round(width * scale), height: Math.round(height * scale) }
      }), "base64");
    });
  }

  private static async insideAsync(target: Locator): Promise<IDocsFrame> {
    await target.scrollIntoViewIfNeeded();
    return target.evaluate(t => {
      const box = t.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      const x = Math.ceil(box.left * scale - 0.01) / scale;
      const y = Math.ceil(box.top * scale - 0.01) / scale;
      return { x, y, width: Math.floor(box.right * scale + 0.01) / scale - x, height: Math.floor(box.bottom * scale + 0.01) / scale - y };
    });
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
    return message.evaluate(t => {
      const box = t.getBoundingClientRect();
      const style = getComputedStyle(t);
      const gutter = Number.parseFloat(style.marginInlineStart);
      return { x: box.x - gutter, y: box.y, width: box.width + gutter + Number.parseFloat(style.marginInlineEnd), height: box.height };
    });
  }

  private static async shootAsync(page: Page, name: string, showAsync: (() => Promise<void>) | null,
    shootAsync: (look: "light" | "dark") => Promise<Buffer>): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    expect(name.endsWith(DocsShot.DARK_SUFFIX), "a docs shot's name, which gets -dark added for its dark twin").toBe(false);
    const folder = DocsShot.folder;
    try {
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
    }
  }
}
