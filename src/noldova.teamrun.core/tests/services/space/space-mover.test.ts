/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection } from "@noldova/context.data.sql";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DiskRoom, type ITimer, QuietTime, Resources, SpaceMover } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { MessageStatus } from "@noldova/teamrun.protocol";

import { CountedMove } from "../../fixtures/counted-move.fixture.js";
import { MessageChangeHost } from "../../fixtures/message-change-host.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { SettableClock } from "../../fixtures/settable-clock.fixture.js";

@TestClass
export class SpaceMoverTests {
  private static readonly OPENED: Date = new Date("2026-12-26T18:00:00.900Z");
  private static readonly SAME_SECOND: Date = new Date("2026-12-26T18:00:00.000Z");
  private static readonly EARLIER: Date = new Date("2026-12-26T17:59:59.000Z");
  private static readonly LATER: Date = new Date("2026-12-27T18:00:00.000Z");

  @TestMethod
  public async takesNoStepBeforeABackupMadeSinceTheFirstStartPassedItsCheck(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 2);
    const answers: (Date | null)[] = [null, SpaceMoverTests.EARLIER, SpaceMoverTests.SAME_SECOND];
    const timer = new ManualTimer();
    const taken: number[] = [];

    await using mover = SpaceMoverTests.moverOf(host.connection, [move], async () => answers.shift() ?? null, timer);
    mover.start();
    for (let looked = 0; looked < 2; looked++) {
      await timer.delayed;
      taken.push(move.taken);
      timer.advance(Resources.backupWait);
    }
    await SpaceMoverTests.endAsync(mover, timer);

    Assert.areEqual("0,0", taken.join());
    Assert.areEqual(2, move.taken);
    Assert.areEqual(0, answers.length);
  }

  @TestMethod
  public async countsBackupsFromTheFirstStartOnAndAsksForNoneOnceItHasBegun(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 1);
    const timer = new ManualTimer();
    let asked = 0;

    await using first = SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(null), timer);
    first.start();
    await timer.delayed;
    await first[Symbol.asyncDispose]();
    const takenFirst = move.taken;
    await SpaceMoverTests.runAsync(SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(SpaceMoverTests.SAME_SECOND), new RecordedRests(), SpaceMoverTests.LATER));
    const takenSecond = move.taken;
    move.left = 2;
    await SpaceMoverTests.runAsync(SpaceMoverTests.moverOf(host.connection, [move], () => {
      asked++;
      return Promise.resolve(null);
    }, new RecordedRests()));

    Assert.areEqual(0, takenFirst);
    Assert.areEqual(1, takenSecond);
    Assert.areEqual(2, move.taken);
    Assert.areEqual(0, asked);
  }

  @TestMethod
  public async restsForSecondsAfterEachStepWhileAReplyRunsAndOnlyForTheStepsOwnTimeOtherwise(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await host.saveAsync("reply", 1);
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET status = ?", [MessageStatus.Running]));
    const move = SpaceMoverTests.moveOf(host, 2);
    const timer = new ManualTimer();

    await using mover = SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(SpaceMoverTests.LATER), timer);
    mover.start();
    await timer.delayed;
    const isShort = timer.pendingWithin(Resources.busyMoveRest - 1) > 0;
    const takenBefore = move.taken;
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET status = ?", [MessageStatus.Completed]));
    const next = timer.delayed;
    timer.advance(Resources.busyMoveRest);
    await next;
    const isShortWithoutReply = timer.pendingWithin(0) > 0;
    await SpaceMoverTests.endAsync(mover, timer);

    Assert.isFalse(isShort);
    Assert.areEqual(1, takenBefore);
    Assert.isTrue(isShortWithoutReply);
    Assert.areEqual(2, move.taken);
  }

  @TestMethod
  public async givesFreeSpaceBackBeforeTheNextRowsMoveAndAfterTheLast(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await SpaceMoverTests.freeAsync(host);
    const move = SpaceMoverTests.moveOf(host, 1);
    const freeAtMove: number[] = [];
    move.taking = async () => {
      freeAtMove.push(await SpaceMoverTests.countFreeAsync(host));
      await SpaceMoverTests.freeAsync(host);
    };
    const free = await SpaceMoverTests.countFreeAsync(host);

    await SpaceMoverTests.runAsync(SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(SpaceMoverTests.LATER), new RecordedRests()));

    Assert.isTrue(free > Resources.spaceReturnPages);
    Assert.areEqual("0", freeAtMove.join());
    Assert.areEqual(0, await SpaceMoverTests.countFreeAsync(host));
  }

  @TestMethod
  public async takesNoStepWhileThePersonDoesSomething(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 1);
    const timer = new ManualTimer();
    const clock = new SettableClock();
    const quiet = new QuietTime(timer, clock);
    const { promise, resolve } = Promise.withResolvers<void>();
    const typing = quiet.disturbAsync(() => promise);

    await using mover = SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(SpaceMoverTests.LATER), timer, SpaceMoverTests.OPENED, quiet);
    mover.start();
    await timer.delayed;
    const takenMeanwhile = move.taken;
    resolve();
    await typing;
    clock.time += Resources.quietMilliseconds;
    timer.advance(Resources.quietMilliseconds);
    await SpaceMoverTests.endAsync(mover, timer);

    Assert.areEqual(0, takenMeanwhile);
    Assert.areEqual(1, move.taken);
  }

  @TestMethod
  public async logsAStepThatFailsAndStartsOnlyOnce(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 1);
    move.failure = new Error("The disk is gone.");
    const log = new RecordingLog();

    await using mover = SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(SpaceMoverTests.LATER), new RecordedRests(), SpaceMoverTests.OPENED, undefined, log);
    mover.start();
    await mover.whenEndedAsync();
    mover.start();
    await mover.whenEndedAsync();

    Assert.areEqual(1, log.lines.length);
    Assert.isTrue(log.lines[0]?.startsWith("Older data wasn't moved into its smaller form: ") === true, log.lines.join());
  }

  @TestMethod
  public async looksForABackupAgainAfterALookThatFailedAndLogsTheSameReasonOnce(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 1);
    const log = new RecordingLog();
    const answers: (() => Promise<Date | null>)[] = [
      () => Promise.reject(new Error("The backups are being removed.")),
      () => Promise.reject(new Error("The backups are being removed.")),
      () => Promise.resolve(SpaceMoverTests.LATER)
    ];

    await SpaceMoverTests.runAsync(SpaceMoverTests.moverOf(host.connection, [move], () => answers.shift()?.() ?? Promise.resolve(null), new RecordedRests(),
      SpaceMoverTests.OPENED, undefined, log));

    Assert.areEqual(0, answers.length);
    Assert.areEqual(1, move.taken);
    Assert.areEqual(1, log.lines.length);
    Assert.isTrue(log.lines[0]?.startsWith("The backups couldn't be looked at before older data moves into its smaller form: ") === true, log.lines.join());
  }

  @TestMethod
  public async endsAtOnceWhenItIsStoppedWhileWhatItWaitsForNeverComes(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 1);
    const log = new RecordingLog();
    const looked = Promise.withResolvers<void>();
    const never = new Promise<never>(() => undefined);
    const waiting = SpaceMoverTests.moverOf(host.connection, [move], () => never, new RecordedRests(), SpaceMoverTests.OPENED, undefined, log);
    const looking = SpaceMoverTests.moverOf(host.connection, [move], () => {
      looked.resolve();
      return never;
    }, new RecordedRests(), SpaceMoverTests.OPENED, undefined, log);

    waiting.start(never);
    await waiting[Symbol.asyncDispose]();
    looking.start();
    await looked.promise;
    await looking[Symbol.asyncDispose]();

    Assert.areEqual(0, move.taken);
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async endsQuietlyWhenItIsStoppedAndWaitsForWhatComesFirst(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const move = SpaceMoverTests.moveOf(host, 1);
    const log = new RecordingLog();
    const { promise, resolve } = Promise.withResolvers<void>();

    await using mover = SpaceMoverTests.moverOf(host.connection, [move], () => Promise.resolve(SpaceMoverTests.LATER), new RecordedRests(), SpaceMoverTests.OPENED, undefined, log);
    await mover.whenEndedAsync();
    mover.start(promise);
    const stopping = mover[Symbol.asyncDispose]();
    resolve();
    await stopping;

    Assert.areEqual(0, move.taken);
    Assert.areEqual(0, log.lines.length);
  }

  private static async freeAsync(host: MessageChangeHost): Promise<void> {
    await host.connection.executeAsync(new SqlQuery("CREATE TABLE gone (text TEXT)"));
    await host.connection.executeAsync(new SqlQuery("INSERT INTO gone (text) VALUES (printf('%600000s', ''))"));
    await host.connection.executeAsync(new SqlQuery("DROP TABLE gone"));
  }

  private static async countFreeAsync(host: MessageChangeHost): Promise<number> {
    return (await host.connection.queryAsync(new SqlQuery(Resources.selectFreePages)))[0]?.readInteger(Resources.countColumn) ?? -1;
  }

  private static moveOf(host: MessageChangeHost, left: number): CountedMove {
    const move = new CountedMove(host.connection);
    move.left = left;
    return move;
  }

  private static moverOf(connection: SqlConnection, moves: readonly CountedMove[], findBackupAsync: () => Promise<Date | null>, timer: ITimer,
    openedAt: Date = SpaceMoverTests.OPENED, quiet: QuietTime = new QuietTime(timer), log: RecordingLog = new RecordingLog()): SpaceMover {
    return new SpaceMover(connection, moves, findBackupAsync, openedAt, quiet, new DiskRoom(process.cwd(), 0), log, timer, new SettableClock());
  }

  private static async runAsync(mover: SpaceMover): Promise<void> {
    await using running = mover;
    running.start();
    await running.whenEndedAsync();
  }

  private static async endAsync(mover: SpaceMover, timer: ManualTimer): Promise<void> {
    let isEnded = false;
    const ended = mover.whenEndedAsync().then(() => isEnded = true);
    while (!isEnded) {
      timer.advance(Resources.backupWait);
      await new Promise<void>(resolve => setImmediate(resolve));
    }
    await ended;
  }
}
