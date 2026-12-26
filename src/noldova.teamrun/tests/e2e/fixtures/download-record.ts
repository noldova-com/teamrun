/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DownloadItem } from "electron";
import type { ElectronApplication, Page } from "playwright/test";

import { TeamRunApp } from "./teamrun-app.fixture.ts";

declare global {
  var downloadLines: string[] | undefined;
}

export class DownloadRecord {
  private static readonly PAGE_EVENTS: readonly string[] = ["did-start-navigation", "did-navigate", "did-fail-provisional-load", "destroyed", "render-process-gone"];
  private static readonly CALLS: readonly string[] = ["cancel", "pause", "resume"];
  private static readonly READ_MILLISECONDS: number = 5_000;
  private static readonly TIME_LENGTH: number = 24;

  private readonly application: ElectronApplication;
  private readonly page: Page;
  private readonly presses: string[] = [];

  private constructor(application: ElectronApplication, page: Page) {
    this.application = application;
    this.page = page;
  }

  public static async runAsync(application: ElectronApplication, page: Page, address: string, stepsAsync: (record: DownloadRecord) => Promise<void>): Promise<void> {
    const record = new DownloadRecord(application, page);
    await record.startAsync(address);
    try {
      await stepsAsync(record);
    }
    catch (error) {
      const rows = await DownloadRecord.readAsync(page.locator("nol-browser-downloads").allInnerTexts());
      const lines = await DownloadRecord.readAsync(application.evaluate(() => globalThis.downloadLines ?? []));
      throw new Error(`${error instanceof Error ? error.message : String(error)}\nThe downloads at ${new Date().toISOString()}: ${JSON.stringify(rows)}\n`
        + [...lines, ...record.presses].sort((a, b) => DownloadRecord.timeOf(a).localeCompare(DownloadRecord.timeOf(b))).join("\n"), { cause: error });
    }
  }

  public async pressAsync(name: string): Promise<void> {
    this.presses.push(`${new Date().toISOString()} test: goes to press "${name}"`);
    await this.page.locator("nol-browser-downloads").getByRole("button", { name, exact: true }).click();
    this.presses.push(`${new Date().toISOString()} test: pressed "${name}"`);
  }

  private async startAsync(address: string): Promise<void> {
    await this.application.evaluate(({ webContents }, { url, events, calls }) => {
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
      const session: NodeJS.EventEmitter = contents.session;
      session.prependListener("will-download", (_event: unknown, item: DownloadItem) => {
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

  private static timeOf(line: string): string {
    return line.slice(0, DownloadRecord.TIME_LENGTH);
  }

  private static readAsync(read: Promise<readonly string[]>): Promise<readonly string[]> {
    return TeamRunApp.withinAsync(read.catch((error: unknown) => [`not read: ${String(error)}`]), DownloadRecord.READ_MILLISECONDS,
      [`not read in ${DownloadRecord.READ_MILLISECONDS} ms`]);
  }
}
