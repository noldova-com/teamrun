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
import { ChatMember, ChatMemberSettings, ForkedSession, KeptSession, TeammateFallback } from "@noldova/teamrun.protocol";

@TestClass
export class ChatMemberTests {
  @TestMethod
  public preservesItsFieldsAndRejectsMalformedValues(): void {
    const value = new ChatMember("conversationId-1", "teammateId-1", "2026-09-15T00:00:00Z", "native-1", true);
    const json = value.toJson();
    Assert.areEqual(JSON.stringify(json), JSON.stringify(ChatMember.fromJson(json).toJson()));
    Assert.isNull(ChatMember.fromJson(new ChatMember("conversationId-1",
      "teammateId-1",
      "2026-09-15T00:00:00Z",
      null,
      false).toJson()).nativeSessionId);
    Assert.areEqual("$.input.chatId", Assert.throws(() => ChatMember.fromJson({ ...json, chatId: 42 }, "$.input"), JsonException).path);
    Assert.areEqual("next", value.withSession("next", true).nativeSessionId);
    Assert.isFalse(value.withSession(null, false).resumedNativeSession);
    Assert.throws(() => value.withSession(null, true), ArgumentException);
  }

  @TestMethod
  public keepsItsOwnModeForTheChatThroughASessionChangeAndReadsOneStoredWithoutAsNone(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-10-25T00:00:00Z", "native-1", true).withMode("plan");
    const { mode: _mode, ...stored } = value.toJson();

    Assert.areEqual("plan", ChatMember.fromJson(value.toJson()).mode);
    Assert.areEqual("plan", value.withSession(null, false).mode);
    Assert.isNull(value.withMode(null).mode);
    Assert.isNull(ChatMember.fromJson(stored).mode);
    Assert.isNull(new ChatMember("chat-1", "teammate-1", "2026-10-25T00:00:00Z", null, false).mode);
    Assert.areEqual("$.mode", Assert.throws(() => ChatMember.fromJson({ ...stored, mode: 3 }), JsonException).path);
    Assert.areEqual("mode", Assert.throws(() => value.withMode(" "), ArgumentException).parameterName);
  }

  @TestMethod
  public keepsTheAccountChosenByHandForTheChatThroughEveryOtherChangeAndReadsOneStoredWithoutAsNone(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-28T00:00:00Z", "native-1", true).withWorksOn(new TeammateFallback("a2", "model-b", "low"));
    const changed = value.withSession("native-2", false, "a1").withMode("plan").withSettings(new ChatMemberSettings(null, "high"))
      .withSessionPutAside().withUnfitProviders(["a3"]);
    const { worksOn: _worksOn, ...stored } = value.toJson();

    Assert.areEqual("a2 model-b low", [changed.worksOn?.providerId, changed.worksOn?.model, changed.worksOn?.effort].join(" "));
    Assert.areEqual("a2", ChatMember.fromJson(value.toJson()).worksOn?.providerId);
    Assert.isNull(value.withWorksOn(null).worksOn);
    Assert.isNull(ChatMember.fromJson(stored).worksOn);
    Assert.isNull(ChatMember.fromJson({ ...stored, worksOn: null }).worksOn);
    Assert.areEqual("$.worksOn", Assert.throws(() => ChatMember.fromJson({ ...stored, worksOn: 3 }), JsonException).path);
  }

  @TestMethod
  public keepsItsOwnModelAndEffortForTheChatThroughASessionOrModeChangeAndReadsOneStoredWithoutAsTheTeammates(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-11-04T00:00:00Z", "native-1", true).withSettings(new ChatMemberSettings(null, "high"));
    const { settings: _settings, ...stored } = value.toJson();

    Assert.areEqual(JSON.stringify({ model: null, effort: "high", speed: null }), JSON.stringify(ChatMember.fromJson(value.toJson()).settings?.toJson()));
    Assert.areEqual("high", value.withSession(null, false).withMode("plan").settings?.effort);
    Assert.isNull(value.withSettings(null).settings);
    Assert.isNull(ChatMember.fromJson(stored).settings);
    Assert.isNull(ChatMember.fromJson({ ...stored, settings: null }).settings);
    Assert.isNull(new ChatMember("chat-1", "teammate-1", "2026-11-04T00:00:00Z", null, false).settings);
    Assert.areEqual("$.settings.effort", Assert.throws(() => ChatMember.fromJson({ ...stored, settings: { model: null, effort: 3 } }), JsonException).path);
    Assert.areEqual("$.settings", Assert.throws(() => ChatMember.fromJson({ ...stored, settings: "high" }), JsonException).path);
  }

  @TestMethod
  public keepsTheAccountItsSessionRunsOnThroughAModeOrSettingsChangeAndDropsItWithTheSession(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-11-12T00:00:00Z", "native-1", true).withSession("native-2", false, "spare");
    const { sessionProviderId: _account, ...stored } = value.toJson();

    Assert.areEqual("spare", ChatMember.fromJson(value.toJson()).sessionProviderId);
    Assert.areEqual("spare", value.withMode("plan").withSettings(new ChatMemberSettings(null, "high")).sessionProviderId);
    Assert.isNull(value.withSession("native-3", false).sessionProviderId);
    Assert.isNull(ChatMember.fromJson(stored).sessionProviderId);
    Assert.areEqual("$.sessionProviderId", Assert.throws(() => ChatMember.fromJson({ ...stored, sessionProviderId: 3 }), JsonException).path);
    Assert.areEqual("sessionProviderId", Assert.throws(() => new ChatMember("chat-1", "teammate-1", "2026-11-12T00:00:00Z", null, false, null, null, "spare"),
      ArgumentException).parameterName);
    Assert.areEqual("sessionProviderId", Assert.throws(() => new ChatMember("chat-1", "teammate-1", "2026-11-12T00:00:00Z", "native-1", false, null, null, " "),
      ArgumentException).parameterName);
  }

  @TestMethod
  public holdsASessionOnlyAsTheCurrentOneOrAsTheOneKeptForItsProvider(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-26T00:00:00Z", "native-1", false, "plan", null, "work");
    const spare = value.withSession("native-2", false, "spare");
    const back = spare.withSession("native-1", true, "work");
    const text = (t: ChatMember): string =>
      `${t.sessionProviderId} ${t.nativeSessionId}; ${t.keptSessions.map(k => `${k.providerId} ${k.nativeSessionId}`).join(",")}`;

    Assert.areEqual("work native-1; ", text(value));
    Assert.areEqual("spare native-2; work native-1", text(spare));
    Assert.areEqual("work native-1; spare native-2", text(back));
    Assert.areEqual("work native-3; spare native-2", text(back.withSession("native-3", false, "work")));
    Assert.areEqual("null null; spare native-2,work native-1", text(back.withSessionPutAside()));
    Assert.areEqual("null null; spare native-2,work native-1", text(back.withSession(null, false, "third")));
    Assert.areEqual("null null; spare native-2", text(back.withSession(null, false, "work")));
    Assert.areEqual("null null; spare native-2", text(back.withSession(null, false)));
    Assert.areEqual("null null; ", text(value.withSession("native-1", false).withSessionPutAside()));
    Assert.areEqual("null null; ", text(back.withoutSessions()));
    Assert.areEqual("work native-1; ", text(back.withoutKeptSession("spare")));
    Assert.areEqual("work native-1; spare native-2", text(value.withSessionsOf(back)));
    Assert.areEqual("spare native-1; ", text(value.withSession("native-1", true, "spare")));
    Assert.areEqual("native-2,null", [back.keptSessionOn("spare"), back.keptSessionOn("work")].map(t => String(t)).join(","));
  }

  @TestMethod
  public keepsTheKeptSessionsThroughAModeOrSettingsChangeAndReadsOneStoredWithoutAsNone(): void {
    const kept = [new KeptSession("work", "native-1"), new KeptSession("spare", "native-2"), new KeptSession("spare", "native-3"),
      new KeptSession("third", "native-4")];
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-26T00:00:00Z", "native-9", true, null, null, "work", null, kept);
    const json = value.toJson();
    const { keptSessions: _kept, ...stored } = json;

    Assert.areEqual(JSON.stringify([{ providerId: "spare", nativeSessionId: "native-3" }, { providerId: "third", nativeSessionId: "native-4" }]),
      JSON.stringify(json["keptSessions"]));
    Assert.areEqual(JSON.stringify(json), JSON.stringify(ChatMember.fromJson(json).toJson()));
    Assert.areEqual(2, value.withMode("plan").withSettings(new ChatMemberSettings(null, "high")).keptSessions.length);
    Assert.areEqual(0, ChatMember.fromJson(stored).keptSessions.length);
    Assert.isFalse("keptSessions" in value.withoutSessions().toJson());
    Assert.areEqual("$.keptSessions.0.providerId", Assert.throws(() =>
      ChatMember.fromJson({ ...stored, keptSessions: [{ providerId: 3, nativeSessionId: "n" }] }), JsonException).path);
  }

  @TestMethod
  public keepsTheOtherProvidersSessionsBesideAForkAndPutsAForkNoReplyUsedAsideAsNone(): void {
    const kept = [new KeptSession("spare", "native-2"), new KeptSession("third", "native-3")];
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-26T00:00:00Z", "native-1", true, null, null, "work", null, kept);
    const forked = value.withForkedSession(new ForkedSession("claude", "work", "fork-1", "turn-1"));
    const idsOf = (t: ChatMember): string => `${t.nativeSessionId} ${t.forkedSession?.nativeSessionId} ${t.keptSessions.map(k => k.nativeSessionId).join(",")}`;

    Assert.areEqual("fork-1 fork-1 native-2,native-3", idsOf(forked));
    Assert.areEqual("fork-1 fork-1 native-3", idsOf(forked.withoutKeptSession("spare")));
    Assert.areEqual("fork-1 fork-1 native-2", idsOf(forked.withoutSessionsIn(new Set(["native-1", "native-3"]))));
    Assert.areEqual("fork-1 fork-1 native-2,native-3", idsOf(value.withoutSessions().withSessionsOf(forked)));
    Assert.areEqual("fork-1 fork-1 native-2,native-3", idsOf(ChatMember.fromJson(forked.toJson())));
    Assert.areEqual("null undefined native-2,native-3", idsOf(forked.withSessionPutAside()));
    Assert.areEqual("fork-1 undefined native-2,native-3", idsOf(forked.withSession("fork-1", true, "work")));
    Assert.areEqual("null undefined native-2,native-3,native-1", idsOf(value.withSessionPutAside()));
  }

  @TestMethod
  public namesTheProvidersItsModeKeepsItFromOnlyOnceGivenAndLosesThemWithAChange(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-28T00:00:00Z", "native-1", true, "plan", new ChatMemberSettings(null, "high"), "work");
    const listed = value.withUnfitProviders(new Set(["spare", "other"]));

    Assert.areEqual("spare,other", ChatMember.fromJson(listed.toJson()).unfitProviderIds.join(","));
    Assert.areEqual(JSON.stringify({ ...value.toJson(), unfitProviderIds: ["spare", "other"] }), JSON.stringify(listed.toJson()));
    Assert.isFalse("unfitProviderIds" in value.toJson());
    Assert.areEqual(0, ChatMember.fromJson(value.toJson()).unfitProviderIds.length);
    Assert.areEqual(0, listed.withMode("ask").unfitProviderIds.length);
    Assert.areEqual("$.unfitProviderIds", Assert.throws(() => ChatMember.fromJson({ ...value.toJson(), unfitProviderIds: "spare" }), JsonException).path);
  }

  @TestMethod
  public saysOnlyOfAListedMemberThatItsChatFollowsTheDefaultMode(): void {
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-28T00:00:00Z", null, false);
    const listed = value.withUnfitProviders(["spare"]).followingDefaultMode();

    Assert.areEqual(JSON.stringify({ ...value.toJson(), unfitProviderIds: ["spare"], followsDefaultMode: true }), JSON.stringify(listed.toJson()));
    Assert.isFalse("followsDefaultMode" in value.toJson());
    Assert.areEqual("true false false", [ChatMember.fromJson(listed.toJson()), ChatMember.fromJson(value.toJson()), listed.withMode("ask")]
      .map(t => t.followsDefaultMode).join(" "));
    Assert.areEqual("$.followsDefaultMode", Assert.throws(() => ChatMember.fromJson({ ...value.toJson(), followsDefaultMode: "yes" }), JsonException).path);
  }

  @TestMethod
  public validatesConstructorArguments(): void {
    Assert.throws(() => new ChatMember(" ", "teammateId-1", "2026-09-15T00:00:00Z", "native-1", true), ArgumentException);
    Assert.throws(() => new ChatMember("conversationId-1", " ", "2026-09-15T00:00:00Z", "native-1", true), ArgumentException);
    Assert.throws(() => new ChatMember("conversationId-1", "teammateId-1", " ", "native-1", true), ArgumentException);
    Assert.throws(() => new ChatMember("conversationId-1", "teammateId-1", "2026-09-15T00:00:00Z", " ", true), ArgumentException);
  }

  @TestMethod
  public goesOnInARewindsForkThroughTheWireAndAModeOrSettingsChangeUntilItsNextSession(): void {
    const fork = new ForkedSession("claude", "work", "fork-1", null, "session-1");
    const value = new ChatMember("chat-1", "teammate-1", "2026-12-25T00:00:00Z", "session-1", true, "plan").withForkedSession(fork);
    const { forkedSession: _fork, ...stored } = value.toJson();

    Assert.areEqual(JSON.stringify(fork.toJson()), JSON.stringify(ChatMember.fromJson(value.toJson()).forkedSession?.toJson()));
    Assert.areEqual("fork-1 true work plan", `${value.nativeSessionId} ${value.resumedNativeSession} ${value.sessionProviderId} ${value.mode}`);
    Assert.areEqual("fork-1", value.withMode("ask").withSettings(new ChatMemberSettings(null, "high")).forkedSession?.nativeSessionId);
    Assert.isNull(value.withSession("fork-1", true).forkedSession);
    Assert.isNull(ChatMember.fromJson(stored).forkedSession);
    Assert.areEqual("$.forkedSession.kind", Assert.throws(() => ChatMember.fromJson({ ...stored, forkedSession: { ...fork.toJson(), kind: 1 } }),
      JsonException).path);
  }
}
