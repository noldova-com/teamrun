/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { ChainDeadline } from "./chain-deadline.fixture.js";

@TestClass
export class ChainDeadlineTests {
  @TestMethod
  public async returnsOnceTheWorkEndsBeforeItsDeadlineWithoutDescribingOrStopping(): Promise<void> {
    const calls: string[] = [];

    await new ChainDeadline(60_000, 60_000).endedAsync(Promise.resolve(), () => {
      calls.push("describe");

      return Promise.resolve("");
    }, () => {
      calls.push("stop");

      return Promise.resolve();
    });

    Assert.areEqual(0, calls.length);
  }

  @TestMethod
  public async describesThenStopsAndFailsAtItsDeadlineWhenNoWorkEnds(): Promise<void> {
    const calls: string[] = [];

    const failure = await Assert.throwsAsync(() => new ChainDeadline(1, 60_000).endedAsync(new Promise<void>(() => undefined), () => {
      calls.push("describe");

      return Promise.resolve("Turns: 3");
    }, () => {
      calls.push("stop");

      return Promise.resolve();
    }), Error);

    Assert.areEqual("No work ended within 1 ms.\nTurns: 3", failure.message);
    Assert.areEqual("describe stop", calls.join(" "));
  }

  @TestMethod
  public async addsAStopThatStallsPastItsOwnDeadlineAfterTheDescription(): Promise<void> {
    const failure = await Assert.throwsAsync(() => new ChainDeadline(1, 1).endedAsync(new Promise<void>(() => undefined), () => Promise.resolve("Turns: 3"),
      () => new Promise<void>(() => undefined)), Error);

    Assert.areEqual("No work ended within 1 ms.\nTurns: 3\nThe part's deactivation didn't end within 1 ms.", failure.message);
  }

  @TestMethod
  public async addsAStopThatFailsAfterTheDescription(): Promise<void> {
    const failure = await Assert.throwsAsync(() => new ChainDeadline(1, 60_000).endedAsync(new Promise<void>(() => undefined), () => Promise.resolve("Turns: 3"),
      () => Promise.reject(new Error("Locked."))), Error);

    Assert.areEqual("No work ended within 1 ms.\nTurns: 3\nThe part's deactivation failed: Error: Locked.", failure.message);
  }

  @TestMethod
  public async stopsThePartAndKeepsTheDeadlineWhenTheDescriptionFails(): Promise<void> {
    let stopped = 0;

    const failure = await Assert.throwsAsync(() => new ChainDeadline(1, 60_000).endedAsync(new Promise<void>(() => undefined), () => Promise.reject(new Error("No list.")),
      () => {
        stopped++;

        return Promise.resolve();
      }), Error);

    Assert.areEqual("No work ended within 1 ms.\nThe description failed: Error: No list.", failure.message);
    Assert.areEqual(1, stopped);
  }

  @TestMethod
  public async passesOnTheWorksOwnFailureWithoutStopping(): Promise<void> {
    let stopped = 0;

    const failure = await Assert.throwsAsync(() => new ChainDeadline(60_000, 60_000).endedAsync(Promise.reject(new Error("Broke.")), () => Promise.resolve(""), () => {
      stopped++;

      return Promise.resolve();
    }), Error);

    Assert.areEqual("Broke.", failure.message);
    Assert.areEqual(0, stopped);
  }
}
