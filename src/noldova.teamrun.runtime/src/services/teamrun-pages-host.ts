/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolCall } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { HeldDatabases, OwedRemovalKind, type OwedRemovalStore, OwnFiles, Resources as CoreResources } from "@noldova/teamrun.core";
import { PageAuthor } from "@noldova/teamrun.protocol";

import type { IChatLookup } from "../interfaces/i-chat-lookup.js";
import type { IPagesHost } from "../interfaces/pages/i-pages-host.js";
import { Resources } from "../resources.js";

export class TeamRunPagesHost implements IPagesHost {
  private readonly chats: IChatLookup;
  private readonly removals: OwedRemovalStore;

  public constructor(chats: IChatLookup, removals: OwedRemovalStore) {
    this.chats = chats;
    this.removals = removals;
  }

  public chatOf(call: ToolCall): string {
    return call.scope.slice(0, call.scope.indexOf(CoreResources.toolScopeSeparator));
  }

  public folderOf(call: ToolCall): string {
    return JsonReader.fromValue(call.bindings).readNonBlankString(Resources.terminalFolderBinding);
  }

  public async extraFoldersOfAsync(call: ToolCall): Promise<readonly string[]> {
    const chat = await this.chats.findAsync(this.chatOf(call));
    return Object.isNull(chat) ? [] : chat.extraFolders;
  }

  public authorOf(call: ToolCall): PageAuthor {
    const scoped = call.scope.slice(call.scope.indexOf(CoreResources.toolScopeSeparator) + CoreResources.toolScopeSeparator.length);
    return new PageAuthor(scoped === CoreResources.defaultToolScope ? null : scoped,
      JsonReader.fromValue(call.bindings).readNonBlankString(Resources.browserAgentBinding));
  }

  public findOwnFiles(dataDirectory: string, names: readonly string[]): string | null {
    return OwnFiles.find(dataDirectory, names);
  }

  public isHeld(path: string): boolean {
    return HeldDatabases.includes(path);
  }

  public async hasChatAsync(chatId: string): Promise<boolean> {
    return !Object.isNull(await this.chats.findAsync(chatId));
  }

  public async deletedChatsAsync(): Promise<readonly string[]> {
    return await this.removals.listAsync(OwedRemovalKind.Pages);
  }

  public async pagesRemovedAsync(chatId: string): Promise<void> {
    await this.removals.settleAsync(OwedRemovalKind.Pages, [chatId]);
  }
}
