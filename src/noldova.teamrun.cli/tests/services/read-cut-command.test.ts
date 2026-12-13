/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { UsageException } from "@noldova/desktop.cli";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ContentClip, CutRange, MessageContentReadParams } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class ReadCutCommandTests {
  @TestMethod
  public async readsACutFromAnOffsetAndSaysWhereToReadOnOrThatItEnded(): Promise<void> {
    const path = ContentClip.pathOf(["payload", "cells"]);
    const ranges = [new CutRange([0, 1, 2], 3, false), new CutRange({ a: "long", b: 2 }, 1_002, true, [new ContentClip(ContentClip.pathOf(["payload", "a"]), 300_000)])];
    const answers = [...ranges];
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.messageCutRead", () => answers.shift()?.toJson() ?? null);

    const first = await context.runAsync("teamrun.readCut", { messageId: "m1", path, detail: 3 });
    const last = await context.runAsync("teamrun.readCut", { messageId: "m1", path: ContentClip.pathOf(["payload"]), detail: 3, offset: 1_000 });

    Assert.areEqual("[0,1,2]\n[entries 0 to 2. Read on with --offset 3.]", first.text);
    Assert.areEqual("{\"a\":\"long\",\"b\":2}\n[entries 1,000 to 1,001. Its long strings show their first characters; "
      + "read them with teamrun teamrun read-content m1 '$.\"payload\".\"a\"' --detail 3. This is the end.]",
      last.text);
    Assert.areEqual(JSON.stringify(ranges[0]?.toJson()), JSON.stringify(first.value));
    const params = context.payloadsOf("teamrun.messageCutRead").map(t => MessageContentReadParams.fromJson(t));
    Assert.areEqual(`m1 3 ${path} 0|m1 3 $."payload" 1000`, params.map(t => `${t.messageId} ${String(t.sequence)} ${t.path} ${String(t.offset)}`).join("|"));
  }

  @TestMethod
  public async refusesADetailThatIsntAWholeNumber(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();

    await Assert.throwsAsync(() => context.runAsync("teamrun.readCut", { messageId: "m1", path: "$.\"payload\"", detail: 1.5 }), UsageException);
    Assert.areEqual(0, context.requests.length);
  }
}
