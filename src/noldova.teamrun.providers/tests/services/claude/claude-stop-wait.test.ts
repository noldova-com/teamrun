/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { ClaudeStopWait } from "../../../src/services/claude/claude-stop-wait.js";

@TestClass
export class ClaudeStopWaitTests {
  @TestMethod
  public async endsOnceForItsLatestStartAndNeverAfterAStop(): Promise<void> {
    const ended: string[] = [];
    const latest = Promise.withResolvers<void>();
    const wait = new ClaudeStopWait(5);
    const stopped = new ClaudeStopWait(1);
    stopped.start(() => ended.push("stopped"));
    stopped.stop();
    stopped.stop();

    wait.start(() => ended.push("first"));
    wait.start(() => {
      ended.push("latest");
      latest.resolve();
    });
    await latest.promise;

    Assert.areEqual(JSON.stringify(["latest"]), JSON.stringify(ended));
  }

  @TestMethod
  public async startsOnceItsSignalAbortsAndFollowsOnlyTheLatestSignalUntilItStops(): Promise<void> {
    const ended: string[] = [];
    const latest = Promise.withResolvers<void>();
    const earlier = new AbortController();
    const signal = new AbortController();
    const left = new AbortController();
    const wait = new ClaudeStopWait(5);
    const stopped = new ClaudeStopWait(1);
    stopped.follow(left.signal, () => ended.push("stopped"));
    stopped.stop();
    left.abort();

    wait.follow(earlier.signal, () => ended.push("earlier"));
    wait.follow(signal.signal, () => {
      ended.push("latest");
      latest.resolve();
    });
    earlier.abort();
    signal.abort();
    await latest.promise;

    Assert.areEqual(JSON.stringify(["latest"]), JSON.stringify(ended));
  }
}
