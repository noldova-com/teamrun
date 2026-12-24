/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Locator, expect } from "playwright/test";

import { DocsShot } from "./docs-shot.ts";
import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class DocsWindow {
  public static readonly WIDTH: number = 1280;
  public static readonly HEIGHT: number = 800;
  public static readonly TALL: number = 1000;
  public static readonly TEXT_COLUMN: number = 736;

  public static async sizeAsync(app: TeamRunApp, height: number): Promise<void> {
    if (Object.isNull(DocsShot.folder))
      return;
    await app.electronApp.evaluate(({ BrowserWindow }, wanted) => {
      for (const shown of BrowserWindow.getAllWindows())
        shown.setContentSize(wanted.width, wanted.height);
    }, { width: DocsWindow.WIDTH, height });
    await expect.poll(() => app.page.evaluate(() => innerHeight),
      { message: `the window ${height}px tall, which needs a screen at least twice that, as README's docs shots command gives`, timeout: 30_000 })
      .toBe(height);
  }

  public static async fitColumnAsync(app: TeamRunApp, target: Locator): Promise<void> {
    if (Object.isNull(DocsShot.folder))
      return;
    const widthAsync = async (): Promise<number> => (await target.boundingBox())?.width ?? 0;
    const box = await target.boundingBox();
    if (Object.isNull(box))
      throw new Error("The shot's element isn't shown.");
    const missing = DocsWindow.TEXT_COLUMN - box.width;
    await app.electronApp.evaluate(({ BrowserWindow }, added) => {
      for (const shown of BrowserWindow.getAllWindows()) {
        const [width = 0, height = 0] = shown.getContentSize();
        shown.setContentSize(Math.round(width + added), height);
      }
    }, missing);
    await expect.poll(widthAsync, { message: "the shot as wide as the docs' text column", timeout: 30_000 }).toBe(DocsWindow.TEXT_COLUMN);
  }
}
