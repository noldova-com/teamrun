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
  ReplyDivision, Resources as ProtocolResources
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
    const messages: Message[] = [];
    for (const message of page.messages)
      messages.push(await this.wholeAsync(message, signal));
    const known = [...messages, ...await this.followingAsync(params.chatId, page, signal)];
    const listed = new Set(messages.map(t => t.id));
    const lines = messages.filter(t => !listed.has(ReplyDivision.steeredIntoOf(t) ?? String.empty))
      .flatMap(t => MessagesCommand.linesOf(t, listed, known, titles, this.powerShell));
    return new CliCommandResult(page.toJson(), Resources.formatList(lines));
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

  private async wholeAsync(message: Message, signal: AbortSignal): Promise<Message> {
    if (!message.hasEarlierDetails)
      return message;
    const whole = await this.readRestAsync(message, signal, true);
    return whole.withDetails(whole.details.filter(t => message.details.includes(t) || MessagesCommand.isShown(t)));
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

  private static linesOf(message: Message, listed: ReadonlySet<string>, known: readonly Message[], titles: ReadonlyMap<string, string>,
    powerShell: boolean): readonly string[] {
    const sender = message.sender;
    const author = Object.isNull(sender) ? message.teammateName ?? message.author : Resources.formatSender(sender, titles.get(sender.chatId) ?? null);
    const lines: string[] = [];
    let status = MessagesCommand.statusOf(message, known);
    let start = message.startedAt ?? message.createdAt;
    for (const { details, steer } of ReplyDivision.partsOf(message, known)) {
      const text = MessagesCommand.describe(message.id, details, powerShell);
      const end = Object.isNull(steer) ? message.endedAt : ReplyDivision.steeredAtOf(steer);
      if (lines.length === 0 || text.length > 0)
        lines.push(Resources.formatMessage(message, status, author, Resources.formatPeriod(start, end), text));
      if (Object.isNull(steer))
        break;
      lines.push(...listed.has(steer.id) ? MessagesCommand.linesOf(steer, listed, known, titles, powerShell)
        : [Resources.formatSteerElsewhere(steer.sequence)]);
      status = Resources.continuedStatus;
      start = ReplyDivision.steeredAtOf(steer);
    }
    return lines;
  }

  private static describe(messageId: string, details: readonly MessageDetail[], powerShell: boolean): string {
    const text = details.filter(t => MessagesCommand.isText(t))
      .map(t => MessagesCommand.textOf(messageId, t, powerShell))
      .join(Resources.paragraphSeparator);
    const notes = details.flatMap(t => MessagesCommand.notesOf(messageId, t, powerShell));
    return [text, ...notes].filter(t => t.length > 0).join(Resources.wordSeparator);
  }

  private static isShown(detail: MessageDetail): boolean {
    return MessagesCommand.isText(detail) || detail.cuts.length > 0 || detail.clips.some(t => t.length > ProtocolResources.contentClipLength);
  }

  private static isText(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.Text || detail.kind === DetailKind.Error;
  }

  private static statusOf(message: Message, known: readonly Message[]): string {
    const into = ReplyDivision.steeredIntoOf(message);
    if (!Object.isNull(into))
      return Resources.formatSteeredStatus(message.status, known.find(t => t.id === into)?.sequence ?? null);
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
