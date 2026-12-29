/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { ChatWork, ErrorCode, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import { Resources } from "../../resources.js";
import type { RunningWork } from "./running-work.js";
import type { SessionReminders } from "./session-reminders.js";

export class ChatWorkReader {
  private readonly messages: IMessagesService;
  private readonly running: RunningWork;
  private readonly reminders: SessionReminders;
  private readonly nameOf: IEngineCallbacks["nameOf"];

  public constructor(messages: IMessagesService, running: RunningWork, reminders: SessionReminders, nameOf: IEngineCallbacks["nameOf"]) {
    this.messages = messages;
    this.running = running;
    this.reminders = reminders;
    this.nameOf = nameOf;
  }

  public async readAsync(chatId: string): Promise<ChatWork> {
    const { repliers, askers } = await this.repliesAsync(chatId);
    const [reminder] = (await this.reminders.readAsync(chatId)).reminders;
    return new ChatWork(repliers, askers, (await this.running.runningTasksAsync(chatId)).length, reminder?.dueAt ?? null);
  }

  public async requireNoneAsync(chatId: string): Promise<void> {
    ChatWorkReader.requireEmpty(chatId, await this.readAsync(chatId));
  }

  public async requireNoRepliesAsync(chatId: string, transaction: SqlTransaction): Promise<void> {
    ChatWorkReader.requireEmpty(chatId, await this.repliesAsync(chatId, transaction));
  }

  private async repliesAsync(chatId: string, transaction?: SqlTransaction): Promise<ChatWork> {
    const open = (await this.messages.listOpenAsync(transaction)).filter(t => t.chatId === chatId && t.author === MessageAuthor.Provider);
    const askers = new Set(open.filter(t => t.status === MessageStatus.AwaitingApproval).map(t => this.nameOf(t)));
    const repliers = new Set(open.map(t => this.nameOf(t)));
    return new ChatWork([...repliers.difference(askers)], [...askers], 0, null);
  }

  private static requireEmpty(chatId: string, work: ChatWork): void {
    if (!work.isEmpty)
      throw new ServiceException(ErrorCode.Conflict, Resources.formatChatWorkGoesOn(work), [chatId]);
  }
}
