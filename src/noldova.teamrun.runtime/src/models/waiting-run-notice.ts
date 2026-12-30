/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { NotificationHandle } from "@noldova/desktop.runtime";

export class WaitingRunNotice {
  private readonly chatId: string;
  private handle: NotificationHandle | null;

  public constructor(chatId: string, handle: NotificationHandle | null) {
    this.chatId = chatId;
    this.handle = handle;
  }

  public dismissIn(chatId: string): void {
    if (chatId === this.chatId)
      this.dismiss();
  }

  public dismiss(): void {
    this.handle?.dismiss();
    this.handle = null;
  }
}
