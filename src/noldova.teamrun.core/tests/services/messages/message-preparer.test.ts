/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessagePreparer, Resources, StoredValues } from "@noldova/teamrun.core";

import { ControlledPreparer } from "../../fixtures/controlled-preparer.fixture.js";
import { LongReply } from "../../fixtures/long-reply.fixture.js";

@TestClass
export class MessagePreparerTests {
  @TestMethod
  public async handsOnOnlyALongMessage(): Promise<void> {
    const worker = new ControlledPreparer();
    const preparer = new MessagePreparer(new StoredValues(), worker);
    const signal = new AbortController().signal;
    const short = LongReply.jsonOf("m1");
    const long = LongReply.jsonOf("m2", "x".repeat(Resources.directPreparationLength));

    const here = await preparer.prepareAsync(short, signal);
    const before = worker.count;
    const there = await preparer.prepareAsync(long, signal);

    Assert.areEqual(0, before);
    Assert.areEqual(1, worker.count);
    Assert.areEqual(JSON.stringify(new StoredValues().prepare(short)), JSON.stringify(here));
    Assert.areEqual(JSON.stringify(new StoredValues().prepare(long)), JSON.stringify(there));
  }

  @TestMethod
  public async countsAMessagesBytesNotItsCharacters(): Promise<void> {
    const worker = new ControlledPreparer();
    const preparer = new MessagePreparer(new StoredValues(), worker);
    const signal = new AbortController().signal;
    const left = Resources.directPreparationLength - Buffer.byteLength(LongReply.jsonOf("m1", String.empty));
    const text = "\u6587".repeat(Math.floor(left / 3)) + "x".repeat(left % 3);
    const longest = LongReply.jsonOf("m1", text);
    const longer = LongReply.jsonOf("m1", `${text}x`);

    await preparer.prepareAsync(longest, signal);
    const before = worker.count;
    await preparer.prepareAsync(longer, signal);

    Assert.areEqual(Resources.directPreparationLength, Buffer.byteLength(longest));
    Assert.isTrue(longer.length < Resources.directPreparationLength / 2);
    Assert.areEqual(0, before);
    Assert.areEqual(1, worker.count);
  }

  @TestMethod
  public async rejectsForAMessageThatIsNoJsonAndOnceItIsStopped(): Promise<void> {
    const worker = new ControlledPreparer();
    const preparer = new MessagePreparer(new StoredValues(), worker);
    const stop = new AbortController();

    const failure = await Assert.throwsAsync(() => preparer.prepareAsync("{", stop.signal), Error);
    stop.abort();
    const stopped = await Assert.throwsAsync(() => preparer.prepareAsync(LongReply.jsonOf("m1"), stop.signal), Error);

    Assert.isTrue(failure.message.length > 0);
    Assert.areEqual("AbortError", stopped.name);
    Assert.areEqual(0, worker.count);
  }
}
