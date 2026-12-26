/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SecretWaitNotice } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import { RecordingLog } from "../fixtures/recording-log.fixture.js";

@TestClass
export class SecretWaitNoticeTests {
  @TestMethod
  public async namesTheWindowToAnswerOnEachSystemAsync(): Promise<void> {
    const told: string[] = [];
    for (const platform of ["darwin", "linux", "win32"]) {
      const timer = new ManualTimer();
      const notice = new SecretWaitNotice(t => {
        told.push(t);
        return Promise.resolve();
      }, null, timer, platform);
      const telling = notice.tellAfterDelayAsync(new AbortController().signal);
      timer.advance(Resources.secretWaitDelay);
      await telling;
    }

    Assert.areEqual([Resources.keychainWaiting, Resources.keyringWaiting, Resources.secretWaiting].join("|"), told.join("|"));
  }

  @TestMethod
  public async tellsOnceForWaitsAtTheSameTimeAndAfterEachOtherAsync(): Promise<void> {
    const timer = new ManualTimer();
    let told = 0;
    const notice = new SecretWaitNotice(() => {
      told += 1;
      return Promise.resolve();
    }, null, timer);
    const signal = new AbortController().signal;

    const together = Promise.all([notice.tellAfterDelayAsync(signal), notice.tellAfterDelayAsync(signal)]);
    timer.advance(Resources.secretWaitDelay);
    await together;
    await notice.tellAfterDelayAsync(signal);

    Assert.areEqual("1 0", `${told} ${timer.pending}`);
  }

  @TestMethod
  public async writesALineAndNeverFailsWhenTheReplyCantSayItAsync(): Promise<void> {
    const signal = new AbortController().signal;
    const log = new RecordingLog();
    for (const taken of [log, null]) {
      const timer = new ManualTimer();
      const telling = new SecretWaitNotice(() => Promise.reject(new TypeError("The reply is gone.")), taken, timer).tellAfterDelayAsync(signal);
      timer.advance(Resources.secretWaitDelay);
      await telling;
    }

    Assert.areEqual(Resources.formatSecretWaitNotTold(Resources.formatFailureKind(new TypeError("The reply is gone."))), log.lines.join("|"));
  }
}
