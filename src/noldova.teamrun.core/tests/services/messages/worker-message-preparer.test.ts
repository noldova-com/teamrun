/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, StoredValues, WorkerMessagePreparer } from "@noldova/teamrun.core";

import { LongReply } from "../../fixtures/long-reply.fixture.js";

@TestClass
export class WorkerMessagePreparerTests {
  @TestMethod
  public async preparesOnAWorkerWhatItWouldHere(): Promise<void> {
    using preparer = new WorkerMessagePreparer(Resources.storedValueLength);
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
  public async failsWithTheWorkersOwnFailureAndStartsAnotherForTheNextMessage(): Promise<void> {
    using preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const signal = new AbortController().signal;

    const failure = await Assert.throwsAsync(() => preparer.prepareAsync("{", signal), Error);
    const next = await preparer.prepareAsync(LongReply.jsonOf("m1"), signal);

    Assert.isTrue(failure.message.length > 0);
    Assert.areEqual(1, next.contents.length);
  }

  @TestMethod
  public async endsAtOnceWhenItIsStopped(): Promise<void> {
    using preparer = new WorkerMessagePreparer(Resources.storedValueLength);
    const stop = new AbortController();
    const prepared = Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), stop.signal), Error);

    stop.abort();

    Assert.areEqual("AbortError", (await prepared).name);
  }
}
