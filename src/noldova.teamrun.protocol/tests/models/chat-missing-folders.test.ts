/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatMissingFolders } from "@noldova/teamrun.protocol";

@TestClass
export class ChatMissingFoldersTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { chatId: "c1", missing: ["E:/api", "E:/docs"] };
    const result = ChatMissingFolders.fromJson(json);

    Assert.areEqual("c1 E:/api,E:/docs", `${result.chatId} ${result.missing.join(",")}`);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(result.toJson()));
  }

  @TestMethod
  public rejectsABlankChatOrFolderAndReportsMissingFieldsWithTheirPath(): void {
    Assert.throws(() => new ChatMissingFolders(" ", []), ArgumentException);
    Assert.throws(() => new ChatMissingFolders("c1", [" "]), ArgumentException);
    Assert.areEqual("$.missing", Assert.throws(() => ChatMissingFolders.fromJson({ chatId: "c1" }), JsonException).path);
  }
}
