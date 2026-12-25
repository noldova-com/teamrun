/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ModelListWaits, Resources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { type Event, EventName } from "@noldova/teamrun.protocol";

@TestClass
export class ModelListWaitsTests {
  @TestMethod
  public async namesAProviderFromTwoSecondsOnUntilItsLastReadEndsAsync(): Promise<void> {
    const timer = new ManualTimer();
    const events: Event[] = [];
    const waits = new ModelListWaits({ publish: t => events.push(t) }, timer);
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    const wait = waits.waitOf("a1");

    const reading = wait.awaitAsync(first.promise);
    wait.watch(second.promise);
    timer.advance(Resources.secretWaitDelay - 1);
    await ModelListWaitsTests.afterMicrotasksAsync();
    const early = [...waits.list()];
    timer.advance(1);
    await ModelListWaitsTests.afterMicrotasksAsync();
    const both = [...waits.list()];
    first.resolve("key");
    const read = await reading;
    await ModelListWaitsTests.afterMicrotasksAsync();
    const one = [...waits.list()];
    second.reject(new Error("The keyring is closed."));
    await ModelListWaitsTests.afterMicrotasksAsync();

    Assert.areEqual("|a1|a1|", [early, both, one, waits.list()].map(t => t.join()).join("|"));
    Assert.areEqual("key", read);
    Assert.areEqual(`${EventName.ModelListWaitsChanged} ["a1"]|${EventName.ModelListWaitsChanged} []`, events.map(t => `${t.name} ${JSON.stringify(t.payload)}`).join("|"));
  }

  @TestMethod
  public async saysNothingOfAReadThatEndsWithinTwoSecondsOrOfOtherWorkAsync(): Promise<void> {
    const timer = new ManualTimer();
    const events: Event[] = [];
    const wait = new ModelListWaits({ publish: t => events.push(t) }, timer).waitOf("a1");

    const read = await wait.awaitAsync(Promise.resolve("key"));
    const failed = await Assert.throwsAsync(() => wait.awaitAsync(Promise.reject(new Error("The keyring is closed."))), Error);
    const work = wait.untilStoppedAsync(new Promise(() => undefined));
    await ModelListWaitsTests.afterMicrotasksAsync();
    const pending = timer.pending;
    timer.advance(Resources.secretWaitDelay);
    await ModelListWaitsTests.afterMicrotasksAsync();

    Assert.areEqual("key|The keyring is closed.|0|0", `${read}|${failed.message}|${pending}|${events.length}`);
    Assert.isDefined(work);
  }

  private static afterMicrotasksAsync(): Promise<void> {
    return new Promise(resolve => setImmediate(resolve));
  }
}
