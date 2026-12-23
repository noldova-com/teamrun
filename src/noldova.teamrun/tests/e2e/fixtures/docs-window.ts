/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { expect } from "playwright/test";

import { DocsShot } from "./docs-shot.ts";
import type { TeamRunApp } from "./teamrun-app.fixture.ts";

export class DocsWindow {
  public static readonly WIDTH: number = 1280;
  public static readonly HEIGHT: number = 800;
  public static readonly TALL: number = 1000;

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
}
