/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ElectronApplication, expect } from "playwright/test";

import type { IKeyInput } from "../interfaces/i-key-input.ts";
import { EnterSeen } from "./enter-seen.ts";
import { TeamRunApp } from "./teamrun-app.fixture.ts";

declare global {
  var nolKeys: IKeyInput[] | undefined;
}

export class BrowserPageKeys {
  private static readonly KEY_TYPES: readonly string[] = ["rawKeyDown", "keyDown", "char", "keyUp"];
  private static readonly KEY_DOWN_TYPES: readonly string[] = ["rawKeyDown", "keyDown"];
  private static readonly READ_MILLISECONDS: number = 5_000;

  public static async recordAsync(application: ElectronApplication, address: string): Promise<void> {
    await expect.poll(() => application.evaluate(({ webContents }, url) => webContents.getAllWebContents().some(t => t.getURL() === url && !t.isLoading()), address),
      TeamRunApp.pollOf(60_000)).toBe(true);
    await application.evaluate(async ({ webContents }, { url, types }) => {
      const record: IKeyInput[] = [];
      globalThis.nolKeys = record;
      for (const contents of webContents.getAllWebContents())
        contents.on("input-event", (_event, input) => {
          if (types.includes(input.type))
            record.push({ at: Date.now(), contentsId: contents.id, isPage: contents.getURL() === url, type: input.type, isFocused: contents.isFocused() });
        });
      await webContents.getAllWebContents().find(t => t.getURL() === url)?.executeJavaScript("window.nolKeys = []; "
        + "for (const type of ['keydown', 'keypress', 'keyup', 'focus', 'blur', 'focusin', 'visibilitychange']) window.addEventListener(type, event => "
        + "window.nolKeys.push({ at: Date.now(), type, key: event.key ?? '', active: document.activeElement?.getAttribute('name') ?? document.activeElement?.tagName, "
        + "hasFocus: document.hasFocus(), visibility: document.visibilityState }), true); true");
    }, { url: address, types: BrowserPageKeys.KEY_TYPES });
  }

  public static async sawEnterAsync(application: ElectronApplication, address: string): Promise<EnterSeen> {
    const main = await application.evaluate((_modules, types) => (globalThis.nolKeys ?? []).some(t => t.isPage && types.includes(t.type)), BrowserPageKeys.KEY_DOWN_TYPES);
    const page = await application.evaluate(async ({ webContents }, url) => await webContents.getAllWebContents().find(t => t.getURL() === url)?.executeJavaScript(
      "(window.nolKeys ?? []).some(t => t.type === 'keydown' && t.key === 'Enter')") === true, address);
    return new EnterSeen(main, page);
  }

  public static readAsync(application: ElectronApplication, address: string): Promise<unknown> {
    return application.evaluate(async ({ webContents, BrowserWindow }, { url, milliseconds }) => {
      const contents = webContents.getAllWebContents().find(t => t.getURL() === url);
      let timer: NodeJS.Timeout | undefined;
      const late = new Promise<string>(resolve => {
        timer = setTimeout(() => resolve(`not read in ${String(milliseconds)} ms`), milliseconds);
      });
      try {
        const keys: unknown = Object.isUndefined(contents) ? null : await Promise.race([contents.executeJavaScript("window.nolKeys ?? null"), late]);
        return {
          input: globalThis.nolKeys ?? null,
          page: Object.isUndefined(contents) ? null : { id: contents.id, isFocused: contents.isFocused(), keys },
          windows: BrowserWindow.getAllWindows().map(t => ({ isFocused: t.isFocused(), isVisible: t.isVisible() }))
        };
      }
      finally {
        clearTimeout(timer);
      }
    }, { url: address, milliseconds: BrowserPageKeys.READ_MILLISECONDS });
  }

  public static async readWithinAsync(read: Promise<unknown>): Promise<unknown> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<string>(resolve => {
      timer = setTimeout(() => resolve(`not read in ${String(2 * BrowserPageKeys.READ_MILLISECONDS)} ms`), 2 * BrowserPageKeys.READ_MILLISECONDS);
    });
    try {
      return await Promise.race([read.catch((failure: unknown) => `not read: ${failure instanceof Error ? failure.message : String(failure)}`), late]);
    }
    finally {
      clearTimeout(timer);
    }
  }
}
