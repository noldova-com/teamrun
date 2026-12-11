/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { CliCommandResult } from "@noldova/desktop.cli";
import { Chat, ChatIdParams, ChatListParams, ChatMember, Message, MethodName, NameOrder, ProjectListing, Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ChatsCommand extends TeamRunCommand {
  public readonly name: string = Resources.chatsCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const project = values.readOptionalText(Resources.projectValue);
    const projects = await this.client.listAsync(MethodName.ProjectList, null, signal, t => ProjectListing.fromJson(t).project);
    const roots = new Map(projects.map(t => [t.id, t.rootPath]));
    const projectIds: readonly (string | null)[] = Object.isNull(project) ? [...projects.map(t => t.id), null] : [project];
    const chats: Chat[] = [];
    for (const projectId of projectIds)
      chats.push(...await this.client.listAsync(MethodName.ChatList, new ChatListParams(projectId).toJson(), signal, t => Chat.fromJson(t)));
    const teammates = await this.client.listAsync(MethodName.TeammateList, null, signal, t => Teammate.fromJson(t));
    const open = await this.client.listAsync(MethodName.MessageListOpen, null, signal, t => Message.fromJson(t));
    const rows: JsonObject[] = [];
    const lines: string[] = [];
    for (const chat of chats) {
      const members = await this.client.listAsync(MethodName.ChatListMembers, new ChatIdParams(chat.id).toJson(), signal,
        t => ChatMember.fromJson(t));
      const names = NameOrder.sort(members.map(t => teammates.find(u => u.id === t.teammateId)?.name ?? t.teammateId), t => t);
      const replying = open.some(t => t.chatId === chat.id);
      const main = roots.get(chat.projectId ?? String.empty) ?? chat.folder;
      rows.push({ ...chat.toJson(), [Resources.mainFolderField]: main, [Resources.teammatesField]: names, [Resources.replyingField]: replying });
      lines.push(Resources.formatChat(chat, main, names, replying));
    }
    return new CliCommandResult(rows, Resources.formatList(lines));
  }
}
