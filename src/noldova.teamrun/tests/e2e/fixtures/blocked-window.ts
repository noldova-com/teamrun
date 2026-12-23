/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Debugger } from "electron";
import type { ElectronApplication } from "playwright/test";

declare global {
  var askedAtClose: string[] | undefined;
  var blockedPage: Debugger | undefined;
}

export class BlockedWindow {
  private static readonly PAUSE: string = "debugger;";
  private static readonly BOX: string = ".nol-teamrun-composer-text";

  private readonly application: ElectronApplication;

  private constructor(application: ElectronApplication) {
    this.application = application;
  }

  public static async blockAsync(application: ElectronApplication, typed: string | null): Promise<BlockedWindow> {
    const expression = Object.isNull(typed) ? BlockedWindow.PAUSE
      : `{ const box = document.querySelector("${BlockedWindow.BOX}"); box.value = ${JSON.stringify(typed)}; box.dispatchEvent(new Event("input", { bubbles: true })); } ${BlockedWindow.PAUSE}`;
    await application.evaluate(async ({ BrowserWindow, dialog }, script) => {
      const shown = BrowserWindow.getAllWindows()[0];
      if (shown === undefined)
        throw new Error("No window is open.");
      const asked: string[] = [];
      globalThis.askedAtClose = asked;
      dialog.showMessageBox = (first: unknown, second?: unknown) => {
        const options = second ?? first;
        const read = (name: string): unknown => typeof options === "object" && options !== null ? Reflect.get(options, name) : undefined;
        asked.push(`${String(read("message"))} ${String(read("detail"))} ${String(read("buttons"))}`);
        return Promise.resolve({ response: 0, checkboxChecked: false });
      };
      const page = shown.webContents.debugger;
      globalThis.blockedPage = page;
      page.attach();
      await page.sendCommand("Debugger.enable");
      const paused = new Promise<void>(resolve => page.on("message", (_event, method) => {
        if (method === "Debugger.paused")
          resolve();
      }));
      void page.sendCommand("Runtime.evaluate", { expression: script }).catch(() => undefined);
      await paused;
      shown.on("close", event => {
        if (!event.defaultPrevented && page.isAttached())
          page.detach();
      });
    }, expression);
    return new BlockedWindow(application);
  }

  public askedAsync(): Promise<readonly string[]> {
    return this.application.evaluate(() => globalThis.askedAtClose ?? []);
  }

  public openWindowsAsync(): Promise<number> {
    return this.application.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  }

  public async closeAsync(isQuitting: boolean): Promise<void> {
    await this.application.evaluate(({ BrowserWindow, app }, quits) => {
      if (quits)
        app.quit();
      else
        BrowserWindow.getAllWindows()[0]?.close();
    }, isQuitting);
  }

  public async releaseAsync(): Promise<void> {
    await this.application.evaluate(async () => {
      const page = globalThis.blockedPage;
      await page?.sendCommand("Debugger.resume");
      page?.detach();
    });
  }
}
