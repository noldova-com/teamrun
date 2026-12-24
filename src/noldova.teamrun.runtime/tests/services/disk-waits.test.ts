/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SaveUnfinishedException } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { DiskWaits, Resources } from "@noldova/teamrun.runtime";

import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { RecordingDiskWaitNotice } from "../fixtures/recording-disk-wait-notice.fixture.js";

@TestClass
export class DiskWaitsTests {
  @TestMethod
  public async asksTheDiskAgainAfterEachPauseUntilItTakesTheChange(): Promise<void> {
    const timer = new ManualTimer();
    const waits = new DiskWaits(timer);
    let attempts = 0;
    const flushing = waits.flushAgainAsync(() => {
      attempts++;
      return attempts < 3 ? Promise.reject(new Error("The disk is full.")) : Promise.resolve();
    });
    const counts: number[] = [];

    for (let pause = 0; pause < 2; pause++) {
      await DiskWaitsTests.turnAsync();
      timer.advance(Resources.diskRetryPause - 1);
      await DiskWaitsTests.turnAsync();
      counts.push(attempts);
      timer.advance(1);
    }
    await flushing;

    Assert.areEqual("1,2", counts.join());
    Assert.areEqual(3, attempts);
  }

  @TestMethod
  public async asksOnceMoreForAChangeMadeWhileTheDiskIsAskedAndAnswersBothTogether(): Promise<void> {
    const waits = new DiskWaits(new ManualTimer());
    const attempts: PromiseWithResolvers<void>[] = [];
    const flushAsync = (): Promise<void> => {
      const attempt = Promise.withResolvers<void>();
      attempts.push(attempt);
      return attempt.promise;
    };
    let settled = 0;

    const first = waits.flushAgainAsync(flushAsync).then(() => settled++);
    const second = waits.flushAgainAsync(flushAsync).then(() => settled++);
    attempts[0]?.resolve();
    await DiskWaitsTests.turnAsync();
    const before = settled;
    attempts[1]?.resolve();
    await Promise.all([first, second]);
    const third = waits.flushAgainAsync(flushAsync);
    attempts[2]?.resolve();
    await third;

    Assert.areEqual(0, before);
    Assert.areEqual(3, attempts.length);
  }

  @TestMethod
  public async asksOnlyOnceMoreAndWithoutAPauseOnceTeamRunCloses(): Promise<void> {
    const timer = new ManualTimer();
    const waits = new DiskWaits(timer);
    let attempts = 0;
    const flushAsync = (): Promise<void> => {
      attempts++;
      return Promise.reject(new Error("The disk is full."));
    };
    const paused = timer.delayed;
    const failure = Assert.throwsAsync(() => waits.flushAgainAsync(flushAsync), SaveUnfinishedException);
    await paused;

    waits.close();
    const unfinished = await failure;
    const closed = attempts;
    await Assert.throwsAsync(() => waits.flushAgainAsync(flushAsync), SaveUnfinishedException);

    Assert.areEqual("TeamRun closed while a change waited for the disk: Error.", unfinished.message);
    Assert.areEqual(2, closed);
    Assert.areEqual(3, attempts);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async showsTheNoticeOnceForAllWaitsThatTakeLongAndHidesItAfterTheLast(): Promise<void> {
    const timer = new ManualTimer();
    const notice = new RecordingDiskWaitNotice();
    const waits = new DiskWaits(timer, notice);
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();

    const short = await waits.followAsync(Promise.resolve("short"), "a save");
    const following = [waits.followAsync(first.promise, "a save"), waits.followAsync(second.promise, "a save")];
    timer.advance(Resources.diskWaitNoticeDelay - 1);
    await DiskWaitsTests.turnAsync();
    const early = notice.calls.join();
    timer.advance(1);
    await DiskWaitsTests.turnAsync();
    const late = notice.calls.join();
    first.resolve("first");
    await following[0];
    const between = notice.calls.join();
    second.reject(new Error("The disk is gone."));
    const failure = await Assert.throwsAsync(() => Promise.all(following), Error);

    Assert.areEqual("short", short);
    Assert.areEqual("The disk is gone.", failure.message);
    Assert.areEqual("|show|show|show,hide", [early, late, between, notice.calls.join()].join("|"));
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async saysThatAStoppedMessageMayStillBeSentWhileItsReturnWaits(): Promise<void> {
    const timer = new ManualTimer();
    const notice = new RecordingDiskWaitNotice();
    const waits = new DiskWaits(timer, notice);
    const [save, returned, alone] = [Promise.withResolvers<void>(), Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const saving = waits.followAsync(save.promise, "a save");
    timer.advance(Resources.diskWaitNoticeDelay);
    await DiskWaitsTests.turnAsync();

    const returning = waits.followReturnAsync(returned.promise);
    const stopped = notice.calls.join();
    returned.resolve();
    await returning;
    const saved = notice.calls.join();
    save.resolve();
    await saving;
    const quick = waits.followReturnAsync(Promise.resolve());
    await quick;
    const quiet = notice.calls.splice(0).join();
    const only = waits.followReturnAsync(alone.promise);
    timer.advance(Resources.diskWaitNoticeDelay);
    await DiskWaitsTests.turnAsync();
    alone.resolve();
    await only;

    Assert.areEqual(["show,show may still send", "show,show may still send,show", "show,show may still send,show,hide", "show may still send,hide"].join("|"),
      [stopped, saved, quiet, notice.calls.join()].join("|"));
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async followsALongWaitWithNoNoticeToShow(): Promise<void> {
    const timer = new ManualTimer();
    const waits = new DiskWaits(timer);
    const work = Promise.withResolvers<string>();

    const following = waits.followAsync(work.promise, "a save");
    timer.advance(Resources.diskWaitNoticeDelay);
    await DiskWaitsTests.turnAsync();
    work.resolve("done");

    Assert.areEqual("done", await following);
  }

  @TestMethod
  public async tellsTheLogWhatWaitedOverASecondForTheDiskWhileItWaitsAndOnceItEnds(): Promise<void> {
    const timer = new ManualTimer();
    const log = new RecordingLog();
    const waits = new DiskWaits(timer, null, log);
    const [short, long] = [Promise.withResolvers<void>(), Promise.withResolvers<void>()];
    const following = [waits.followAsync(short.promise, "INSERT INTO chats"), waits.followAsync(long.promise, "INSERT INTO teammates")];

    timer.advance(Resources.slowSaveLimit - 1);
    short.resolve();
    await following[0];
    timer.advance(1);
    await DiskWaitsTests.turnAsync();
    const waiting = log.lines.join("|");
    timer.advance(4_200);
    long.resolve();
    await following[1];

    Assert.areEqual("database: INSERT INTO teammates has waited 1000 ms for the disk and still waits.", waiting);
    Assert.areEqual(`${waiting}|database: INSERT INTO teammates waited 5200 ms for the disk.`, log.lines.join("|"));
    Assert.areEqual(0, timer.pending);
  }

  private static turnAsync(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
  }
}
