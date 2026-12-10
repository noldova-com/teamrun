/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IEventListener, type ILog, Resources as CoreResources } from "@noldova/teamrun.core";
import { ChatIdParams, type Event, EventName } from "@noldova/teamrun.protocol";

import type { IChatPages } from "../interfaces/i-chat-pages.js";
import { Resources } from "../resources.js";

export class ChatPagesRemover implements IEventListener {
  private readonly pages: IChatPages;
  private readonly log: ILog;

  public constructor(pages: IChatPages, log: ILog) {
    this.pages = pages;
    this.log = log;
  }

  public onEvent(event: Event): void {
    if (event.name !== EventName.ChatDeleted)
      return;
    void this.removeAsync(ChatIdParams.fromJson(event.payload).chatId);
  }

  private async removeAsync(chatId: string): Promise<void> {
    try {
      await this.pages.removeChatAsync(chatId);
    }
    catch (error) {
      this.log.write(Resources.formatChatPagesNotRemoved(chatId, CoreResources.formatFailureKind(error)));
    }
  }
}
