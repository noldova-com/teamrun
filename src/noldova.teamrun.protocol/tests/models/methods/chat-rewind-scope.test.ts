/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatRewindScope } from "@noldova/teamrun.protocol";

@TestClass
export class ChatRewindScopeTests {
  @TestMethod
  public roundTripsHowManyRepliesGoAndWhyTheWholeFolderComesBack(): void {
    const json = { wholeFolderReason: "A removed reply took no checkpoint.", replies: 3 };

    const value = ChatRewindScope.fromJson(json);

    Assert.areEqual("A removed reply took no checkpoint.", value.wholeFolderReason);
    Assert.areEqual(3, value.replies);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual(JSON.stringify({ wholeFolderReason: null, replies: null }), JSON.stringify(ChatRewindScope.fromJson({ wholeFolderReason: null }).toJson()));
  }

  @TestMethod
  public rejectsAMissingOrInvalidReasonWithItsPath(): void {
    Assert.areEqual("$.wholeFolderReason", Assert.throws(() => ChatRewindScope.fromJson({}), JsonException).path);
    Assert.areEqual("$.wholeFolderReason", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: 1 }), JsonException).path);
    Assert.areEqual("$.replies", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, replies: "3" }), JsonException).path);
  }
}
