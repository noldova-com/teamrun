/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type SqlConnection, SqlQuery } from "@noldova/context.data.sql";

import type { IClock } from "../../interfaces/i-clock.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { Resources } from "../../resources.js";
import type { DiskRoom } from "../disk-room.js";
import { StepPace } from "../step-pace.js";
import type { QuietTime } from "./quiet-time.js";
import type { SpaceMove } from "./space-move.js";
import { SpaceReturn } from "./space-return.js";

export class SpaceMover implements AsyncDisposable {
  private readonly connection: SqlConnection;
  private readonly moves: readonly SpaceMove[];
  private readonly giving: SpaceMove;
  private readonly findBackupAsync: () => Promise<Date | null>;
  private readonly openedAt: Date;
  private readonly quiet: QuietTime;
  private readonly room: DiskRoom;
  private readonly log: ILog | null;
  private readonly timer: ITimer;
  private readonly pace: StepPace;
  private readonly stop: AbortController = new AbortController();
  private running: Promise<void> | null = null;
  private lastFailure: string | null = null;

  public constructor(connection: SqlConnection, moves: readonly SpaceMove[], findBackupAsync: () => Promise<Date | null>, openedAt: Date, quiet: QuietTime,
    room: DiskRoom, log: ILog | null, timer: ITimer, clock?: IClock) {
    this.connection = connection;
    this.moves = moves;
    this.giving = new SpaceReturn(connection);
    this.findBackupAsync = findBackupAsync;
    this.openedAt = openedAt;
    this.quiet = quiet;
    this.room = room;
    this.log = log;
    this.timer = timer;
    this.pace = new StepPace(timer, clock);
  }

  public start(ready: Promise<void> = Promise.resolve()): void {
    this.running ??= this.runAsync(ready, this.stop.signal);
  }

  public async whenEndedAsync(): Promise<void> {
    await this.running;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.stop.abort();
    await this.running;
  }

  private async runAsync(ready: Promise<void>, signal: AbortSignal): Promise<void> {
    try {
      await SpaceMover.untilStoppedAsync(() => ready, signal);
      await this.whenBackedUpAsync(signal);
      for (const move of this.moves)
        await this.finishAsync(move, signal);
      await this.finishAsync(this.giving, signal);
    }
    catch (error) {
      if (!signal.aborted)
        this.log?.write(Resources.formatSpaceNotMoved(Resources.formatDatabaseFailure(error)));
    }
  }

  private async finishAsync(move: SpaceMove, signal: AbortSignal): Promise<void> {
    let isLeft = true;
    while (isLeft)
      isLeft = await this.takeStepAsync(move, signal);
  }

  private async takeStepAsync(move: SpaceMove, signal: AbortSignal): Promise<boolean> {
    await this.quiet.whenQuietAsync(signal);
    signal.throwIfAborted();
    this.room.require();
    const started = this.pace.now();
    if (!await this.giving.moveNextAsync() && !await move.moveNextAsync())
      return false;
    const elapsed = this.pace.now() - started;
    if (await this.isReplyRunningAsync())
      await this.timer.delayAsync(Resources.busyMoveRest, signal);
    else
      await this.pace.restAsync(elapsed, signal);
    return true;
  }

  private async whenBackedUpAsync(signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    if (!Object.isNull(await this.readAsync(Resources.moveStarted)))
      return;
    const since = await this.sinceAsync();
    for (let madeAt = await this.lookAsync(signal); Object.isNull(madeAt) || madeAt.getTime() < since; madeAt = await this.lookAsync(signal))
      await this.timer.delayAsync(Resources.backupWait, signal);
    await this.connection.executeAsync(new SqlQuery(Resources.setSpaceMoveValue, [Resources.moveStarted, 1]));
  }

  private async lookAsync(signal: AbortSignal): Promise<Date | null> {
    try {
      return await SpaceMover.untilStoppedAsync(this.findBackupAsync, signal);
    }
    catch (error) {
      signal.throwIfAborted();
      const failure = Resources.formatBackupNotFound(Resources.formatDatabaseFailure(error));
      if (failure !== this.lastFailure)
        this.log?.write(failure);
      this.lastFailure = failure;
      return null;
    }
  }

  private static async untilStoppedAsync<T>(workAsync: () => Promise<T>, signal: AbortSignal): Promise<T> {
    signal.throwIfAborted();
    const stopped = Promise.withResolvers<never>();
    const stop = (): void => stopped.reject(signal.reason);
    signal.addEventListener(Resources.abortEvent, stop);
    try {
      return await Promise.race([workAsync(), stopped.promise]);
    }
    finally {
      signal.removeEventListener(Resources.abortEvent, stop);
    }
  }

  private async sinceAsync(): Promise<number> {
    const known = await this.readAsync(Resources.moveSince);
    if (!Object.isNull(known))
      return known;
    const since = Math.floor(this.openedAt.getTime() / Resources.millisecondsPerSecond) * Resources.millisecondsPerSecond;
    await this.connection.executeAsync(new SqlQuery(Resources.setSpaceMoveValue, [Resources.moveSince, since]));
    return since;
  }

  private async readAsync(name: string): Promise<number | null> {
    const [row] = await this.connection.queryAsync(new SqlQuery(Resources.selectSpaceMoveValue, [name]));
    return row?.readInteger(Resources.valueColumn) ?? null;
  }

  private async isReplyRunningAsync(): Promise<boolean> {
    return (await this.connection.queryAsync(new SqlQuery(Resources.selectAnyOpenReply))).length > 0;
  }
}
