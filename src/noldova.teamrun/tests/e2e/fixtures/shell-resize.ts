/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Locator } from "playwright/test";

import { ScreenSize } from "./screen-size.ts";
import { TerminalScreen } from "./terminal-screen.ts";

export class ShellResize {
  public static readonly MARK: string = "[resized]";
  private readonly rows: Locator;
  private readonly screen: Locator;
  private readonly marked: number;
  private readonly size: ScreenSize | null;

  private constructor(rows: Locator, screen: Locator, marked: number, size: ScreenSize | null) {
    this.rows = rows;
    this.screen = screen;
    this.marked = marked;
    this.size = size;
  }

  public static profileOf(prompt: string): string {
    return `${prompt}trap 'printf "${ShellResize.MARK}$ "' WINCH\n`;
  }

  public static async watchAsync(rows: Locator, screen: Locator): Promise<ShellResize> {
    const [marked, size] = await Promise.all([ShellResize.marksOfAsync(rows), ShellResize.sizeOfAsync(screen)]);
    return new ShellResize(rows, screen, marked, size);
  }

  public async isNarrowedAsync(): Promise<boolean> {
    const size = await ShellResize.sizeOfAsync(this.screen);
    return !Object.isNull(size) && !Object.isNull(this.size) && size.width < this.size.width;
  }

  public async marksAsync(): Promise<number> {
    return await ShellResize.marksOfAsync(this.rows) - this.marked;
  }

  public sizeAsync(): Promise<ScreenSize | null> {
    return ShellResize.sizeOfAsync(this.screen);
  }

  private static async marksOfAsync(rows: Locator): Promise<number> {
    return (await TerminalScreen.rowsAsync(rows)).join(String.empty).split(ShellResize.MARK).length - 1;
  }

  private static async sizeOfAsync(screen: Locator): Promise<ScreenSize | null> {
    const box = await screen.boundingBox();
    return Object.isNull(box) ? null : new ScreenSize(box.width, box.height);
  }
}
