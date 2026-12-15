/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";

import type { ILog } from "../../interfaces/i-log.js";
import type { IPushRemotes } from "../../interfaces/i-push-remotes.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { MessagesService } from "../messages/messages.service.js";
import { NodeTimer } from "../node-timer.js";
import { StepPace } from "../step-pace.js";
import type { PushRecorder } from "./push-recorder.js";

export class EarlierPushes {
  private readonly context: DatabaseContext;
  private readonly messages: MessagesService;
  private readonly recorder: PushRecorder;
  private readonly remotes: IPushRemotes;
  private readonly log: ILog;
  private readonly timer: ITimer;
  private readonly pace: StepPace;

  public constructor(context: DatabaseContext, messages: MessagesService, recorder: PushRecorder, remotes: IPushRemotes, log: ILog,
    timer: ITimer = new NodeTimer()) {
    this.context = context;
    this.messages = messages;
    this.recorder = recorder;
    this.remotes = remotes;
    this.log = log;
    this.timer = timer;
    this.pace = new StepPace(timer);
  }

  public async runAsync(signal: AbortSignal): Promise<void> {
    try {
      while (!signal.aborted) {
        const position = await this.positionAsync();
        if (Object.isNull(position))
          return;
        if (!this.remotes.isReady) {
          await this.timer.delayAsync(Resources.pushRemotesWait, signal);
          continue;
        }
        const started = performance.now();
        await this.stepAsync(position, signal);
        await this.pace.restAsync(performance.now() - started, signal);
      }
    }
    catch (error) {
      if (!signal.aborted)
        this.log.write(Resources.formatEarlierPushesNotRead(Resources.formatDatabaseFailure(error)));
    }
  }

  private async positionAsync(): Promise<string | null> {
    const [owed] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectEarlierPushes));
    return owed?.readString(Resources.positionColumn) ?? null;
  }

  private async stepAsync(position: string, signal: AbortSignal): Promise<void> {
    const connection = this.context.database.connection;
    const rows = await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectEarlierReplies, [position, Resources.earlierRepliesStep],
      MessageReach.none));
    for (const row of rows) {
      if (signal.aborted)
        return;
      const id = row.readString(Resources.idColumn);
      if (row.readInteger(Resources.mayPushColumn) === 1)
        await this.recordAsync(id);
      await connection.executeAsync(new SqlQuery(Resources.advanceEarlierPushes, [id]));
    }
    if (rows.length === 0)
      await connection.executeAsync(new SqlQuery(Resources.forgetEarlierPushes));
  }

  private async recordAsync(messageId: string): Promise<void> {
    try {
      const reply = await this.messages.findAsync(messageId);
      if (!Object.isNull(reply))
        await this.recorder.recordAsync(reply);
    }
    catch (error) {
      this.log.write(Resources.formatPushesNotRecorded(messageId, Resources.formatFailureKind(error)));
    }
  }
}
