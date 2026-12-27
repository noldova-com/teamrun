/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication, Page } from "playwright/test";

export class HiddenPage {
  public static readonly NOTE: string = "(hidden, so without a picture)";

  public static async isHiddenAsync(application: ElectronApplication, page: Page): Promise<boolean> {
    const session = await application.context().newCDPSession(page);
    try {
      const { targetInfo } = await session.send("Target.getTargetInfo");
      return await application.evaluate(async ({ webContents }, target) => {
        const guest = webContents.fromDevToolsTargetId(target);
        const isHidden: unknown = await guest?.hostWebContents?.mainFrame.executeJavaScript("[...document.querySelectorAll('webview')]"
          + `.some(t => !t.checkVisibility({ visibilityProperty: true }) && t.getWebContentsId() === ${guest.id})`);
        return isHidden === true;
      }, targetInfo.targetId);
    }
    finally {
      await session.detach();
    }
  }
}
