/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowsService } from "@noldova/teamrun.core";
import type { PanelAnsweredParams, PanelName, WindowFocusedParams, WindowIdParams } from "@noldova/teamrun.protocol";

export class PageWindows implements IWindowsService {
  public readonly requests: (string | boolean | null)[][] = [];
  private readonly failure: Error | null;

  public constructor(failure: Error | null = null) {
    this.failure = failure;
  }

  public focus(_params: WindowFocusedParams): void {
    throw new Error("The tool sessions don't report windows.");
  }

  public close(_params: WindowIdParams): void {
    throw new Error("The tool sessions don't report windows.");
  }

  public answer(_params: PanelAnsweredParams): void {
    throw new Error("The tool sessions don't answer requests.");
  }

  public reload(_params: WindowIdParams): void {
    throw new Error("The tool sessions don't reload windows.");
  }

  public isShown(_chatId: string): boolean {
    throw new Error("The tool sessions don't read the shown chats.");
  }

  public isSeen(_chatId: string): boolean {
    throw new Error("The tool sessions don't read the seen chats.");
  }

  public onShown(_listener: (chatId: string) => void): () => void {
    throw new Error("The tool sessions don't follow the shown chats.");
  }

  public requestAsync(panel: PanelName, chatId: string | null, open: boolean, callerChatId: string | null): Promise<string> {
    this.requests.push([panel, chatId, open, callerChatId]);
    return Object.isNull(this.failure) ? Promise.resolve("w1") : Promise.reject(this.failure);
  }
}
