/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatFindHit } from "@noldova/teamrun.protocol";

@TestClass
export class ChatFindHitTests {
  @TestMethod
  public roundTripsThroughJsonAndNamesABadValuesPath(): void {
    const hit = new ChatFindHit("c1", "p1", "Release notes", ["Alice", "Bob"], "2026-12-10T08:00:00.000Z", true);
    const { isArchived, ...older } = hit.toJson();

    const read = ChatFindHit.fromJson(hit.toJson());
    const bad = Assert.throws(() => ChatFindHit.fromJson({ ...hit.toJson(), teammateNames: [3] }, "$.hits.0"), JsonException);

    Assert.areEqual(JSON.stringify(hit.toJson()), JSON.stringify(read.toJson()));
    Assert.areEqual("$.hits.0.teammateNames.0", bad.path);
    Assert.areEqual("true,true,false", [isArchived, read.isArchived, ChatFindHit.fromJson(older).isArchived].join());
    Assert.areEqual("$.isArchived", Assert.throws(() => ChatFindHit.fromJson({ ...older, isArchived: "yes" }), JsonException).path);
  }
}
