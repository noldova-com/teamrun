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
import { type Event, EventName, ModelListSource } from "@noldova/teamrun.protocol";

@TestClass
export class ModelListWaitsTests {
  @TestMethod
  public async namesAListFromTwoSecondsOnUntilItsLastReadEndsAsync(): Promise<void> {
    const timer = new ManualTimer();
    const events: Event[] = [];
    const waits = new ModelListWaits({ publish: t => events.push(t) }, timer);
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    const wait = waits.waitOf(new ModelListSource("a1", null));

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

    Assert.areEqual("|a1|a1|", [early, both, one, waits.list()].map(t => t.map(u => u.providerId).join()).join("|"));
    Assert.areEqual("key", read);
    Assert.areEqual(`${EventName.ModelListWaitsChanged} [{"providerId":"a1","workingDirectory":null}]|${EventName.ModelListWaitsChanged} []`, events.map(t => `${t.name} ${JSON.stringify(t.payload)}`).join("|"));
  }

  @TestMethod
  public async tellsTheListsOfOneProviderApartByTheirFolderAsync(): Promise<void> {
    const timer = new ManualTimer();
    const events: Event[] = [];
    const waits = new ModelListWaits({ publish: t => events.push(t) }, timer);
    const plain = Promise.withResolvers<void>();
    const inFolder = Promise.withResolvers<void>();

    waits.waitOf(new ModelListSource("a1", null)).watch(plain.promise);
    waits.waitOf(new ModelListSource("a1", "/work")).watch(inFolder.promise);
    timer.advance(Resources.secretWaitDelay);
    await ModelListWaitsTests.afterMicrotasksAsync();
    const both = waits.list().map(t => t.workingDirectory);
    plain.resolve();
    await ModelListWaitsTests.afterMicrotasksAsync();
    const one = waits.list().map(t => t.workingDirectory);
    inFolder.resolve();
    await ModelListWaitsTests.afterMicrotasksAsync();

    Assert.areEqual(JSON.stringify([[null, "/work"], ["/work"], 0, 4]), JSON.stringify([both, one, waits.list().length, events.length]));
  }

  @TestMethod
  public async saysNothingOfAReadThatEndsWithinTwoSecondsOrOfOtherWorkAsync(): Promise<void> {
    const timer = new ManualTimer();
    const events: Event[] = [];
    const wait = new ModelListWaits({ publish: t => events.push(t) }, timer).waitOf(new ModelListSource("a1", null));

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
