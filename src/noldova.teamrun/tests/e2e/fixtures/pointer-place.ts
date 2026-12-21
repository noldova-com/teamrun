/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Locator, Page } from "playwright/test";

import type { IWebViewElement } from "../interfaces/i-web-view-element.ts";
import type { IPointerPoint } from "./i-pointer-point.ts";

export class PointerPlace {
  public static readonly START: IPointerPoint = { x: 0, y: 0 };
  private static readonly KEYS: readonly [string, string] = ["teamRunE2ePointerX", "teamRunE2ePointerY"];
  private static readonly WATCH: (keys: readonly [string, string]) => void = function watchPointer([xKey, yKey]: readonly [string, string]): void {
    document.addEventListener("pointermove", event => {
      Reflect.set(document, xKey, event.clientX);
      Reflect.set(document, yKey, event.clientY);
    }, { capture: true, passive: true });
  };

  public static async watchAsync(page: Page): Promise<void> {
    await page.addInitScript(PointerPlace.WATCH, PointerPlace.KEYS);
    await page.evaluate(PointerPlace.WATCH, PointerPlace.KEYS);
  }

  public static async readAsync(page: Page): Promise<IPointerPoint> {
    const place = await page.evaluate(([xKey, yKey]): IPointerPoint | null => {
      const x: unknown = Reflect.get(document, xKey);
      const y: unknown = Reflect.get(document, yKey);
      return typeof x === "number" && typeof y === "number" ? { x, y } : null;
    }, PointerPlace.KEYS);
    return Object.isNull(place) ? PointerPlace.START : place;
  }

  public static async shotAsync(target: Locator): Promise<Buffer> {
    return PointerPlace.keepAsync(target.page(), async () => target.screenshot());
  }

  public static async keepAsync<T>(page: Page, actAsync: () => Promise<T>): Promise<T> {
    const place = await PointerPlace.readAsync(page);
    const result = await actAsync();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await PointerPlace.waitForLoadsAsync(page, place);
    await page.mouse.move(place.x, place.y);
    return result;
  }

  private static async waitForLoadsAsync(page: Page, place: IPointerPoint): Promise<void> {
    await page.evaluate(async ({ x, y }) => {
      const isLoading = (view: IWebViewElement): boolean => {
        try {
          return view.isLoading();
        }
        catch {
          return view.hasAttribute("src");
        }
      };
      const views = [...document.querySelectorAll<IWebViewElement>("webview")].filter(t => document.elementsFromPoint(x, y).includes(t));
      for (const view of views)
        while (view.isConnected && isLoading(view))
          await new Promise<void>(resolve => view.addEventListener("did-stop-loading", () => resolve(), { once: true }));
    }, place);
  }

}
