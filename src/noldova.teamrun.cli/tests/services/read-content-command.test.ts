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
import { ContentClip, ContentRange, MessageContentReadParams } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class ReadContentCommandTests {
  @TestMethod
  public async readsAStringFromAnOffsetUpToItsLengthAndSaysWhereToReadOnOrThatItEnded(): Promise<void> {
    const path = ContentClip.pathOf(["payload", "output"]);
    const answers = [new ContentRange("abcdef", 6, false), new ContentRange("ghijkl", 1_000_012, false), new ContentRange("xyz", 1_000_015, true)];
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.messageContentRead", () => answers.shift()?.toJson() ?? null);

    const first = await context.runAsync("teamrun.readContent", { messageId: "m1", path, detail: 2 });
    const part = await context.runAsync("teamrun.readContent", { messageId: "m1", path, detail: 2, offset: 1_000_006, length: 4 });
    const last = await context.runAsync("teamrun.readContent", { messageId: "m1", path, detail: 2, offset: 1_000_012, length: 0 });

    Assert.areEqual("abcdef\n[characters 0 to 6. Read on with --offset 6.]", first.text);
    Assert.areEqual("ghij\n[characters 1,000,006 to 1,000,010. Read on with --offset 1000010.]", part.text);
    Assert.areEqual("x\n[characters 1,000,012 to 1,000,013. Read on with --offset 1000013.]", last.text);
    Assert.areEqual(JSON.stringify(new ContentRange("ghij", 1_000_010, false).toJson()), JSON.stringify(part.value));
    const params = context.payloadsOf("teamrun.messageContentRead").map(t => MessageContentReadParams.fromJson(t));
    Assert.areEqual(`m1 2 ${path} 0|m1 2 ${path} 1000006|m1 2 ${path} 1000012`,
      params.map(t => `${t.messageId} ${String(t.sequence)} ${t.path} ${String(t.offset)}`).join("|"));
  }

  @TestMethod
  public async saysAStringEndedWhenItsWholeRangeFitsTheLength(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.messageContentRead", () => new ContentRange("tail", 10, true).toJson());

    const result = await context.runAsync("teamrun.readContent", { messageId: "m1", path: "$.\"text\"", detail: 0, offset: 6, length: 4 });

    Assert.areEqual("tail\n[characters 6 to 10. This is the end.]", result.text);
  }

  @TestMethod
  public async refusesADetailThatIsntAWholeNumber(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();

    await Assert.throwsAsync(() => context.runAsync("teamrun.readContent", { messageId: "m1", path: "$.\"text\"", detail: 1.5 }), UsageException);
    Assert.areEqual(0, context.requests.length);
  }
}
