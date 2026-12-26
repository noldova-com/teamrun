/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ElectronApplication, Page } from "playwright/test";

declare global {
  var downloadLines: string[] | undefined;
}

export class DownloadRecord {
  private static readonly PAGE_EVENTS: readonly string[] = ["did-start-navigation", "did-navigate", "did-fail-provisional-load", "destroyed", "render-process-gone"];
  private static readonly CALLS: readonly string[] = ["cancel", "pause", "resume"];

  public static async startAsync(application: ElectronApplication, address: string): Promise<void> {
    await application.evaluate(({ webContents }, { url, events, calls }) => {
      const lines: string[] = [];
      globalThis.downloadLines = lines;
      const note = (text: string): void => {
        lines.push(`${new Date().toISOString()} ${text}`);
      };
      const contents = webContents.getAllWebContents().find(t => t.getURL() === url);
      if (Object.isUndefined(contents))
        throw new Error(`No page shows ${url}.`);
      const emitter: NodeJS.EventEmitter = contents;
      for (const name of events)
        emitter.on(name, () => note(`page: ${name}`));
      contents.session.on("will-download", (_event, item) => {
        const file = item.getFilename();
        note(`${file}: starts`);
        for (const name of calls) {
          const call: unknown = Reflect.get(item, name);
          if (typeof call === "function")
            Reflect.set(item, name, () => {
              note(`${file}: ${name}() ${String(new Error().stack).split("\n").slice(2, 7).map(t => t.trim()).join(" < ")}`);
              return Reflect.apply(call, item, []);
            });
        }
        item.on("updated", (_updated, state) => {
          if (state === "interrupted")
            note(`${file}: interrupted`);
        });
        item.on("done", (_done, state) => note(`${file}: ${state} with ${item.getReceivedBytes()} of ${item.getTotalBytes()} bytes`));
      });
    }, { url: address, events: DownloadRecord.PAGE_EVENTS, calls: DownloadRecord.CALLS });
  }

  public static async explainAsync(application: ElectronApplication, page: Page, error: unknown): Promise<never> {
    const lines = await application.evaluate(() => globalThis.downloadLines ?? []);
    const rows = await page.locator("nol-browser-downloads").allInnerTexts();
    throw new Error(`${error instanceof Error ? error.message : String(error)}\nThe downloads at ${new Date().toISOString()}: ${JSON.stringify(rows)}\n${lines.join("\n")}`, { cause: error });
  }
}
