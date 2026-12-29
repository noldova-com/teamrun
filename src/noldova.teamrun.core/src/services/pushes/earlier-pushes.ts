/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";

import type { IBackgroundReader } from "../../interfaces/i-background.reader.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IPushRemotes } from "../../interfaces/i-push-remotes.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import { ConnectionReader } from "../connection.reader.js";
import type { DatabaseContext } from "../database-context.js";
import { NodeTimer } from "../node-timer.js";
import { StepPace } from "../step-pace.js";
import { KeptPushLogs } from "./kept-push-logs.js";
import { PushLogReader } from "./push-log.reader.js";
import type { PushRecorder } from "./push-recorder.js";

export class EarlierPushes {
  private readonly context: DatabaseContext;
  private readonly recorder: PushRecorder;
  private readonly remotes: IPushRemotes;
  private readonly log: ILog;
  private readonly background: IBackgroundReader;
  private readonly timer: ITimer;
  private readonly pace: StepPace;
  private readonly lookInterval: number;

  public constructor(context: DatabaseContext, recorder: PushRecorder, remotes: IPushRemotes, log: ILog,
    background: IBackgroundReader = new ConnectionReader(context), timer: ITimer = new NodeTimer(), lookInterval: number = Resources.pushLogsLookInterval) {
    this.context = context;
    this.recorder = recorder;
    this.remotes = remotes;
    this.log = log;
    this.background = background;
    this.timer = timer;
    this.pace = new StepPace(timer);
    this.lookInterval = lookInterval;
  }

  public async runAsync(signal: AbortSignal): Promise<void> {
    const logs = new KeptPushLogs();
    let reader = new PushLogReader(logs);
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
        if (!reader.isFresh(this.lookInterval))
          reader = new PushLogReader(logs);
        await this.stepAsync(position, reader, signal);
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

  private async stepAsync(position: string, reader: PushLogReader, signal: AbortSignal): Promise<void> {
    const connection = this.context.database.connection;
    const read = new MessageQuery(Resources.selectEarlierReplies, [position, Resources.earlierRepliesStep], MessageReach.none);
    const rows = await this.background.readAsync(read.query, signal);
    for (const row of rows) {
      if (signal.aborted)
        return;
      const id = row.readString(Resources.idColumn);
      if (row.readInteger(Resources.mayPushColumn) === 1)
        await this.recorder.settleAsync(id, reader);
      await connection.executeAsync(new SqlQuery(Resources.advanceEarlierPushes, [id]));
    }
    if (rows.length === 0)
      await connection.executeAsync(new SqlQuery(Resources.forgetEarlierPushes));
  }
}
