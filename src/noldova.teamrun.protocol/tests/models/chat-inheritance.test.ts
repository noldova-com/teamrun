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
import { Chat, ChatInheritance, ChatResponder, ForkedSession, RequestedSettings } from "@noldova/teamrun.protocol";

@TestClass
export class ChatInheritanceTests {
  private static readonly created: string = "2026-12-01T09:00:00.000Z";

  @TestMethod
  public roundTripsThroughJson(): void {
    const full = new ChatInheritance(new RequestedSettings("codex", "gpt-5", "high", null, "auto"), "p1", true, new ForkedSession("codex", "p1", "thread-2"), true);
    const empty = new ChatInheritance(null, null);

    Assert.areEqual(JSON.stringify(full.toJson()), JSON.stringify(ChatInheritance.fromJson(full.toJson()).toJson()));
    Assert.areEqual(JSON.stringify({ requested: null, providerId: null, sessionReset: false, forkedSession: null, planApproved: false }),
      JSON.stringify(ChatInheritance.fromJson(empty.toJson()).toJson()));
  }

  @TestMethod
  public keepsWhoWaitsForItsModeOnlyWhileThatOneAnswers(): void {
    const chat = new Chat("c1", null, "Chat", ChatInheritanceTests.created, ChatInheritanceTests.created, false, null, null, false, null, true, [], false, false, null,
      null, null, [], [], [], null, null, [], new ChatInheritance(null, null, true, null, true));
    const requested = new RequestedSettings("codex", null, null);

    const asked = Chat.fromJson(chat.withModeAsked(new ChatInheritance(null, null, true, null, true).withHeir("t1", requested, "p1")).toJson());

    Assert.areEqual("t1 t1 p1 codex true true", [asked.responder?.teammateId, asked.inheritance?.heirId, asked.inheritance?.providerId, asked.inheritance?.requested?.kind,
      asked.inheritance?.sessionReset, asked.inheritance?.planApproved].join(" "));
    Assert.areEqual("true,false,false,false", [asked.asksModeOf("t1"), asked.asksModeOf("t2"), asked.asksModeOf(null), chat.asksModeOf("t1")].join());
    Assert.areEqual("t1,null,null", [new ChatResponder("t1"), new ChatResponder("t2"), null].map(t => String(asked.withResponder(t).inheritance?.heirId)).join());
  }

  @TestMethod
  public rejectsABlankProviderAndInvalidJson(): void {
    Assert.throws(() => new ChatInheritance(null, " "), ArgumentException);
    Assert.areEqual("$.sessionReset", Assert.throws(() => ChatInheritance.fromJson({ requested: null, providerId: null, forkedSession: null }), JsonException).path);
  }

  @TestMethod
  public staysWithAChatThroughEveryChangeUntilATeammateGoesOn(): void {
    const chat = new Chat("c1", null, "Chat", ChatInheritanceTests.created, ChatInheritanceTests.created, false, null, null, false, null, true, ["t1"], false, false, null,
      null, null, [], [], [], null, null, [], new ChatInheritance(null, "p1", false, null, true));
    const now = ChatInheritanceTests.created;
    const copies = [chat.withTitle("New", now), chat.withProjectId("project", now), chat.withFolder("/work"), chat.withOwnFolder("/own"),
      chat.withAttachedFolder("/attached", now), chat.withExtraFolders(["/extra"], now), chat.withSessionReset(true, now), chat.withForkedSession(null, now),
      chat.withResponder(null), chat.withoutOrganizationChat(), chat.withPlace(null, now), chat.asEdited(), chat.withChosenTitle("Chosen", now),
      chat.withGitHubAccountAnswer("ben", true, now), chat.withPlanFirst(true), chat.withPlanApproved("t2"), chat.withPlanReopened("t1"), Chat.fromJson(chat.toJson())];

    Assert.areEqual(copies.map(() => "p1").join(), copies.map(t => t.inheritance?.providerId).join());
    const heirs = [chat.withHeir("t2"), chat.withHeir("t1"), chat.withPlanFirst(false).withHeir("t3"), chat.withHeir("t2").withHeir("t4")];
    Assert.areEqual("t2 t1,t2 none|t1 t1 none|t3 t3 none|t4 t1,t2 none",
      heirs.map(t => `${t.responder?.teammateId} ${t.approvedPlanTeammates.join()} ${t.inheritance?.providerId ?? "none"}`).join("|"));
    Assert.isFalse("inheritance" in chat.withHeir("t2").toJson());
  }
}
