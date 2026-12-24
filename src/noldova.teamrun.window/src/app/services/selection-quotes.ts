/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import type { Chat } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { ChatStoreService } from "./chat-store.service";
import { CommandTargetsService } from "./command-targets.service";
import { ConversationActions } from "./conversation-actions";

export class SelectionQuotes {
  public static chatOf(store: ChatStoreService): string | null {
    return SelectionQuotes.selected()?.closest(Resources.conversationSelector)?.getAttribute(Resources.conversationAttribute) ?? store.shownConversationId();
  }

  public static selected(): Element | null {
    const node = document.getSelection()?.anchorNode ?? null;
    return node instanceof Element ? node : node?.parentElement ?? null;
  }

  public static canQuote(context: IWindowPartContext, store: ChatStoreService): boolean {
    const chatId = SelectionQuotes.chatOf(store);
    return !Object.isNull(chatId) && CommandTargetsService.of(context).canFocusComposer(chatId);
  }

  public static quote(context: IWindowPartContext, store: ChatStoreService, markdown: string): void {
    const chatId = SelectionQuotes.chatOf(store);
    if (!Object.isNull(chatId))
      CommandTargetsService.of(context).quote(chatId, markdown);
  }

  public static async quoteInNewChatAsync(context: IWindowPartContext, store: ChatStoreService, markdown: string): Promise<void> {
    const chatId = SelectionQuotes.chatOf(store);
    const chat: Chat | null = Object.isNull(chatId) ? null : store.conversation(chatId);
    const started = await ConversationActions.start(context, store, Object.isNull(chat) ? store.selectedProjectId() : chat.projectId);
    if (!Object.isNull(started))
      CommandTargetsService.of(context).quote(started.id, markdown);
  }
}
