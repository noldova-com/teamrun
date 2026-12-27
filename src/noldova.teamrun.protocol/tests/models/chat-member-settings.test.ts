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

  @TestMethod
  public fillsEachSettingLeftOutFromTheTeammatesOwn(): void {
    const own = new ChatMemberSettings("opus", "high", "fast");
    const chosen = [new ChatMemberSettings("haiku", null), new ChatMemberSettings(null, "low"), new ChatMemberSettings(null, null, "standard")];

    const used = chosen.map(t => t.filledFrom(own));

    Assert.areEqual("haiku high fast,opus low fast,opus high standard", used.map(t => [t.model, t.effort, t.speed].join(" ")).join());
  }

  @TestMethod
  public keepsTheProviderOnlyWhenItHasOneAndRefusesABlankOne(): void {
    const elsewhere = new ChatMemberSettings(null, "low", null, "other");

    const read = ChatMemberSettings.fromJson(elsewhere.toJson());
    const own = new ChatMemberSettings("opus", null).toJson();
    const filled = new ChatMemberSettings(null, "low", null, "other").filledFrom(new ChatMemberSettings("opus", "high"));

    Assert.areEqual("other", read.providerId);
    Assert.areEqual(JSON.stringify({ model: "opus", effort: null, speed: null }), JSON.stringify(own));
    Assert.isNull(ChatMemberSettings.fromJson(own).providerId);
    Assert.areEqual("opus low other", [filled.model, filled.effort, filled.providerId].join(" "));
    Assert.throws(() => new ChatMemberSettings(null, null, null, " "), ArgumentException);
  }

  @TestMethod
  public leavesTheEffortAndSpeedToTheModelWhenItsDefaultsAreChosen(): void {
    const own = new ChatMemberSettings("opus", "high", "fast");
    const chosen = [new ChatMemberSettings("haiku", null, null, null, true), new ChatMemberSettings(null, null, null, null, false, true),
      new ChatMemberSettings("haiku", null, null, null, true, true)];

    const used = chosen.map(t => ChatMemberSettings.fromJson(t.toJson()).filledFrom(own));

    Assert.areEqual("haiku null fast,opus high null,haiku null null", used.map(t => [t.model, t.effort, t.speed].map(String).join(" ")).join());
    Assert.areEqual("true false,false true,true true", used.map(t => [t.usesDefaultEffort, t.usesDefaultSpeed].join(" ")).join());
    Assert.areEqual(JSON.stringify({ model: "haiku", effort: null, speed: null, usesDefaultEffort: true }), JSON.stringify(chosen[0]?.toJson()));
  }

  @TestMethod
  public refusesAValueTogetherWithTheModelsDefault(): void {
    const effort = Assert.throws(() => new ChatMemberSettings(null, "low", null, null, true), ArgumentException);
    const speed = Assert.throws(() => new ChatMemberSettings(null, null, "fast", null, false, true), ArgumentException);

    Assert.areEqual("usesDefaultEffort usesDefaultSpeed", [effort.parameterName, speed.parameterName].join(" "));
  }
}
