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
import { ChatListMark, ChatListPartParams } from "@noldova/teamrun.protocol";

@TestClass
export class ChatListPartParamsTests {
  @TestMethod
  public roundTripsAProjectWithAPlaceAndNeitherThroughJson(): void {
    const json = { projectId: "prj-1", after: { updatedAt: "2026-12-27T06:00:00.000Z", id: "chat-1" } };
    const first = { projectId: null, after: null };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(ChatListPartParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify(first), JSON.stringify(ChatListPartParams.fromJson(first).toJson()));
    Assert.areEqual(JSON.stringify(first), JSON.stringify(new ChatListPartParams(null).toJson()));
  }

  @TestMethod
  public rejectsABlankProjectAndADamagedPlace(): void {
    const mark = new ChatListMark("2026-12-27T06:00:00.000Z", "chat-1");

    Assert.throws(() => new ChatListPartParams(" ", mark), ArgumentException);
    Assert.areEqual("$.projectId", Assert.throws(() => ChatListPartParams.fromJson({ projectId: String.empty, after: null }), JsonException).path);
    Assert.areEqual("$.after.id", Assert.throws(() => ChatListPartParams.fromJson({ projectId: null, after: { updatedAt: "2026" } }), JsonException).path);
  }
}
