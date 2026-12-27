/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication, Page } from "playwright/test";

import type { IWebViewElement } from "../interfaces/i-web-view-element.ts";

export class HiddenPage {
  public static readonly NOTE: string = "(hidden, so without a picture)";

  public static async isHiddenAsync(application: ElectronApplication, page: Page): Promise<boolean> {
    const id = await HiddenPage.contentsIdAsync(application, page);
    const views = await Promise.all(application.windows().filter(t => !t.isClosed()).map(t => HiddenPage.hiddenViewsAsync(t)));
    return views.flat().includes(id);
  }

  private static async contentsIdAsync(application: ElectronApplication, page: Page): Promise<number> {
    const session = await application.context().newCDPSession(page);
    try {
      const { targetInfo } = await session.send("Target.getTargetInfo");
      return await application.evaluate(({ webContents }, target) => webContents.fromDevToolsTargetId(target)?.id ?? 0, targetInfo.targetId);
    }
    finally {
      await session.detach();
    }
  }

  private static hiddenViewsAsync(page: Page): Promise<readonly number[]> {
    return page.evaluate(() => [...document.querySelectorAll<IWebViewElement>("webview")]
      .filter(t => !t.checkVisibility({ visibilityProperty: true })).map(t => t.getWebContentsId()));
  }
}
