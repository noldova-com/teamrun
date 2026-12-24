/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, StepPace } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

@TestClass
export class StepPaceTests {
  @TestMethod
  public sizesTheNextStepByTheLastOnesPaceAtMostTwiceItAndTheLargestAndAtLeastTheSmallest(): void {
    const aim = Resources.reclaimStepMilliseconds;

    Assert.areEqual(200, StepPace.next(100, 10, 1_000, 0));
    Assert.areEqual(150, StepPace.next(100, 10, 150, 0));
    Assert.areEqual(100, StepPace.next(100, 10, 1_000, aim));
    Assert.areEqual(25, StepPace.next(100, 10, 1_000, aim * 4));
    Assert.areEqual(10, StepPace.next(10, 10, 1_000, aim * 4));
  }

  @TestMethod
  public async restsForSeveralTimesTheStepsOwnTimeSoTheThreadIsFreeMostOfTheTime(): Promise<void> {
    const timer = new ManualTimer();
    let isRested = false;

    const resting = new StepPace(timer).restAsync(10, new AbortController().signal).then(() => isRested = true);
    timer.advance(10 * Resources.reclaimRestFactor - 1);
    await new Promise(resolve => setImmediate(resolve));
    const isRestedEarly = isRested;
    timer.advance(1);
    await resting;

    Assert.isTrue(Resources.reclaimRestFactor >= 3);
    Assert.isFalse(isRestedEarly);
  }

  @TestMethod
  public async sharesTheThreadForAsLongAsTheStepTookAndNoLongerThanTheLimit(): Promise<void> {
    const timer = new ManualTimer();
    const pace = new StepPace(timer);
    let isOver = false;

    const sharing = pace.shareAsync(9.2).then(() => isOver = true);
    timer.advance(9);
    await StepPace.yieldAsync();
    const isOverEarly = isOver;
    timer.advance(1);
    await sharing;
    const slept = pace.shareAsync(8 * 60 * 60 * 1_000);
    timer.advance(Resources.reclaimRestLimit);
    await slept;

    Assert.isFalse(isOverEarly);
    Assert.areEqual(0, timer.pending);
  }

  @TestMethod
  public async hearsAStopThatArrivesWhileItLetsTheEventLoopTurnAndWaitsForNothingWithoutASignal(): Promise<void> {
    const stop = new AbortController();
    let isTurned = false;
    setImmediate(() => isTurned = true);

    await StepPace.hearStopAsync();
    const isTurnedWithoutSignal = isTurned;
    await StepPace.hearStopAsync(stop.signal);
    setImmediate(() => stop.abort());

    await Assert.throwsAsync(() => StepPace.hearStopAsync(stop.signal), DOMException);
    Assert.areEqual("false true", `${String(isTurnedWithoutSignal)} ${String(isTurned)}`);
  }

  @TestMethod
  public async restsNoLongerThanItsLimitAfterAStepTheComputerSleptIn(): Promise<void> {
    const timer = new ManualTimer();

    const resting = new StepPace(timer).restAsync(8 * 60 * 60 * 1_000, new AbortController().signal);
    timer.advance(Resources.reclaimRestLimit);
    await resting;

    Assert.areEqual(0, timer.pending);
    Assert.areEqual(30_000, Resources.reclaimRestLimit);
  }

  @TestMethod
  public async endsARestAtOnceWhenStoppedAndPassesOnATimersOwnFailure(): Promise<void> {
    const timer = new ManualTimer();
    const stop = new AbortController();
    const resting = new StepPace(timer).restAsync(10, stop.signal);
    stop.abort();
    await resting;
    const failing = new ManualTimer();
    failing.delayAsync = () => Promise.reject(new Error("The timer failed."));

    Assert.areEqual(0, timer.pending);
    await Assert.throwsAsync(() => new StepPace(failing).restAsync(10, new AbortController().signal), Error);
  }
}
