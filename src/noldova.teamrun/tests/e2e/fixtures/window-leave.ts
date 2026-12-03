/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { TeamRunApp } from "./teamrun-app.fixture.ts";

declare global {
  var windowLeave: string | undefined;
}

export class WindowLeave {
  public static async refuseAsync(app: TeamRunApp): Promise<string> {
    const page = await app.startAsync();
    await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible({ timeout: 30_000 });
    const address = page.url();
    await app.electronApp.evaluate(({ webContents }, shown) => {
      const contents = webContents.getAllWebContents().find(t => t.getURL() === shown);
      globalThis.windowLeave = contents === undefined ? "no window" : "pending";
      contents?.on("will-frame-navigate", navigation => {
        if (navigation.isMainFrame)
          globalThis.windowLeave = navigation.defaultPrevented ? "refused" : "allowed";
      });
      void contents?.executeJavaScript("location.href = 'https://example.com/'; true");
    }, address);
    await expect.poll(() => app.electronApp.evaluate(() => String(globalThis.windowLeave)), TeamRunApp.pollOf(30_000)).toBe("refused");
    return address;
  }
}
