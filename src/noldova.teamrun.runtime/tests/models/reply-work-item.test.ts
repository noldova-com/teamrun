/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RunningReply } from "@noldova/teamrun.core";
import { type IReplyRuns, ReplyWork } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

class OneRun implements IReplyRuns {
  public readonly activeRunCount: number = 1;
  public readonly runningReplies: readonly RunningReply[] = [new RunningReply("m1", "Ada")];

  public onLastingWorkChanged(): () => void {
    return () => undefined;
  }

  public waitForIdle(): Promise<void> {
    return new Promise<void>(() => undefined);
  }
}

@TestClass
export class ReplyWorkItemTests {
  @TestMethod
  public keepsItsWorkUntilItIsCountedOtherwiseAndEndsItOnceDisposed(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const work = new ReplyWork(context, new OneRun());

    work.onEvent();
    work.onEvent();
    const begunOnce = context.beganWork;
    const counted = context.countedWork.join();
    work.setWaiting(new Set(["m1"]));
    work.onEvent();
    const begunAgain = context.beganWork;
    const uncounted = context.countedWork.length;
    const open = [...context.openWork].join();
    work[Symbol.dispose]();

    Assert.areEqual(1, begunOnce);
    Assert.areEqual("reply", counted);
    Assert.areEqual(2, begunAgain);
    Assert.areEqual(0, uncounted);
    Assert.areEqual("Ada is replying.", open);
    Assert.areEqual(0, context.openWork.size);
  }
}
