/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { CliCommandResult } from "@noldova/desktop.cli";
import { Chat, ChatIdParams, ChatListParams, ChatMember, ChatReplySettings, Message, MethodName, NameOrder, Organization, ProjectListing,
  Provider, Teammate } from "@noldova/teamrun.protocol";

import { ListedReplySettings } from "../models/listed-reply-settings.js";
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
    const settings: ChatReplySettings[] = [];
    for (const projectId of projectIds) {
      const params = new ChatListParams(projectId).toJson();
      chats.push(...await this.client.listAsync(MethodName.ChatList, params, signal, t => Chat.fromJson(t)));
      settings.push(...await this.client.listAsync(MethodName.ChatReplySettingsList, params, signal, t => ChatReplySettings.fromJson(t)));
    }
    const providers = await this.client.listAsync(MethodName.ProviderList, null, signal, t => Provider.fromJson(t));
    const teammates = await this.client.listAsync(MethodName.TeammateList, null, signal, t => Teammate.fromJson(t));
    const open = await this.client.listAsync(MethodName.MessageListOpen, null, signal, t => Message.fromJson(t));
    const started = open.filter(t => !Object.isNull(t.startedAt));
    const organizations = await this.client.listAsync(MethodName.OrganizationList, null, signal, t => Organization.fromJson(t));
    const rows: JsonObject[] = [];
    const lines: string[] = [];
    for (const chat of chats) {
      const members = await this.client.listAsync(MethodName.ChatListMembers, new ChatIdParams(chat.id).toJson(), signal,
        t => ChatMember.fromJson(t));
      const names = NameOrder.sort(members.map(t => teammates.find(u => u.id === t.teammateId)?.name ?? t.teammateId), t => t);
      const used = NameOrder.sort(settings.filter(t => t.chatId === chat.id).map(t => new ListedReplySettings(t, teammates, providers)), t => t.name);
      const replying = started.some(t => t.chatId === chat.id);
      const main = chat.mainFolderIn(roots.get(chat.projectId ?? String.empty) ?? null, organizations);
      rows.push({ ...chat.toJson(), [Resources.mainFolderField]: main, [Resources.teammatesField]: names, [Resources.replyingField]: replying,
        [Resources.settingsField]: used.map(t => t.toJson()) });
      lines.push(Resources.formatChat(chat, main, names, replying), ...used.filter(t => !t.isOwn).map(t => t.toString()));
    }
    const named = teammates.filter(t => settings.some(u => u.teammateId === t.id));
    lines.push(...NameOrder.sort(named, t => t.name)
      .map(t => Resources.formatOwnSettings(t, providers.find(u => u.id === t.providerId)?.label ?? t.providerId)));
    return new CliCommandResult(rows, Resources.formatList(lines));
  }
}
