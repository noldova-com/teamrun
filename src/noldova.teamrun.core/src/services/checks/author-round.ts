/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { type Message, MessageIdParams, MessageSender, MessageSendParams, type MessageSendResult, MessageStatus } from "@noldova/teamrun.protocol";

import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import { WorkCheckException } from "../../exceptions/work-check.exception.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { CheckerFault } from "../../models/checker-fault.js";
import type { RunningCheck } from "../../models/running-check.js";
import { Resources } from "../../resources.js";
import { CheckQuestions } from "./check-questions.js";

export class AuthorRound {
  private readonly callbacks: IEngineCallbacks;
  private readonly timer: ITimer;
  private readonly running: RunningCheck;
  private readonly reply: Message;

  public constructor(callbacks: IEngineCallbacks, timer: ITimer, running: RunningCheck, reply: Message) {
    this.callbacks = callbacks;
    this.timer = timer;
    this.running = running;
    this.reply = reply;
  }

  public async askAsync(faults: readonly CheckerFault[]): Promise<Message> {
    const { signal, check: { writer } } = this.running;
    const [answer] = (await this.sendAsync(faults)).replies;
    if (Object.isUndefined(answer))
      throw new WorkCheckException(Resources.formatWorkCheckGone(writer));
    try {
      for (;;) {
        const now = await this.callbacks.requireMessageAsync(answer.id);
        if (now.status === MessageStatus.Completed)
          return now;
        if (!Object.isNull(now.endedAt))
          throw new WorkCheckException(Resources.formatWorkCheckRoundBroken(writer));
        signal.throwIfAborted();
        await this.timer.delayAsync(Resources.workCheckWait, signal);
      }
    }
    finally {
      if (signal.aborted)
        await this.callbacks.cancelAsync(new MessageIdParams(answer.id)).catch(() => undefined);
    }
  }

  private async sendAsync(faults: readonly CheckerFault[]): Promise<MessageSendResult> {
    const { signal, check: { chatId, checker, checkerId } } = this.running;
    const params = new MessageSendParams(chatId, CheckQuestions.fixesShown(faults), null, null, [], [], this.reply.teammateId);
    const sender = new MessageSender(chatId, checkerId, checker);
    for (;;) {
      try {
        return await this.callbacks.sendMessageAsync(params, CheckQuestions.fixesAsked(checker, faults), null, signal, sender);
      }
      catch (error) {
        if (!(error instanceof ReplyInProgressException))
          throw error;
        signal.throwIfAborted();
        await this.timer.delayAsync(Resources.workCheckWait, signal);
      }
    }
  }
}
