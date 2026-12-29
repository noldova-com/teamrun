/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChatArchiveParams, ChatIdParams } from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";

@TestClass
export class ArchiveChatCommandTests {
  @TestMethod
  @TestData(false)
  @TestData(true)
  public async archivesAChatAndAsksForItAnywayOnlyWhenTold(anyway: boolean): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.chatArchive", () => null);

    const result = await context.runAsync("teamrun.archiveChat", { chatId: "c1", ...anyway ? { anyway } : {} });

    Assert.areEqual("Archived chat c1.", result.text);
    const sent = ChatArchiveParams.fromJson(context.payloadsOf("teamrun.chatArchive")[0]);
    Assert.areEqual(["c1", anyway].join(), [sent.chatId, sent.anyway].join());
  }

  @TestMethod
  public async takesAChatBack(): Promise<void> {
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.chatUnarchive", () => null);

    const result = await context.runAsync("teamrun.unarchiveChat", { chatId: "c1" });

    Assert.areEqual("Took chat c1 back from the archive.", result.text);
    Assert.areEqual("c1", ChatIdParams.fromJson(context.payloadsOf("teamrun.chatUnarchive")[0]).chatId);
  }
}
