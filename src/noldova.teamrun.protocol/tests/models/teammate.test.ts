/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatMemberSettings, Teammate, TeammateFallback, TeammateUpdateParams, Harness } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateTests {
  @TestMethod
  public avatarColorsFollowCreationOrderAndWrapWithoutUsingTheDefaultColor(): void {
    const teammates = ["h", "b", "f", "c", "a", "e", "d", "g"].map(id =>
      new Teammate(id, id, null, "provider", Harness.Provider, null, null, id === "h" ? "1" : "2", "3"));

    const colors = Teammate.colorsByCreation(teammates);

    const [first] = teammates;
    Assert.isDefined(first);
    Assert.areEqual(null, first.avatar(new Map())["color"]);
    Assert.areEqual(2, first.avatar(colors)["color"]);
    Assert.areEqual("h,a,b,c,d,e,f,g", [...colors.keys()].join());
    Assert.areEqual("2,3,4,5,6,7,8,2", [...colors.values()].join());
    Assert.areEqual("h,b,f,c,a,e,d,g", teammates.map(t => t.id).join());
  }

  @TestMethod
  public givesItsOwnSettingsForAChatWithNoneAndFillsWhatAChatLeavesOut(): void {
    const alice = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "opus", "high", "t", "t", "fast");

    const used = [alice.settingsWith(null), alice.settingsWith(new ChatMemberSettings(null, "low"))];

    Assert.areEqual("opus high fast,opus low fast", used.map(t => [t.model, t.effort, t.speed].join(" ")).join());
  }

  @TestMethod
  public answersInAChatOnTheProviderChosenThereWithoutItsOwnModelModeOrContextWindow(): void {
    const alice = new Teammate("id-1", "Alice", "Review", "own", Harness.Provider, "opus", "high", "t", "u", "fast", "plan", 1000, ["id-2"], true,
      [new TeammateFallback("spare", null)], false);
    const elsewhere = new ChatMemberSettings(null, "low", null, "other");

    const there = alice.inChat(elsewhere);
    const here = [null, new ChatMemberSettings("haiku", null), new ChatMemberSettings("haiku", null, null, "own")];

    Assert.areEqual(JSON.stringify(new Teammate("id-1", "Alice", "Review", "other", Harness.Provider, null, "low", "t", "u", null, null, null, ["id-2"], true,
      [new TeammateFallback("spare", null)], false).toJson()), JSON.stringify(there.toJson()));
    Assert.areEqual("true,true,true", here.map(t => alice.inChat(t) === alice).join(","));
    Assert.areEqual("true,false", [elsewhere, here[2] ?? null].map(t => alice.isOnAnotherProvider(t)).join(","));
    Assert.areEqual(JSON.stringify(elsewhere.toJson()), JSON.stringify(alice.settingsWith(elsewhere).toJson()));
    Assert.isTrue(there.inChat(elsewhere) === there);
    Assert.isNull(alice.ownEntry);
    Assert.areEqual("own,spare|spare", [there, alice].map(t => t.takeOvers.map(u => u.providerId).join(",")).join("|"));
    Assert.isTrue(there.takeOvers[0]?.equals(new TeammateFallback("own", alice.model, alice.effort)) === true);
    Assert.areEqual(0, new Teammate("id-3", "Bob", null, "own", Harness.Provider, null, null, "t", "u").inChat(elsewhere).takeOvers.length);
  }

  @TestMethod
  public preservesItsFieldsAndRejectsMalformedValues(): void {
    const value = new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z");
    const json = value.toJson();
    Assert.areEqual(JSON.stringify(json), JSON.stringify(Teammate.fromJson(json).toJson()));
    Assert.isNull(Teammate.fromJson(new Teammate("id-1",
      "Alice",
      null,
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z").toJson()).role);
    Assert.isNull(Teammate.fromJson(new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      null,
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z").toJson()).model);
    Assert.isNull(Teammate.fromJson(new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      null,
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z").toJson()).effort);
    Assert.areEqual("$.input.id", Assert.throws(() => Teammate.fromJson({ ...json, id: 42 }, "$.input"), JsonException).path);
    Assert.throws(() => Teammate.fromJson({ ...json, harness: "unsupported" }), JsonException);
  }

  @TestMethod
  public validatesConstructorArguments(): void {
    Assert.throws(() => new Teammate(" ",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      " ",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      " ",
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      "Review carefully.",
      " ",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      "unsupported" as Harness,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      " ",
      "high",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      " ",
      "2026-09-15T00:00:00Z",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      " ",
      "2026-09-15T00:00:00Z"),
      ArgumentException);
    Assert.throws(() => new Teammate("id-1",
      "Alice",
      "Review carefully.",
      "providerId-1",
      Harness.Provider,
      "model-a",
      "high",
      "2026-09-15T00:00:00Z",
      " "),
      ArgumentException);
  }

  @TestMethod
  public keepsItsChosenSpeedThroughJsonAndReadsNoneFromOlderJson(): void {
    const value = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", "priority");
    const older = { ...value.toJson() };
    delete older["speed"];

    Assert.areEqual("priority", Teammate.fromJson(value.toJson()).speed);
    Assert.isNull(Teammate.fromJson(older).speed);
    Assert.isNull(new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z").speed);
    Assert.areEqual("speed", Assert.throws(() => new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", " "), ArgumentException).parameterName);
  }

  @TestMethod
  public keepsItsChosenModeThroughJsonAndReadsNoneFromOlderJson(): void {
    const value = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", null, "plan");
    const older = { ...value.toJson() };
    delete older["mode"];

    Assert.areEqual("plan", Teammate.fromJson(value.toJson()).mode);
    Assert.isNull(Teammate.fromJson(older).mode);
    Assert.isNull(new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z").mode);
    Assert.areEqual("mode", Assert.throws(() => new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", null, " "), ArgumentException).parameterName);
  }

  @TestMethod
  public keepsItsChosenContextWindowThroughJsonAndWritesNoneForTheProvidersOwn(): void {
    const value = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", null, null,
      300_000);
    const own = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z");

    Assert.areEqual(300_000, Teammate.fromJson(value.toJson()).contextWindow);
    Assert.isNull(own.contextWindow);
    Assert.isFalse(Object.hasOwn(own.toJson(), "contextWindow"));
    Assert.isNull(Teammate.fromJson({ ...own.toJson(), contextWindow: null }).contextWindow);
    for (const size of [0, -1, 150_000.5])
      Assert.areEqual("contextWindow", Assert.throws(() => new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high",
        "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", null, null, size), ArgumentException).parameterName);
  }

  @TestMethod
  public keepsItsUsageHandOffsInOrderThroughJsonAndWritesNoneWhenOff(): void {
    const at = "2026-11-11T00:00:00Z";
    const value = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, null, null, at, at, null, null, null, ["id-3", "id-2"]);
    const off = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, null, null, at, at);

    Assert.areEqual("id-3|id-2", Teammate.fromJson(value.toJson()).usageHandOffs.join("|"));
    Assert.areEqual(0, off.usageHandOffs.length);
    Assert.isFalse(Object.hasOwn(off.toJson(), "usageHandOffs"));
    Assert.areEqual(0, Teammate.fromJson(off.toJson()).usageHandOffs.length);
    for (const list of [["id-1"], ["id-2", "id-2"], [" "]])
      Assert.areEqual("usageHandOffs", Assert.throws(() => new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, null, null, at, at, null, null,
        null, list), ArgumentException).parameterName);
    Assert.throws(() => Teammate.fromJson({ ...value.toJson(), usageHandOffs: [42] }), JsonException);
  }

  @TestMethod
  public keepsTheEntryItWorksOnThroughJsonAndNotInAChatWithItsOwnProvider(): void {
    const at = "2026-12-28T00:00:00Z";
    const create = (): Teammate => new Teammate("id-1", "Alice", null, "a1", Harness.Provider, "model-a", "high", at, at, null, null, null, [], true,
      [new TeammateFallback("a2", "model-b", "low")]);
    const away = create().withWorksOn(new TeammateFallback("a2", "model-b", "low"));
    const elsewhere = new ChatMemberSettings(null, null, null, "a3");

    Assert.areEqual(JSON.stringify(away.toJson()), JSON.stringify(Teammate.fromJson(away.toJson()).toJson()));
    Assert.areEqual("a2 model-b low", [away.worksOn?.providerId, away.worksOn?.model, away.worksOn?.effort].join(" "));
    Assert.isNull(Teammate.fromJson({ ...away.toJson(), worksOn: null }).worksOn);
    Assert.isFalse(Object.hasOwn(create().toJson(), "worksOn"));
    Assert.isNull(away.inChat(elsewhere).worksOn);
    Assert.areEqual("true,false,false,true,false", [away.isWorkingOn(new TeammateFallback("a2", "model-b", "low")),
      away.isWorkingOn(new TeammateFallback("a2")), away.isWorkingOn(null), create().isWorkingOn(null), create().isWorkingOn(new TeammateFallback("a2"))].join(","));
    Assert.areEqual("$.worksOn.providerId", Assert.throws(() => Teammate.fromJson({ ...away.toJson(), worksOn: { providerId: " ", model: null, effort: null } }),
      JsonException).path);
  }

  @TestMethod
  public keepsThatItsAccountWasChosenByHandOnlyWithAnAccountAndUntilAnotherOneIsKept(): void {
    const own = new Teammate("id-1", "Alice", null, "a1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z");
    const chosen = own.withWorksOn(new TeammateFallback("a2"), true);
    const { worksOn: _worksOn, ...without } = chosen.toJson();

    Assert.isTrue(Teammate.fromJson(chosen.toJson()).worksOnChosen);
    Assert.isFalse(Teammate.fromJson(without).worksOnChosen);
    Assert.isFalse(chosen.withWorksOn(new TeammateFallback("a3")).worksOnChosen);
    Assert.isFalse(Object.hasOwn(own.withWorksOn(new TeammateFallback("a2")).toJson(), "worksOnChosen"));
  }

  @TestMethod
  public keepsItsSustainSettingsThroughJsonAndTakesTheirDefaultsFromOlderJson(): void {
    const fallbacks = [new TeammateFallback("providerId-2", "model-b", "high"), new TeammateFallback("providerId-3")];
    const value = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z", null, null,
      null, [], true, fallbacks, false);
    const own = new Teammate("id-1", "Alice", null, "providerId-1", Harness.Provider, "model-a", "high", "2026-09-15T00:00:00Z", "2026-09-15T00:00:00Z");
    const read = Teammate.fromJson(value.toJson());

    Assert.areEqual("true|providerId-2:model-b:high,providerId-3::|false", [read.sustain, read.fallbacks.map(t => [t.providerId, t.model, t.effort].join(":")).join(),
      read.resetsSoonestFirst].join("|"));
    Assert.areEqual("false|0|true", [own.sustain, own.fallbacks.length, own.resetsSoonestFirst].join("|"));
    Assert.isFalse(["sustain", "fallbacks", "resetsSoonestFirst"].some(t => Object.hasOwn(own.toJson(), t)));
    Assert.areEqual(JSON.stringify(own.toJson()), JSON.stringify(Teammate.fromJson(own.toJson()).toJson()));
    Assert.areEqual("$.fallbacks.0.providerId", Assert.throws(() => Teammate.fromJson({ ...own.toJson(), fallbacks: [{ providerId: " ", model: null, effort: null }] }),
      JsonException).path);
    Assert.areEqual("$.sustain", Assert.throws(() => Teammate.fromJson({ ...own.toJson(), sustain: "on" }), JsonException).path);
  }

  @TestMethod
  public staysTemporaryThroughTheWireAChatAndAnUpdateAndIsNotByDefault(): void {
    const check = new Teammate("id-1", "Live check", null, "own", Harness.Provider, null, null, "t", "u", null, null, null, [], false, [], true, null, true);
    const kept = new Teammate("id-2", "Alice", null, "own", Harness.Provider, null, null, "t", "u");

    const renamed = new TeammateUpdateParams("id-1", "Check", undefined, undefined, undefined, undefined, undefined).applyTo(check, "v");

    Assert.areEqual("true,true,true", [Teammate.fromJson(check.toJson()), check.inChat(new ChatMemberSettings(null, null, null, "other")), renamed]
      .map(t => t.temporary).join(","));
    Assert.areEqual("false,false", [kept, Teammate.fromJson(kept.toJson())].map(t => t.temporary).join(","));
    Assert.isFalse(Object.hasOwn(kept.toJson(), "temporary"));
    Assert.areEqual("$.temporary", Assert.throws(() => Teammate.fromJson({ ...kept.toJson(), temporary: 1 }), JsonException).path);
  }
}
