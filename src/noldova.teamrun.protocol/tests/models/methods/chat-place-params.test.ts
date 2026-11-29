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
import { ChatPlace, ChatPlaceParams, OrganizationParent } from "@noldova/teamrun.protocol";

@TestClass
export class ChatPlaceParamsTests {
  @TestMethod
  public roundTripsAPlaceAndNoPlaceThroughJson(): void {
    const placed = new ChatPlaceParams("c1", new ChatPlace("org-1", OrganizationParent.teammate("grok")));
    const cleared = ChatPlaceParams.fromJson({ chatId: "c1", place: null });

    Assert.areEqual(JSON.stringify({ chatId: "c1", place: { organizationId: "org-1", parent: { kind: "Teammate", id: "grok" } } }),
      JSON.stringify(placed.toJson()));
    Assert.areEqual(JSON.stringify(placed.toJson()), JSON.stringify(ChatPlaceParams.fromJson(placed.toJson()).toJson()));
    Assert.isNull(cleared.place);
    Assert.areEqual(JSON.stringify({ chatId: "c1", place: null }), JSON.stringify(cleared.toJson()));
    Assert.areEqual("c1", cleared.conversationId);
  }

  @TestMethod
  public refusesABlankChatAndReportsAMalformedPlaceAtItsPath(): void {
    Assert.throws(() => new ChatPlaceParams(" ", null), ArgumentException);
    Assert.areEqual("$.chatId", Assert.throws(() => ChatPlaceParams.fromJson({ chatId: 7, place: null }), JsonException).path);
    Assert.areEqual("$.place", Assert.throws(() => ChatPlaceParams.fromJson({ chatId: "c1", place: 7 }), JsonException).path);
    Assert.areEqual("$.place.parent", Assert.throws(() => ChatPlaceParams.fromJson({ chatId: "c1", place: { organizationId: "org-1" } }),
      JsonException).path);
  }
}
