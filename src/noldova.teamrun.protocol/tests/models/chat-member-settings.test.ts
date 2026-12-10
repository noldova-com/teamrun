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
import { ChatMemberSettings } from "@noldova/teamrun.protocol";

@TestClass
export class ChatMemberSettingsTests {
  @TestMethod
  public roundTripsThroughJsonAndNamesABadValuesPath(): void {
    const settings = new ChatMemberSettings("opus", "high", "fast");

    const read = ChatMemberSettings.fromJson(settings.toJson());
    const bad = Assert.throws(() => ChatMemberSettings.fromJson({ model: 3, effort: null }, "$.settings"), JsonException);

    Assert.areEqual(JSON.stringify(settings.toJson()), JSON.stringify(read.toJson()));
    Assert.areEqual("$.settings.model", bad.path);
  }
}
