/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IShownChats } from "@noldova/teamrun.runtime";

export class ShownWindows implements IShownChats {
  public readonly shown: Set<string> = new Set();
  public readonly listeners: Set<(chatId: string) => void> = new Set();

  public isShown(chatId: string): boolean {
    return this.shown.has(chatId);
  }

  public onShown(listener: (chatId: string) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  public show(chatId: string): void {
    this.shown.add(chatId);
    for (const listener of [...this.listeners])
      listener(chatId);
  }
}
