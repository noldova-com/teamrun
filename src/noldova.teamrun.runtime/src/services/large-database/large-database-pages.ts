/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import type { SqlConnection } from "@noldova/context.data.sql";
import { type IModuleLog, type IToolDescriptor, type IToolHandler, Registration, ToolCall } from "@noldova/desktop.runtime";
import { type ChatsService, Resources as CoreResources } from "@noldova/teamrun.core";

import type { IPageToolRegistry } from "../../interfaces/pages/i-page-tool-registry.js";
import { Resources } from "../../resources.js";
import { Pages } from "../pages/pages.js";
import { StressChatResources } from "../stress-chat/stress-chat-resources.js";
import { TeamRunPagesHost } from "../teamrun-pages-host.js";
import { LargeDatabaseResources } from "./large-database-resources.js";

export class LargeDatabasePages implements IPageToolRegistry {
  private readonly tools: Map<string, IToolHandler> = new Map<string, IToolHandler>();

  public constructor(connection: SqlConnection, folder: string, chats: ChatsService, log: IModuleLog) {
    new Pages(connection, folder, new TeamRunPagesHost(chats), log).register(LargeDatabaseResources.moduleId, this);
  }

  public register(descriptor: IToolDescriptor, handler: IToolHandler): Registration {
    this.tools.set(descriptor.name, handler);
    return new Registration(this.tools.delete.bind(this.tools, descriptor.name));
  }

  public async showAsync(chatId: string, root: string): Promise<string> {
    const call = new ToolCall(StressChatResources.atlasName, `${chatId}${CoreResources.toolScopeSeparator}${CoreResources.defaultToolScope}`,
      { [Resources.terminalFolderBinding]: root, [Resources.browserAgentBinding]: StressChatResources.atlasName },
      { [LargeDatabaseResources.pathArgument]: LargeDatabaseResources.pageFileName, [LargeDatabaseResources.titleArgument]: LargeDatabaseResources.pageTitle },
      LargeDatabaseResources.pageDeadlineMilliseconds, new AbortController().signal);
    let pageId = String.empty;
    for (const [name, handler] of this.tools)
      if (name === LargeDatabaseResources.showPageTool)
        pageId = JsonReader.parse((await handler.handleAsync(call)).content.map(t => t.value).join(String.empty)).readNonBlankString(LargeDatabaseResources.idField);
    return pageId;
  }
}
