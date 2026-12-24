/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import { ChatFileReferences } from "./chat-file-references";
import type { ChatStoreService } from "./chat-store.service";
import { CommandTargetsService } from "./command-targets.service";
import { SelectionQuotes } from "./selection-quotes";

export class SelectedFiles {
  public static pathOf(context: IWindowPartContext, store: ChatStoreService, url: string | null): string | null {
    const chatId = SelectionQuotes.chatOf(store);
    const rootPath = Object.isNull(chatId) ? null : store.folderOf(SelectedFiles.sourceChatOf(chatId));
    return Object.isNull(url) || Object.isNull(chatId) || Object.isNull(rootPath) || !CommandTargetsService.of(context).canOpenFiles(chatId) ? null
      : ChatFileReferences.pathOf(url, rootPath);
  }

  public static open(context: IWindowPartContext, store: ChatStoreService, url: string | null): void {
    const chatId = SelectionQuotes.chatOf(store);
    const path = SelectedFiles.pathOf(context, store, url);
    const messageId = SelectionQuotes.selected()?.closest(Resources.messageIdSelector)?.getAttribute(Resources.messageIdAttribute) ?? null;
    if (!Object.isNull(chatId) && !Object.isNull(path))
      CommandTargetsService.of(context).openFile(chatId, path, messageId, SelectedFiles.sourceChatOf(chatId));
  }

  public static show(context: IWindowPartContext, store: ChatStoreService, url: string | null): void {
    const chatId = SelectionQuotes.chatOf(store);
    const path = SelectedFiles.pathOf(context, store, url);
    if (!Object.isNull(chatId) && !Object.isNull(path))
      CommandTargetsService.of(context).showFile(chatId, path, SelectedFiles.sourceChatOf(chatId));
  }

  private static sourceChatOf(chatId: string): string {
    return SelectionQuotes.selected()?.closest(Resources.sourceChatSelector)?.getAttribute(Resources.sourceChatAttribute) ?? chatId;
  }
}
