/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, SecretWait, SecretWaitNotice, SecretWaitStoppedException } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

@TestClass
export class SecretWaitTests {
  @TestMethod
  public async givesAReadsAnswerOrFailureAndSaysNothingWhenItComesWithinTwoSecondsAsync(): Promise<void> {
    const timer = new ManualTimer();
    const told: string[] = [];
    const wait = new SecretWait(new AbortController().signal, SecretWaitTests.notice(told, timer));

    const read = await wait.awaitAsync(Promise.resolve("value"));
    const failed = await Assert.throwsAsync(() => wait.awaitAsync(Promise.reject(new Error("The keyring is closed."))), Error);
    await SecretWaitTests.afterMicrotasksAsync();
    const pending = timer.pending;
    timer.advance(Resources.secretWaitDelay);
    await SecretWaitTests.afterMicrotasksAsync();

    Assert.areEqual("value|The keyring is closed.|0", `${read}|${failed.message}|${pending}`);
    Assert.areEqual(0, told.length);
  }

  @TestMethod
  public async saysWhatItWaitsForAfterTwoSecondsAndEndsAtAStopWithoutTheAnswerAsync(): Promise<void> {
    const timer = new ManualTimer();
    const told: string[] = [];
    const stop = new AbortController();
    const wait = new SecretWait(stop.signal, SecretWaitTests.notice(told, timer));
    const reading = Promise.withResolvers<string>();

    const waiting = Assert.throwsAsync(() => wait.awaitAsync(reading.promise), SecretWaitStoppedException);
    timer.advance(Resources.secretWaitDelay - 1);
    await SecretWaitTests.afterMicrotasksAsync();
    const early = told.length;
    timer.advance(1);
    await SecretWaitTests.afterMicrotasksAsync();
    stop.abort();
    const stopped = await waiting;
    reading.reject(new Error("The keyring is closed."));
    await SecretWaitTests.afterMicrotasksAsync();

    Assert.areEqual(0, early);
    Assert.areEqual(Resources.keyringWaiting, told.join("|"));
    Assert.areEqual(`SecretWaitStoppedException ${Resources.secretWaitStopped}`, `${stopped.name} ${stopped.message}`);
  }

  @TestMethod
  public async waitsForAReadAndEndsAtAStopWithoutAReplyToSayItInAsync(): Promise<void> {
    const stop = new AbortController();
    const wait = new SecretWait(stop.signal);

    const read = await wait.awaitAsync(Promise.resolve("value"));
    const waiting = Assert.throwsAsync(() => wait.awaitAsync(new Promise(() => undefined)), SecretWaitStoppedException);
    stop.abort();

    Assert.areEqual(`value|${Resources.secretWaitStopped}`, `${read}|${(await waiting).message}`);
  }

  @TestMethod
  public async endsAtOnceWhenItsTurnWasStoppedBeforeAndSaysNothingAsync(): Promise<void> {
    const timer = new ManualTimer();
    const told: string[] = [];
    const wait = new SecretWait(AbortSignal.abort(), SecretWaitTests.notice(told, timer));

    await Assert.throwsAsync(() => wait.untilStoppedAsync(new Promise(() => undefined)), SecretWaitStoppedException);
    timer.advance(Resources.secretWaitDelay);
    await SecretWaitTests.afterMicrotasksAsync();

    Assert.areEqual(0, told.length);
  }

  private static notice(told: string[], timer: ManualTimer): SecretWaitNotice {
    return new SecretWaitNotice(t => {
      told.push(t);
      return Promise.resolve();
    }, null, timer, "linux");
  }

  private static afterMicrotasksAsync(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
  }
}
