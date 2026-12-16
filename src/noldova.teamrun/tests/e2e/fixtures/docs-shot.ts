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

export class DocsShot {
  public static readonly FOLDER_VARIABLE: string = "TEAMRUN_DOCS_SHOTS";
  public static readonly DARK_SUFFIX: string = "-dark";
  public static readonly EXTENSION: string = ".png";
  private static readonly NAME: RegExp = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
  private static readonly LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
  private static readonly ABOVE: number = 12;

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

  public static async takeRowAsync(page: Page, name: string, message: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null,
      async () => page.screenshot({ animations: "disabled", caret: "hide", clip: await DocsShot.rowOfAsync(message) }));
  }

  public static async takeFromAsync(page: Page, name: string, target: Locator, from: Locator): Promise<void> {
    await DocsShot.shootAsync(page, name, null,
      async () => page.screenshot({ animations: "disabled", caret: "hide", clip: await DocsShot.fromAsync(target, from) }));
  }

  private static async insideAsync(target: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
    await target.scrollIntoViewIfNeeded();
    return target.evaluate(t => {
      const box = t.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      const x = Math.ceil(box.left * scale - 0.01) / scale;
      const y = Math.ceil(box.top * scale - 0.01) / scale;
      return { x, y, width: Math.floor(box.right * scale + 0.01) / scale - x, height: Math.floor(box.bottom * scale + 0.01) / scale - y };
    });
  }

  private static async fromAsync(target: Locator, from: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
    const box = await target.boundingBox();
    const start = await from.boundingBox();
    if (Object.isNull(box) || Object.isNull(start))
      throw new Error("The docs shot's frame or the element it starts at isn't shown.");
    const top = Math.max(box.y, start.y - DocsShot.ABOVE);
    return { x: box.x, y: top, width: box.width, height: box.y + box.height - top };
  }

  private static async rowOfAsync(message: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
    return message.evaluate(t => {
      const box = t.getBoundingClientRect();
      const style = getComputedStyle(t);
      const gutter = Number.parseFloat(style.marginInlineStart);
      return { x: box.x - gutter, y: box.y, width: box.width + gutter + Number.parseFloat(style.marginInlineEnd), height: box.height };
    });
  }

  private static async shootAsync(page: Page, name: string, showAsync: (() => Promise<void>) | null, shootAsync: () => Promise<Buffer>): Promise<void> {
    expect(name, "a docs shot's name, lowercase words joined by dashes").toMatch(DocsShot.NAME);
    expect(name.endsWith(DocsShot.DARK_SUFFIX), "a docs shot's name, which gets -dark added for its dark twin").toBe(false);
    const folder = DocsShot.folder;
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
      const shot = await shootAsync();
      await DocsWords.releaseAsync(words);
      expect(shot.length, `${name} in ${look}`).toBeGreaterThan(0);
      if (!Object.isNull(folder)) {
        mkdirSync(folder, { recursive: true });
        writeFileSync(path.join(folder, DocsShot.fileOf(name, look)), shot);
      }
    }
    await page.emulateMedia({ colorScheme: null });
  }
}
