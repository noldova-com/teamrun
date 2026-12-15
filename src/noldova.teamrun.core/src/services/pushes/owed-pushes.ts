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
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { NodeTimer } from "../node-timer.js";
import type { PushRecorder } from "./push-recorder.js";

export class OwedPushes {
  private readonly context: DatabaseContext;
  private readonly recorder: PushRecorder;
  private readonly remotes: IPushRemotes;
  private readonly log: ILog;
  private readonly timer: ITimer;

  public constructor(context: DatabaseContext, recorder: PushRecorder, remotes: IPushRemotes, log: ILog, timer: ITimer = new NodeTimer()) {
    this.context = context;
    this.recorder = recorder;
    this.remotes = remotes;
    this.log = log;
    this.timer = timer;
  }

  public async runAsync(signal: AbortSignal): Promise<void> {
    try {
      while (!signal.aborted) {
        const isReady = this.remotes.isReady;
        if (isReady)
          await this.settleAsync(signal);
        await this.timer.delayAsync(isReady ? Resources.owedPushesWait : Resources.pushRemotesWait, signal);
      }
    }
    catch (error) {
      if (!signal.aborted)
        this.log.write(Resources.formatEarlierPushesNotRead(Resources.formatDatabaseFailure(error)));
    }
  }

  private async settleAsync(signal: AbortSignal): Promise<void> {
    for (const owed of await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedPushes))) {
      if (signal.aborted)
        return;
      await this.recorder.settleAsync(owed.readString(Resources.messageIdColumn));
    }
  }
}
