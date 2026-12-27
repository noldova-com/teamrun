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
  public roundTripsWhatARewindRemovesPutsBackAndKeeps(): void {
    const json = { wholeFolderReason: "A removed reply took no checkpoint.", replies: 3, noRestoreReason: "No copy.", keepsSession: false,
      lostSessionTitle: "Ana will forget this chat.", lostSessionReason: "Ana starts again.",
      startReason: "It goes back to the first message." };

    const value = ChatRewindScope.fromJson(json);

    Assert.areEqual("A removed reply took no checkpoint.", value.wholeFolderReason);
    Assert.areEqual("3 No copy. false Ana will forget this chat. Ana starts again. It goes back to the first message.",
      `${value.replies} ${value.noRestoreReason} ${value.keepsSession} ${value.lostSessionTitle} ${value.lostSessionReason} ${value.startReason}`);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(value.toJson()));
    Assert.areEqual(JSON.stringify({ wholeFolderReason: null, replies: null, noRestoreReason: null, keepsSession: null, lostSessionTitle: null,
      lostSessionReason: null, startReason: null }),
      JSON.stringify(ChatRewindScope.fromJson({ wholeFolderReason: null }).toJson()));
    Assert.isNull(ChatRewindScope.fromJson(new ChatRewindScope(null).toJson()).keepsSession);
  }

  @TestMethod
  public rejectsAMissingOrInvalidReasonWithItsPath(): void {
    Assert.areEqual("$.wholeFolderReason", Assert.throws(() => ChatRewindScope.fromJson({}), JsonException).path);
    Assert.areEqual("$.wholeFolderReason", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: 1 }), JsonException).path);
    Assert.areEqual("$.replies", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, replies: "3" }), JsonException).path);
    Assert.areEqual("$.noRestoreReason", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, noRestoreReason: 1 }), JsonException).path);
    Assert.areEqual("$.keepsSession", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, keepsSession: "yes" }), JsonException).path);
    Assert.areEqual("$.lostSessionTitle", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, lostSessionTitle: 1 }),
      JsonException).path);
    Assert.areEqual("$.lostSessionReason", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, lostSessionReason: 1 }),
      JsonException).path);
    Assert.areEqual("$.startReason", Assert.throws(() => ChatRewindScope.fromJson({ wholeFolderReason: null, startReason: 1 }), JsonException).path);
  }
}
