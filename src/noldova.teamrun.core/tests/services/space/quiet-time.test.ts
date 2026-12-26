/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { QuietTime, Resources, StepPace } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { SettableClock } from "../../fixtures/settable-clock.fixture.js";

@TestClass
export class QuietTimeTests {
  @TestMethod
  public async isQuietAtOnceWhileThePersonHasDoneNothing(): Promise<void> {
    const timer = new ManualTimer();

    await new QuietTime(timer).whenQuietAsync(new AbortController().signal);

    Assert.areEqual(0, timer.begun);
  }

  @TestMethod
  public async waitsWhileWhatThePersonAskedForRunsAndAWhileAfterItsEnd(): Promise<void> {
    const timer = new ManualTimer();
    const clock = new SettableClock();
    const quiet = new QuietTime(timer, clock);
    const { promise, resolve } = Promise.withResolvers<string>();
    let isQuiet = false;

    const asked = quiet.disturbAsync(() => promise);
    const waiting = quiet.whenQuietAsync(new AbortController().signal).then(() => isQuiet = true);
    await QuietTimeTests.passAsync(timer, clock, Resources.quietMilliseconds);
    const isQuietWhileItRuns = isQuiet;
    resolve("answer");
    const answer = await asked;
    await QuietTimeTests.passAsync(timer, clock, Resources.quietMilliseconds - 1);
    const isQuietEarly = isQuiet;
    await QuietTimeTests.passAsync(timer, clock, Resources.quietMilliseconds);
    await waiting;

    Assert.areEqual("answer", answer);
    Assert.isFalse(isQuietWhileItRuns);
    Assert.isFalse(isQuietEarly);
  }

  @TestMethod
  public async waitsAfterWhatThePersonAskedForFailedToo(): Promise<void> {
    const timer = new ManualTimer();
    const quiet = new QuietTime(timer, new SettableClock());
    const failure = new Error("Not found.");

    const thrown = await Assert.throwsAsync(() => quiet.disturbAsync(() => Promise.reject(failure)), Error);
    const stop = new AbortController();
    const waiting = quiet.whenQuietAsync(stop.signal);
    const pending = timer.pending;
    stop.abort(failure);
    const ended = await Assert.throwsAsync(() => waiting, Error);

    Assert.areEqual(failure, thrown);
    Assert.areEqual(1, pending);
    Assert.areEqual(failure, ended);
  }

  private static async passAsync(timer: ManualTimer, clock: SettableClock, milliseconds: number): Promise<void> {
    clock.time += milliseconds;
    timer.advance(milliseconds);
    await StepPace.yieldAsync();
  }
}
