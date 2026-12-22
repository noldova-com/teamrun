/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import {
  ContentClip, Chat, ChatListParams, DetailKind, type Message, MessageAuthor, type MessageDetail, MessageStatus, MessagePage, MessagePageParams, MethodName, ProjectListing,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class MessagesCommand extends TeamRunCommand {
  public readonly name: string = Resources.messagesCommand;
  private readonly powerShell: boolean;

  public constructor(client: RuntimeClient, powerShell: boolean) {
    super(client);
    this.powerShell = powerShell;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const params = new MessagePageParams(values.readText(Resources.chatIdValue), values.readOptionalInteger(Resources.beforeValue), null,
      values.readInteger(Resources.limitValue));
    const page = await this.shownAsync(params, signal);
    const titles = page.messages.some(t => !Object.isNull(t.sender)) ? await this.chatTitles(signal) : new Map<string, string>();
    const known = [...page.messages, ...await this.followingAsync(params.chatId, page, signal)];
    return new CliCommandResult(page.toJson(), Resources.formatList(page.messages.map(t => MessagesCommand.describe(t, known, titles, this.powerShell))));
  }

  private async shownAsync(params: MessagePageParams, signal: AbortSignal): Promise<MessagePage> {
    const page = await this.pageAsync(params, signal);
    const pages = [page];
    let read = page;
    let hidden = page.messages.filter(t => t.isReadElsewhere).length;
    let first = page.messages[0];
    while (hidden > 0 && read.hasEarlier && !Object.isUndefined(first)) {
      read = await this.pageAsync(new MessagePageParams(params.chatId, first.sequence, null, hidden), signal);
      pages.unshift(read);
      hidden = read.messages.filter(t => t.isReadElsewhere).length;
      first = read.messages[0];
    }
    return new MessagePage(pages.flatMap(t => t.messages).filter(t => !t.isReadElsewhere), read.hasEarlier, page.hasLater, page.count, pages.flatMap(t => t.askedReplyIds));
  }

  private async pageAsync(params: MessagePageParams, signal: AbortSignal): Promise<MessagePage> {
    return MessagePage.fromJson(await this.client.requestAsync(MethodName.MessagePage, params.toJson(), signal));
  }

  private async followingAsync(chatId: string, page: MessagePage, signal: AbortSignal): Promise<readonly Message[]> {
    const following: Message[] = [];
    let current = page;
    let last = current.messages.at(-1);
    while (current.hasLater && !Object.isUndefined(last) && following.length < Resources.followingLimit) {
      const params = new MessagePageParams(chatId, null, last.sequence, Resources.followingLimit - following.length);
      current = await this.pageAsync(params, signal);
      following.push(...current.messages);
      last = current.messages.at(-1);
    }
    return following;
  }

  private async chatTitles(signal: AbortSignal): Promise<Map<string, string>> {
    const titles = new Map<string, string>();
    const projects = await this.client.listAsync(MethodName.ProjectList, null, signal, t => ProjectListing.fromJson(t).project);
    for (const projectId of [...projects.map(t => t.id), null])
      for (const chat of await this.client.listAsync(MethodName.ChatList, new ChatListParams(projectId).toJson(), signal, t => Chat.fromJson(t)))
        titles.set(chat.id, chat.title);
    return titles;
  }

  private static describe(message: Message, known: readonly Message[], titles: ReadonlyMap<string, string>, powerShell: boolean): string {
    const text = message.details.filter(t => t.kind === DetailKind.Text || t.kind === DetailKind.Error)
      .map(t => MessagesCommand.textOf(message.id, t, powerShell))
      .join(Resources.wordSeparator);
    const sender = message.sender;
    const author = Object.isNull(sender) ? message.teammateName ?? message.author : Resources.formatSender(sender, titles.get(sender.chatId) ?? null);
    const notes = message.details.flatMap(t => MessagesCommand.notesOf(message.id, t, powerShell));
    return Resources.formatMessage(message, MessagesCommand.statusOf(message, known), author, [text, ...notes].filter(t => t.length > 0).join(Resources.wordSeparator));
  }

  private static statusOf(message: Message, known: readonly Message[]): string {
    const replies = message.author === MessageAuthor.User ? known.filter(t => t.inReplyTo === message.id && Object.isNull(t.startedAt)) : [];
    if (replies.some(t => t.status === MessageStatus.Pending))
      return Resources.waitingStatus;
    return replies.some(t => t.status === MessageStatus.Cancelled || t.status === MessageStatus.Failed) ? Resources.unreadStatus : message.status;
  }

  private static notesOf(messageId: string, detail: MessageDetail, powerShell: boolean): string[] {
    const clips = detail.kind === DetailKind.Text ? [] : detail.clips.map(t => Resources.formatClipNote(messageId, detail.sequence, t, powerShell));
    return [...clips, ...detail.cuts.map(t => Resources.formatCutNote(messageId, detail.sequence, t, powerShell))];
  }

  private static textOf(messageId: string, detail: MessageDetail, powerShell: boolean): string {
    const clip = detail.clips.find(t => t.path === ContentClip.pathOf([ProtocolResources.textField]));
    return Object.isUndefined(clip) ? detail.text : Resources.formatClippedText(detail.text, messageId, detail.sequence, clip, powerShell);
  }
}
