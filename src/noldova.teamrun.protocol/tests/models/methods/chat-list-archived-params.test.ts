/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatListArchivedParams, ChatListMark } from "@noldova/teamrun.protocol";

@TestClass
export class ChatListArchivedParamsTests {
  @TestMethod
  public roundTripsThroughJsonWithAndWithoutAPlaceToGoOnFrom(): void {
    const first = new ChatListArchivedParams();
    const next = new ChatListArchivedParams(new ChatListMark("t1", "chat-1"));

    Assert.areEqual(JSON.stringify({ after: null }), JSON.stringify(ChatListArchivedParams.fromJson(first.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(next.toJson()), JSON.stringify(ChatListArchivedParams.fromJson(next.toJson()).toJson()));
    Assert.areEqual("chat-1", ChatListArchivedParams.fromJson(next.toJson()).after?.id);
    Assert.throws(() => ChatListArchivedParams.fromJson({}), JsonException);
  }
}
