/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getEventListeners } from "node:events";

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageWorkerException, Resources, StoredValues, WorkerMessagePreparer } from "@noldova/teamrun.core";

import { FailingWorkerStart } from "../../fixtures/failing-worker-start.fixture.js";
import { HeldPreparation } from "../../fixtures/held-preparation.fixture.js";
import { LongReply } from "../../fixtures/long-reply.fixture.js";
import { WorkerWatch } from "../../fixtures/worker-watch.fixture.js";

@TestClass
export class WorkerMessagePreparerTests {
  @TestMethod
  public async failsWithTheWorkersOwnFailureAndPreparesTheNextMessageAsItWouldHere(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const signal = new AbortController().signal;
    const json = LongReply.jsonOf("m1");

    const failure = await Assert.throwsAsync(() => preparer.prepareAsync("{", signal), Error);
    const prepared = await preparer.prepareAsync(json, signal);

    Assert.isTrue(failure.message.length > 0);
    Assert.areEqual(JSON.stringify(new StoredValues().prepare(json)), JSON.stringify(prepared));
    Assert.areEqual(1, prepared.contents.length);
    Assert.areEqual(0, getEventListeners(signal, "abort").length);
  }

  @TestMethod
  public async readsAnAnswerForAMessageWithNothingToStore(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const json = LongReply.jsonOf("m1", "short");
    const here = new StoredValues().prepare(json);
    using _ = new WorkerWatch(t => void t.emit("message", structuredClone(here)));

    const prepared = await preparer.prepareAsync(json, new AbortController().signal);

    Assert.areEqual(JSON.stringify(here), JSON.stringify(prepared));
    Assert.areEqual(0, prepared.contents.length);
    Assert.isNull(prepared.storedLength);
  }

  @TestMethod
  public async endsAtOnceWhenItIsStopped(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const stop = new AbortController();
    const prepared = Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), stop.signal), Error);

    stop.abort();

    Assert.areEqual("AbortError", (await prepared).name);
    Assert.areEqual("AbortError", (await Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), stop.signal), Error)).name);
  }

  @TestMethod
  public async neverEndsAWorkerThatHasBegunAndWaitsForItsEnd(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    for (const isStopped of [false, true]) {
      const stop = new AbortController();
      const exits: number[] = [];
      let ends = 0;
      using _ = new WorkerWatch(t => {
        const end = t.terminate.bind(t);
        t.terminate = () => {
          ends += 1;
          return end();
        };
        t.once("exit", code => exits.push(code));
        if (isStopped)
          t.prependOnceListener("message", () => stop.abort());
      });

      const outcome = await preparer.prepareAsync(LongReply.jsonOf("m1"), stop.signal).then(t => String(t.contents.length), (error: Error) => error.name);

      Assert.areEqual(isStopped ? "AbortError" : "1", outcome);
      Assert.areEqual(0, ends);
      Assert.areEqual("0", exits.join());
    }
  }

  @TestMethod
  public async neverEndsAWorkerInTheMiddleOfItsPreparation(): Promise<void> {
    const stop = new AbortController();
    using held = new HeldPreparation();
    const { outcome } = await held.startAsync(new WorkerMessagePreparer(Resources.storedValueLength), stop.signal);
    await held.loadAsync();
    await held.whenEnteredAsync();

    stop.abort();
    held.release();

    Assert.areEqual("AbortError", await outcome);
    Assert.areEqual(Resources.workerPreparing, held.stateAtEntry);
    Assert.areEqual(0, held.ends);
    Assert.areEqual(0, await held.whenExitedAsync());
  }

  @TestMethod
  public async preparesNothingOnceItWasStoppedBeforeTheWorkerBegan(): Promise<void> {
    const stop = new AbortController();
    using held = new HeldPreparation();
    const { outcome } = await held.startAsync(new WorkerMessagePreparer(Resources.storedValueLength), stop.signal);

    stop.abort();
    const stopped = await outcome;
    held.release();
    await held.loadAsync();
    const code = await held.whenExitedAsync();

    Assert.areEqual("AbortError", stopped);
    Assert.areEqual(1, held.ends);
    Assert.areEqual(0, code);
    Assert.isFalse(held.isEntered);
  }

  @TestMethod
  public async goesOnWithoutAWorkerThatNeverEnds(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength, 1);
    let releases = 0;
    using _ = new WorkerWatch(t => {
      const release = t.unref.bind(t);
      t.unref = () => {
        releases += 1;
        release();
      };
      t.prependOnceListener("message", () => t.removeAllListeners("exit"));
    });

    const prepared = await preparer.prepareAsync(LongReply.jsonOf("m1"), new AbortController().signal);

    Assert.areEqual(1, prepared.contents.length);
    Assert.areEqual(1, releases);
  }

  @TestMethod
  public async leavesNothingOnTheSignalWhenItsWorkerCannotStart(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const signal = new AbortController().signal;
    const failures: string[] = [];
    using _ = new FailingWorkerStart("no more threads");

    for (let i = 0; i < 2; i++)
      failures.push((await Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), signal), Error)).message);

    Assert.areEqual("no more threads,no more threads", failures.join());
    Assert.areEqual(0, getEventListeners(signal, "abort").length);
  }

  @TestMethod
  public async failsWhenTheWorkerEndsWithoutAnAnswer(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    using _ = new WorkerWatch(t => void t.terminate());

    const failure = await Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), new AbortController().signal), MessageWorkerException);

    Assert.areEqual("MessageWorkerException", failure.name);
    Assert.areEqual(Resources.workerEndedUnanswered, failure.message);
  }

  @TestMethod
  public async refusesAnAnswerThatIsNoPreparedMessage(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    using _ = new WorkerWatch(t => void t.emit("message", { json: "{}", storedLength: null, contents: [{ hash: "a", length: "1", data: "" }] }));

    const failure = await Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), new AbortController().signal), JsonException);

    Assert.isTrue(failure.message.includes("length"), failure.message);
  }
}
