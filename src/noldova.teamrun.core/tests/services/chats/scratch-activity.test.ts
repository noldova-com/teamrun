/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ScratchActivity } from "@noldova/teamrun.core";

@TestClass
export class ScratchActivityTests {
  private static readonly signal: AbortSignal = new AbortController().signal;

  @TestMethod
  public async holdsAFolderForACleaningOnlyOnceEveryRunOfItsChatLeft(): Promise<void> {
    const activity = new ScratchActivity();
    const first = await activity.enterAsync("c1", ScratchActivityTests.signal);
    const second = await activity.enterAsync("c1", ScratchActivityTests.signal);

    first();
    first();
    Assert.isNull(activity.tryClean("c1"));
    const other = activity.tryClean("c2");
    Assert.isNotNull(other);
    second();
    const release = activity.tryClean("c1");

    Assert.isNotNull(release);
    Assert.isNull(activity.tryClean("c1"));
    release();
    const third = await activity.enterAsync("c1", ScratchActivityTests.signal);
    second();
    Assert.isTrue(activity.isUsed("c1"));
    third();
    Assert.isFalse(activity.isUsed("c1"));
  }

  @TestMethod
  public async letsAWaitingRunInOnceTheCleaningEndsAndTheNextCleaningWaitsForIt(): Promise<void> {
    const activity = new ScratchActivity();
    const release = activity.tryClean("c1");
    let isIn = false;
    const entering = activity.enterAsync("c1", ScratchActivityTests.signal).then(t => {
      isIn = true;
      return t;
    });
    await new Promise(setImmediate);
    Assert.isFalse(isIn);

    release?.();
    const leave = await entering;
    Assert.isNull(activity.tryClean("c1"));
    leave();

    Assert.isNotNull(activity.tryClean("c1"));
  }

  @TestMethod
  public async letsAnAbortedRunGoOnToItsEndWhileTheCleaningStillHolds(): Promise<void> {
    const activity = new ScratchActivity();
    const release = activity.tryClean("c1");
    const stop = new AbortController();
    const entering = activity.enterAsync("c1", stop.signal);
    stop.abort();
    const leave = await entering;
    (await activity.enterAsync("c1", stop.signal))();

    release?.();
    Assert.isNull(activity.tryClean("c1"));
    leave();
    Assert.isNotNull(activity.tryClean("c1"));
  }

  @TestMethod
  public async letsOnlyTheRunsWithNoSignalOfTheirOwnThatWaitNowInWhenTheEngineStops(): Promise<void> {
    const activity = new ScratchActivity();
    const release = activity.tryClean("c1");
    const waiting = activity.enterAsync("c1");
    activity.releaseWaiting();
    const leave = await waiting;
    let isIn = false;
    const later = activity.enterAsync("c1").then(t => {
      isIn = true;
      return t;
    });
    await new Promise(setImmediate);
    const wasIn = isIn;

    release?.();
    leave();
    (await later)();

    Assert.isFalse(wasIn);
    Assert.isNotNull(activity.tryClean("c1"));
  }
}
