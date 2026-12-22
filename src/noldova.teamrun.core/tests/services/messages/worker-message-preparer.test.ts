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
import { LongReply } from "../../fixtures/long-reply.fixture.js";
import { WorkerWatch } from "../../fixtures/worker-watch.fixture.js";

@TestClass
export class WorkerMessagePreparerTests {
  @TestMethod
  public async preparesOnAWorkerWhatItWouldHere(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const signal = new AbortController().signal;
    const json = LongReply.jsonOf("m1");

    const prepared = await preparer.prepareAsync(json, signal);
    const short = await preparer.prepareAsync(LongReply.jsonOf("m2", "short"), signal);

    Assert.areEqual(JSON.stringify(new StoredValues().prepare(json)), JSON.stringify(prepared));
    Assert.areEqual(1, prepared.contents.length);
    Assert.areEqual(0, short.contents.length);
    Assert.isNull(short.storedLength);
  }

  @TestMethod
  public async failsWithTheWorkersOwnFailureAndPreparesTheNextMessage(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const signal = new AbortController().signal;

    const failure = await Assert.throwsAsync(() => preparer.prepareAsync("{", signal), Error);
    const next = await preparer.prepareAsync(LongReply.jsonOf("m1"), signal);

    Assert.isTrue(failure.message.length > 0);
    Assert.areEqual(1, next.contents.length);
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
  public async leavesNothingOnTheSignalWhenItsWorkerCannotStart(): Promise<void> {
    const preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const signal = new AbortController().signal;
    const failures: string[] = [];
    {
      using _ = new FailingWorkerStart("no more threads");
      for (let i = 0; i < 2; i++)
        failures.push((await Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), signal), Error)).message);
    }

    const left = getEventListeners(signal, "abort").length;
    const next = await preparer.prepareAsync(LongReply.jsonOf("m1"), signal);

    Assert.areEqual("no more threads,no more threads", failures.join());
    Assert.areEqual(0, left);
    Assert.areEqual(1, next.contents.length);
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
