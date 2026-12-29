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
import {
  Chat, ChatArchive, ChatInheritance, ChatPlace, ChatResponder, ChatReturn, ForkedSession, Organization, OrganizationChat, OrganizationParent,
  RequestedSettings
} from "@noldova/teamrun.protocol";

@TestClass
export class ChatTests {
  private static readonly json: object = {
    id: "conv-1",
    projectId: "prj-1",
    title: "Add login",
    createdAt: "2026-09-08T09:00:00Z",
    updatedAt: "2026-09-08T09:30:00Z",
    sessionReset: false,
    forkedSession: null,
    responder: null,
    edited: false,
    folder: null
  };

  @TestMethod
  public remembersThatAPersonChoseTheTitleThroughEveryCopyAndJson(): void {
    const chat = Chat.fromJson(ChatTests.json);
    Assert.isFalse(chat.titleChosen);
    Assert.isFalse(Object.hasOwn(chat.toJson(), "titleChosen"));

    const chosen = chat.withChosenTitle("Chosen", "t3");
    Assert.areEqual("Chosen", chosen.title);
    Assert.areEqual("t3", chosen.updatedAt);
    Assert.isTrue(chosen.edited);
    Assert.isTrue(chosen.titleChosen);
    Assert.isTrue(Chat.fromJson(chosen.toJson()).titleChosen);
    const planning = chosen.withPlanFirst(true);
    const copies = [chosen.withTitle("Renamed", "t4"), chosen.withProjectId("prj-2", "t4"), chosen.withFolder("E:/chats/conv-1"),
      chosen.withSessionReset(true, "t4"), chosen.withForkedSession(null, "t4"), chosen.withResponder(new ChatResponder("bob")), chosen.asEdited(), planning,
      planning.withPlanApproved("bob"), planning.withPlanApproved(null).withPlanReopened(null)];
    Assert.areEqual(JSON.stringify(copies.map(() => true)), JSON.stringify(copies.map(t => t.titleChosen)));
  }

  @TestMethod
  public keepsItsOrganizationChatKeyThroughEveryCopyAndJson(): void {
    const own = Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "D:/data/chats/conv-1" });
    const keyed = new Chat("conv-2", null, "Organization · Grok", "t1", "t1", false, null, null, false, null, false, [], false, false, null,
      new OrganizationChat("org-1", "grok")).withPlanFirst(true);
    const copies = [keyed.withTitle("Renamed", "t4"), keyed.withFolder("E:/site"), keyed.withAttachedFolder("E:/site", "t4"), keyed.withSessionReset(true, "t4"),
      keyed.withForkedSession(null, "t4"), keyed.withResponder(new ChatResponder("bob")), keyed.asEdited(), keyed.withChosenTitle("Chosen", "t4"),
      keyed.withPlanApproved("bob"), keyed.withPlanApproved(null).withPlanReopened(null), keyed.withPlanFirst(false), keyed.withProjectId("prj-2", "t4")];

    Assert.isNull(own.organizationChat);
    Assert.isFalse(Object.hasOwn(own.toJson(), "organizationChat"));
    Assert.areEqual(JSON.stringify({ organizationId: "org-1", teammateId: "grok" }), JSON.stringify(keyed.toJson()["organizationChat"]));
    Assert.areEqual(JSON.stringify(copies.map(() => "org-1 grok")),
      JSON.stringify(copies.map(t => Chat.fromJson(t.toJson()).organizationChat).map(t => `${t?.organizationId} ${t?.teammateId}`)));
    Assert.isNull(Chat.fromJson({ ...ChatTests.json, organizationChat: null }).organizationChat);
    const cleared = keyed.withAttachedFolder("E:/site", "t4").withoutOrganizationChat();
    Assert.isNull(cleared.organizationChat);
    Assert.areEqual(JSON.stringify({ ...keyed.withAttachedFolder("E:/site", "t4").toJson(), organizationChat: undefined }), JSON.stringify(cleared.toJson()));
    Assert.throws(() => new OrganizationChat(" ", "grok"), ArgumentException);
    Assert.throws(() => new OrganizationChat("org-1", " "), ArgumentException);
    Assert.areEqual("$.organizationChat.teammateId",
      Assert.throws(() => Chat.fromJson({ ...ChatTests.json, organizationChat: { organizationId: "org-1", teammateId: " " } }), JsonException).path);
  }

  @TestMethod
  public keepsItsPlaceThroughEveryCopyAndJsonUntilItIsPlacedElsewhere(): void {
    const unplaced = Chat.fromJson(ChatTests.json);
    const place = new ChatPlace("org-1", OrganizationParent.department("d1"));
    const placed = unplaced.withPlace(place, "t2");
    const keyed = new Chat("conv-2", null, "Organization · Grok", "t1", "t1", false, null, null, false, null, false, [], false, false, null,
      new OrganizationChat("org-1", "grok"), place);
    const copies = [placed.withTitle("Renamed", "t4"), placed.withFolder("E:/site"), placed.withAttachedFolder("E:/site", "t4"), placed.withSessionReset(true, "t4"),
      placed.withForkedSession(null, "t4"), placed.withResponder(new ChatResponder("bob")), placed.asEdited(), placed.withChosenTitle("Chosen", "t4"),
      placed.withPlanFirst(true), placed.withPlanApproved("bob"), placed.withProjectId("prj-2", "t4"), keyed.withoutOrganizationChat()];

    Assert.isNull(unplaced.place);
    Assert.isFalse(Object.hasOwn(unplaced.toJson(), "place"));
    Assert.isNull(Chat.fromJson({ ...ChatTests.json, place: null }).place);
    Assert.areEqual("t2", placed.updatedAt);
    Assert.areEqual(JSON.stringify(place.toJson()), JSON.stringify(placed.toJson()["place"]));
    Assert.areEqual(JSON.stringify(copies.map(() => true)), JSON.stringify(copies.map(t => Chat.fromJson(t.toJson()).place?.equals(place) ?? false)));
    Assert.isNull(placed.withPlace(null, "t5").place);
    Assert.isTrue(placed.withPlace(new ChatPlace("org-1", OrganizationParent.teammate("grok")), "t5").place?.parent.equals(OrganizationParent.teammate("grok")) ?? false);
    Assert.areEqual("$.place.parent", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, place: { organizationId: "org-1" } }), JsonException).path);
  }

  @TestMethod
  public keepsTheFolderTeamRunKeepsForItThroughEveryCopyAndJsonApartFromTheFolderItWorksInUntilItMovesIntoAProject(): void {
    const own = Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "E:/site" }).withOwnFolder("D:/data/chats/conv-1").withPlanFirst(true);
    const copies = [own.withTitle("Renamed", "t4"), own.withFolder("F:/company"), own.withAttachedFolder("E:/site", "t4"), own.withAttachedFolder(null, "t4"),
      own.withExtraFolders(["E:/api"], "t4"), own.withSessionReset(true, "t4"), own.withForkedSession(null, "t4"), own.withResponder(new ChatResponder("bob")),
      own.withResponder(null), own.withoutOrganizationChat(), own.withPlace(null, "t4"), own.asEdited(), own.withChosenTitle("Chosen", "t4"),
      own.withGitHubAccountAnswer("ada", true, "t4"), own.withPlanApproved("bob"), own.withPlanApproved(null).withPlanReopened(null), own.withPlanFirst(false),
      Chat.fromJson(own.toJson())];

    Assert.areEqual("E:/site", own.folder);
    Assert.areEqual("D:/data/chats/conv-1", own.toJson()["ownFolder"]);
    Assert.areEqual(JSON.stringify(copies.map(() => "D:/data/chats/conv-1")), JSON.stringify(copies.map(t => t.ownFolder)));
    Assert.isNull(own.withProjectId("prj-2", "t5").ownFolder);
    Assert.isNull(Chat.fromJson(ChatTests.json).ownFolder);
    Assert.isFalse(Object.hasOwn(Chat.fromJson(ChatTests.json).toJson(), "ownFolder"));
    Assert.throws(() => own.withOwnFolder(" "), ArgumentException);
    Assert.areEqual("$.ownFolder", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, ownFolder: " " }), JsonException).path);
  }

  @TestMethod
  public keepsAnAttachedFolderThroughEveryCopyAndJsonUntilItIsDetachedOrTheChatMovesIntoAProject(): void {
    const own = Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "D:/data/chats/conv-1" });
    const attached = own.withAttachedFolder("E:/site", "t3").withPlanFirst(true);
    const copies = [attached.withTitle("Renamed", "t4"), attached.withFolder("E:/site"), attached.withSessionReset(true, "t4"), attached.withForkedSession(null, "t4"),
      attached.withResponder(new ChatResponder("bob")), attached.asEdited(), attached.withChosenTitle("Chosen", "t4"), attached.withPlanApproved("bob"),
      attached.withPlanApproved(null).withPlanReopened(null), attached.withPlanFirst(false)];

    Assert.isNull(own.attachedFolder);
    Assert.isFalse(Object.hasOwn(own.toJson(), "attachedFolder"));
    Assert.areEqual("t3", own.withAttachedFolder("E:/site", "t3").updatedAt);
    Assert.areEqual("E:/site", attached.toJson()["attachedFolder"]);
    Assert.areEqual("E:/site", Chat.fromJson(attached.toJson()).attachedFolder);
    Assert.areEqual(JSON.stringify(copies.map(() => "E:/site")), JSON.stringify(copies.map(t => t.attachedFolder)));
    Assert.isNull(attached.withAttachedFolder(null, "t5").attachedFolder);
    Assert.isNull(attached.withProjectId("prj-2", "t5").attachedFolder);
    Assert.isNull(Chat.fromJson({ ...ChatTests.json, attachedFolder: null }).attachedFolder);
    Assert.throws(() => own.withAttachedFolder(" ", "t3"), ArgumentException);
    Assert.areEqual("$.attachedFolder", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, attachedFolder: " " }), JsonException).path);
  }

  @TestMethod
  public keepsTheExtraFoldersThroughEveryCopyAndJsonAndAMoveIntoAProject(): void {
    const own = Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "D:/data/chats/conv-1" });
    const extra = own.withExtraFolders(["E:/api", "E:/docs"], "t3").withPlanFirst(true);
    const copies = [extra.withTitle("Renamed", "t4"), extra.withFolder("E:/site"), extra.withAttachedFolder("E:/site", "t4"), extra.withSessionReset(true, "t4"),
      extra.withForkedSession(null, "t4"), extra.withResponder(new ChatResponder("bob")), extra.asEdited(), extra.withChosenTitle("Chosen", "t4"),
      extra.withPlanApproved("bob"), extra.withPlanApproved(null).withPlanReopened(null), extra.withPlanFirst(false), extra.withProjectId("prj-2", "t4"),
      extra.withoutOrganizationChat(), extra.withPlace(null, "t4")];

    Assert.areEqual(0, own.extraFolders.length);
    Assert.isFalse(Object.hasOwn(own.toJson(), "extraFolders"));
    Assert.areEqual("t3", extra.updatedAt);
    Assert.areEqual(JSON.stringify(["E:/api", "E:/docs"]), JSON.stringify(extra.toJson()["extraFolders"]));
    Assert.areEqual("E:/api,E:/docs", Chat.fromJson(extra.toJson()).extraFolders.join(","));
    Assert.areEqual(JSON.stringify(copies.map(() => "E:/api,E:/docs")), JSON.stringify(copies.map(t => t.extraFolders.join(","))));
    Assert.areEqual(0, extra.withExtraFolders([], "t5").extraFolders.length);
    Assert.throws(() => own.withExtraFolders([" "], "t3"), ArgumentException);
    Assert.areEqual("$.extraFolders", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, extraFolders: "E:/api" }), JsonException).path);
  }

  @TestMethod
  public remembersEachGitHubAccountAnswerThroughEveryCopyAndJsonTheLatestAnswerWinning(): void {
    const chat = Chat.fromJson(ChatTests.json);
    const answered = chat.withGitHubAccountAnswer("work-account", true, "t3").withGitHubAccountAnswer("side-account", false, "t4").withPlanFirst(true);
    const copies = [answered.withTitle("Renamed", "t5"), answered.withFolder("E:/site"), answered.withAttachedFolder("E:/site", "t5"),
      answered.withExtraFolders(["E:/api"], "t5"), answered.withSessionReset(true, "t5"), answered.withForkedSession(null, "t5"),
      answered.withResponder(new ChatResponder("bob")), answered.asEdited(), answered.withChosenTitle("Chosen", "t5"), answered.withPlanApproved("bob"),
      answered.withPlanApproved(null).withPlanReopened(null), answered.withPlanFirst(false), answered.withProjectId("prj-2", "t5"),
      answered.withoutOrganizationChat(), answered.withPlace(null, "t5")];
    const changed = answered.withGitHubAccountAnswer("work-account", false, "t6").withGitHubAccountAnswer("side-account", true, "t7");

    Assert.areEqual(JSON.stringify([null, null]), JSON.stringify([chat.gitHubAccountAnswerOf("work-account"), chat.gitHubAccountAnswerOf("side-account")]));
    Assert.isFalse(Object.hasOwn(chat.toJson(), "allowedGitHubAccounts") || Object.hasOwn(chat.toJson(), "refusedGitHubAccounts"));
    Assert.areEqual("t4", answered.updatedAt);
    Assert.areEqual(JSON.stringify([true, false, null]),
      JSON.stringify(["work-account", "side-account", "other"].map(t => Chat.fromJson(answered.toJson()).gitHubAccountAnswerOf(t))));
    Assert.areEqual(JSON.stringify(copies.map(() => "work-account|side-account")),
      JSON.stringify(copies.map(t => `${t.allowedGitHubAccounts.join(",")}|${t.refusedGitHubAccounts.join(",")}`)));
    Assert.areEqual("side-account|work-account", `${changed.allowedGitHubAccounts.join(",")}|${changed.refusedGitHubAccounts.join(",")}`);
    Assert.throws(() => chat.withGitHubAccountAnswer(" ", true, "t3"), ArgumentException);
    Assert.areEqual("$.refusedGitHubAccounts", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, refusedGitHubAccounts: "x" }), JsonException).path);
  }

  @TestMethod
  public keepsTheDefaultTeammatesSettingsWhileAnotherAnswersThroughEveryCopyAndJsonUntilTheyAreChosenAgain(): void {
    const chat = Chat.fromJson(ChatTests.json).withResponder(null);
    const low = new ChatResponder(null, new RequestedSettings("claude", null, null, null, "plan"), "prv-1");
    const high = new ChatResponder(null, new RequestedSettings("claude", null, null, null, "bypass"), "prv-1");
    const modeOf = (t: Chat): string | null => t.defaultSettings?.requested?.mode ?? null;
    const kept = chat.withResponder(high).withResponder(low).withResponder(new ChatResponder("bob")).withPlanFirst(true);
    const copies = [kept, Chat.fromJson(kept.toJson()), kept.withResponder(new ChatResponder("eve")), kept.withResponder(null), kept.withTitle("Renamed", "t5"),
      kept.withFolder("E:/site"), kept.withAttachedFolder("E:/site", "t5"), kept.withExtraFolders(["E:/api"], "t5"), kept.withSessionReset(true, "t5"),
      kept.withForkedSession(null, "t5"), kept.asEdited(), kept.withChosenTitle("Chosen", "t5"), kept.withPlanApproved("bob"),
      kept.withPlanApproved(null).withPlanReopened(null), kept.withPlanFirst(false), kept.withProjectId("prj-2", "t5"), kept.withoutOrganizationChat(),
      kept.withPlace(null, "t5"), kept.withGitHubAccountAnswer("work-account", true, "t5")];
    const chosen = kept.withResponder(high);

    Assert.isNull(chat.withResponder(new ChatResponder("bob")).defaultSettings);
    Assert.areEqual(copies.map(() => "plan").join(","), copies.map(modeOf).join(","));
    Assert.areEqual("bypass", modeOf(chosen));
    Assert.isFalse(Object.hasOwn(chosen.toJson(), "defaultResponder"));
    Assert.areEqual("$.defaultResponder", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, defaultResponder: "x" }), JsonException).path);
  }

  @TestMethod
  public movesToAnotherProject(): void {
    const chat = Chat.fromJson(ChatTests.json);

    const moved = chat.withProjectId("prj-2", "t9");

    Assert.areEqual("prj-1", chat.projectId);
    Assert.areEqual("prj-2", moved.projectId);
    Assert.areEqual("t9", moved.updatedAt);
    Assert.areEqual(chat.title, moved.title);
    Assert.throws(() => chat.withProjectId(String.empty, "t9"), ArgumentException);
  }

  @TestMethod
  public keepsTheBrowserWorkspacesItMovedAwayFromTheLatestFirstThroughEveryCopyAndJsonAndDropsTheOneItMovesBackTo(): void {
    const outside = Chat.fromJson({ ...ChatTests.json, projectId: null });
    const moved = outside.withProjectId("prj-1", "t4").withProjectId("prj-2", "t5");
    const copies = [moved.withTitle("Renamed", "t6"), moved.withFolder("F:/company"), moved.withOwnFolder("D:/data/chats/conv-1"), moved.withAttachedFolder("E:/site", "t6"),
      moved.withExtraFolders(["E:/api"], "t6"), moved.withSessionReset(true, "t6"), moved.withForkedSession(null, "t6"), moved.withResponder(new ChatResponder("bob")),
      moved.withResponder(null), moved.withoutOrganizationChat(), moved.withPlace(null, "t6"), moved.asEdited(), moved.withChosenTitle("Chosen", "t6"),
      moved.withGitHubAccountAnswer("ada", true, "t6"), moved.withPlanFirst(true).withPlanApproved("bob"),
      moved.withPlanFirst(true).withPlanApproved(null).withPlanReopened(null), moved.withPlanFirst(false), Chat.fromJson(moved.toJson())];

    Assert.areEqual(JSON.stringify(["teamrun-chats", []]), JSON.stringify([outside.pageWorkspace, outside.pageWorkspaces]));
    Assert.areEqual(JSON.stringify(["prj-2", ["prj-1", "teamrun-chats"]]), JSON.stringify([moved.pageWorkspace, moved.pageWorkspaces]));
    Assert.areEqual(JSON.stringify(copies.map(() => ["prj-1", "teamrun-chats"])), JSON.stringify(copies.map(t => t.pageWorkspaces)));
    Assert.areEqual(JSON.stringify(["prj-2", "teamrun-chats"]), JSON.stringify(moved.withProjectId("prj-1", "t6").pageWorkspaces));
    Assert.areEqual(JSON.stringify(["prj-1", "teamrun-chats"]), JSON.stringify(moved.withProjectId("prj-2", "t6").pageWorkspaces));
    Assert.isFalse(Object.hasOwn(outside.toJson(), "pageWorkspaces"));
    Assert.throws(() => Chat.fromJson({ ...ChatTests.json, pageWorkspaces: [" "] }), ArgumentException);
    Assert.areEqual("$.pageWorkspaces", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, pageWorkspaces: "prj-1" }), JsonException).path);
  }

  @TestMethod
  public marksAndClearsTheSessionReset(): void {
    const chat = Chat.fromJson({ id: "conv-1", projectId: "prj-1", title: "Old", createdAt: "t1", updatedAt: "t2" });

    const marked = chat.withSessionReset(true, "t3");

    Assert.isFalse(chat.sessionReset);
    Assert.isTrue(marked.sessionReset);
    Assert.areEqual("t3", marked.updatedAt);
    Assert.isTrue(marked.withTitle("New", "t4").sessionReset);
    Assert.isTrue(Chat.fromJson(marked.toJson()).sessionReset);
    Assert.isFalse(marked.withSessionReset(false, "t5").sessionReset);

    const forked = marked.withForkedSession(new ForkedSession("codex", null, "thread-2"), "t6");
    Assert.isFalse(forked.sessionReset);
    Assert.areEqual("thread-2", forked.forkedSession?.nativeSessionId);
    Assert.areEqual("thread-2", forked.withTitle("New", "t7").forkedSession?.nativeSessionId);
    Assert.areEqual("codex", Chat.fromJson(forked.toJson()).forkedSession?.kind);
    Assert.isNull(forked.withSessionReset(true, "t8").forkedSession);
    Assert.isNull(forked.withForkedSession(null, "t9").forkedSession);
    Assert.isNull(Chat.fromJson({ id: "c", projectId: "p", title: "T", createdAt: "t1", updatedAt: "t2" }).forkedSession);
    Assert.isNull(Chat.fromJson({ ...forked.toJson(), forkedSession: null }).forkedSession);
  }

  @TestMethod
  public keepsTheChosenResponderThroughEveryCopyWithoutMovingTheUpdateTime(): void {
    const chat = Chat.fromJson({ id: "c", projectId: "p", title: "T", createdAt: "t1", updatedAt: "t2" });

    const chosen = chat.withResponder(new ChatResponder("bob"));
    const fallback = chat.withResponder(new ChatResponder(null, new RequestedSettings("codex", "gpt-5", "high"), "a1"));

    Assert.isNull(chat.responder);
    Assert.areEqual(["bob", "t2"].join(","), [chosen.responder?.teammateId, chosen.updatedAt].join(","));
    Assert.areEqual("bob", Chat.fromJson(chosen.toJson()).responder?.teammateId);
    const read = Chat.fromJson(fallback.toJson()).responder;
    Assert.areEqual("null codex gpt-5 high a1", `${read?.teammateId} ${read?.requested?.kind} ${read?.requested?.model} ${read?.requested?.effort} ${read?.providerId}`);
    for (const copy of [chosen.withTitle("New", "t3"), chosen.withProjectId("p2", "t3"), chosen.withSessionReset(true, "t3"),
      chosen.withForkedSession(new ForkedSession("codex", null, "thread-2"), "t3")])
      Assert.areEqual("bob", copy.responder?.teammateId);
    Assert.isNull(chosen.withResponder(null).responder);
    Assert.isNull(Chat.fromJson({ ...chosen.toJson(), responder: null }).responder);
    Assert.areEqual("$.responder.teammateId", Assert.throws(() => Chat.fromJson({ ...chosen.toJson(), responder: { teammateId: 5 } }), JsonException).path);
    Assert.areEqual("$.responder", Assert.throws(() => Chat.fromJson({ ...chosen.toJson(), responder: { teammateId: null, requested: null,
      providerId: null } }), JsonException).path);
  }

  @TestMethod
  public keepsTheEditedMarkThroughEveryCopyAndReadsItAsFalseFromAnOlderRow(): void {
    const chat = Chat.fromJson({ id: "c", projectId: "p", title: "T", createdAt: "t1", updatedAt: "t2" });

    const edited = chat.asEdited();

    Assert.isFalse(chat.edited);
    Assert.areEqual(["true", "t2", "T"].join(","), [edited.edited, edited.updatedAt, edited.title].join(","));
    Assert.isTrue(Chat.fromJson(edited.toJson()).edited);
    for (const copy of [edited.withTitle("New", "t3"), edited.withProjectId("p2", "t3"), edited.withSessionReset(true, "t3"),
      edited.withForkedSession(new ForkedSession("codex", null, "thread-2"), "t3"), edited.withResponder(new ChatResponder("bob"))])
      Assert.isTrue(copy.edited);
    Assert.isFalse(chat.withResponder(new ChatResponder("bob")).edited);
    Assert.areEqual("$.edited", Assert.throws(() => Chat.fromJson({ ...edited.toJson(), edited: "yes" }), JsonException).path);
  }

  @TestMethod
  public keepsAChatWithoutAProjectAndItsOwnFolderThroughEveryCopyUntilItMovesIntoAProject(): void {
    const own = Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "D:\data\chats\conv-1" });
    const copies = [own.withTitle("Renamed", "t3"), own.withSessionReset(true, "t3"), own.withForkedSession(null, "t3"), own.withResponder(null), own.asEdited()];

    Assert.isNull(own.projectId);
    Assert.areEqual(JSON.stringify(own.toJson()), JSON.stringify(Chat.fromJson(own.toJson()).toJson()));
    Assert.areEqual(JSON.stringify(copies.map(() => [null, "D:\data\chats\conv-1"])), JSON.stringify(copies.map(t => [t.projectId, t.folder])));
    Assert.areEqual(JSON.stringify(["prj-2", null]), JSON.stringify([own.withProjectId("prj-2", "t4").projectId, own.withProjectId("prj-2", "t4").folder]));
    Assert.areEqual("E:\chats\conv-1", own.withFolder("E:\chats\conv-1").folder);
    Assert.isNull(own.withFolder(null).folder);
    Assert.isNull(Chat.fromJson({ id: "c", projectId: "p", title: "T", createdAt: "t1", updatedAt: "t2" }).folder);
    Assert.throws(() => own.withFolder(" "), ArgumentException);
    Assert.areEqual("$.folder", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, folder: 3 }), JsonException).path);
    Assert.areEqual("$.projectId", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, projectId: 3 }), JsonException).path);
  }

  @TestMethod
  public keepsPlanFirstThroughEveryCopyAndWritesItOnlyWhenOn(): void {
    const chat = Chat.fromJson(ChatTests.json);
    const planning = chat.withPlanFirst(true);
    const copies = [planning.withTitle("Renamed", "t3"), planning.withProjectId("prj-2", "t3"), planning.withFolder("E:\chats\conv-1"),
      planning.withSessionReset(true, "t3"), planning.withForkedSession(null, "t3"), planning.withResponder(new ChatResponder("bob")), planning.asEdited()];

    Assert.isFalse(chat.planFirst);
    Assert.areEqual(JSON.stringify(ChatTests.json), JSON.stringify(chat.toJson()));
    Assert.areEqual(JSON.stringify({ ...ChatTests.json, planFirst: true }), JSON.stringify(planning.toJson()));
    Assert.isTrue(Chat.fromJson(planning.toJson()).planFirst);
    Assert.areEqual(JSON.stringify(copies.map(() => true)), JSON.stringify(copies.map(t => t.planFirst)));
    Assert.isFalse(planning.withPlanFirst(false).planFirst);
    Assert.areEqual("$.planFirst", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, planFirst: "yes" }), JsonException).path);
  }

  @TestMethod
  public plansFirstForEachMemberUntilItsOwnPlanIsApprovedAndForEveryMemberAgainOnceTurnedOn(): void {
    const planning = Chat.fromJson(ChatTests.json).withPlanFirst(true);
    const approved = planning.withPlanApproved("bob").withPlanApproved("bob").withPlanApproved(null);
    const copies = [approved.withTitle("Renamed", "t3"), approved.withProjectId("prj-2", "t3"), approved.withFolder("E:/chats/conv-1"),
      approved.withSessionReset(true, "t3"), approved.withForkedSession(null, "t3"), approved.withResponder(new ChatResponder("bob")), approved.asEdited()];
    const members = (chat: Chat): string => ["bob", "carol", null].map(t => chat.plansFirst(t)).join(",");

    Assert.areEqual("true,true,true", members(planning));
    Assert.areEqual("false,true,true", members(planning.withPlanApproved("bob")));
    Assert.areEqual("false,true,false", members(approved));
    Assert.areEqual(JSON.stringify({ ...ChatTests.json, planFirst: true, approvedPlanTeammates: ["bob"], approvedResponderPlan: true }),
      JSON.stringify(approved.toJson()));
    Assert.areEqual("false,true,false", members(Chat.fromJson(approved.toJson())));
    Assert.areEqual(JSON.stringify(copies.map(() => "false,true,false")), JSON.stringify(copies.map(members)));
    Assert.areEqual("true,true,true", members(approved.withPlanFirst(true)));
    Assert.areEqual(JSON.stringify({ ...ChatTests.json, planFirst: true }), JSON.stringify(approved.withPlanFirst(true).toJson()));
    Assert.areEqual("false,false,false", members(approved.withPlanFirst(false)));
    Assert.areEqual(JSON.stringify(ChatTests.json), JSON.stringify(Chat.fromJson(ChatTests.json).withPlanApproved("bob").toJson()));
    Assert.areEqual("true,true,false", members(approved.withPlanReopened("bob").withPlanReopened("bob")));
    Assert.areEqual("false,true,true", members(approved.withPlanReopened(null)));
    Assert.areEqual(JSON.stringify(planning.toJson()), JSON.stringify(planning.withPlanApproved("bob").withPlanReopened("bob").toJson()));
    Assert.areEqual(JSON.stringify(ChatTests.json), JSON.stringify(Chat.fromJson(ChatTests.json).withPlanReopened("bob").toJson()));
    Assert.areEqual("$.approvedPlanTeammates.0",
      Assert.throws(() => Chat.fromJson({ ...ChatTests.json, approvedPlanTeammates: [1] }), JsonException).path);
    Assert.throws(() => new Chat("conv-1", null, "Add login", "t1", "t1", false, null, null, false, null, true, [" "]), ArgumentException);
  }

  @TestMethod
  public holdsTheChatHeader(): void {
    const chat = new Chat("conv-2", "prj-1", "Fix tests", "t1", "t2");

    Assert.areEqual("Fix tests", chat.title);
    Assert.areEqual("t2", chat.updatedAt);
  }

  @TestMethod
  public keepsWhenItWasArchivedThroughEveryCopyAndJsonUntilItIsTakenBack(): void {
    const chat = Chat.fromJson(ChatTests.json);
    const archived = chat.withArchive(new ChatArchive("t3", "t4", true));
    const place = new ChatPlace("org-1", OrganizationParent.department("d1"));
    const inherited = new ChatInheritance(null, null, false, null, false, "bob");
    const copies = [archived.withTitle("Renamed", "t4"), archived.withProjectId("prj-2", "t4"), archived.withFolder("E:/site"), archived.withOwnFolder("E:/own"),
      archived.withAttachedFolder("E:/site", "t4"), archived.withExtraFolders(["E:/more"], "t4"), archived.withSessionReset(true, "t4"),
      archived.withForkedSession(null, "t4"), archived.withResponder(new ChatResponder("bob")), archived.withModeAsked(inherited), archived.withHeir("bob"),
      archived.withoutOrganizationChat(), archived.withPlace(place, "t4"), archived.asEdited(), archived.withChosenTitle("Chosen", "t4"),
      archived.withGitHubAccountAnswer("octo", true, "t4"), archived.withPlanFirst(true), archived.withPlanApproved("bob"), archived.withPlanReopened("bob")];

    Assert.isFalse(chat.isArchived);
    Assert.isFalse(Object.hasOwn(chat.toJson(), "archive"));
    Assert.isTrue(archived.isArchived);
    Assert.areEqual(chat.updatedAt, archived.updatedAt);
    Assert.areEqual(copies.map(() => "t3,t4,true").join(),
      copies.map(t => Chat.fromJson(t.toJson()).archive).map(t => [t?.at, t?.seenAt, t?.hasNews].join()).join());
    Assert.areEqual(JSON.stringify(chat.toJson()), JSON.stringify(archived.withArchive(null).toJson()));
  }

  @TestMethod
  public namesTheMessageThatTookItBackUntilItIsArchivedAgain(): void {
    const back = Chat.fromJson(ChatTests.json).withArchive(null, new ChatReturn("m1", "Reviewer"));

    Assert.areEqual("m1,Reviewer", [back.returnedBy?.messageId, Chat.fromJson(back.withTitle("Renamed", "t4").toJson()).returnedBy?.senderName].join());
    Assert.isNull(back.withArchive(new ChatArchive("t5")).returnedBy);
  }

  @TestMethod
  public rejectsBlankRequiredText(): void {
    Assert.throws(() => new Chat(String.empty, "prj", "Title", "t1", "t2"), ArgumentException);
    Assert.throws(() => new Chat("conv", String.empty, "Title", "t1", "t2"), ArgumentException);
    Assert.throws(() => new Chat("conv", "prj", " ", "t1", "t2"), ArgumentException);
    Assert.throws(() => new Chat("conv", "prj", "Title", String.empty, "t2"), ArgumentException);
    Assert.throws(() => new Chat("conv", "prj", "Title", "t1", String.empty), ArgumentException);
  }

  @TestMethod
  public roundTripsThroughJson(): void {
    const chat = Chat.fromJson(ChatTests.json);

    Assert.areEqual("conv-1", chat.id);
    Assert.areEqual("Add login", chat.title);
    Assert.areEqual(JSON.stringify(ChatTests.json), JSON.stringify(chat.toJson()));
  }

  @TestMethod
  public reportsMissingFieldsWithTheirPath(): void {
    Assert.areEqual("$.title", Assert.throws(() => Chat.fromJson({ ...ChatTests.json, title: undefined }), JsonException).path);
  }

  @TestMethod
  public worksInItsProjectsFolderOrItsAttachedOneOrItsOrganizationsOrItsOwn(): void {
    const organizations = [new Organization("o1", "Studio", "/work/studio", 0, "t1", "t1", [], [], []),
      new Organization("o2", "Lab", null, 1, "t1", "t1", [], [], [])];
    const chatIn = (organizationId: string): Chat =>
      Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "/own", organizationChat: new OrganizationChat(organizationId, "t1").toJson() });
    const placed = Chat.fromJson({ ...ChatTests.json, projectId: null, folder: "/own",
      place: new ChatPlace("o1", OrganizationParent.teammate("t1")).toJson() });
    const inProject = Chat.fromJson(ChatTests.json);

    Assert.areEqual("/work/studio /own /own /work/studio /own", [chatIn("o1"), chatIn("o2"), chatIn("gone"), placed, placed.withPlace(null, "t2")]
      .map(t => t.mainFolderIn(null, organizations)).join(" "));
    Assert.areEqual("/work/site", chatIn("o1").withAttachedFolder("/work/site", "t2").mainFolderIn(null, organizations));
    Assert.areEqual("/work/app null", `${inProject.mainFolderIn("/work/app", organizations)} ${inProject.mainFolderIn(null, organizations)}`);
  }

  @TestMethod
  public producesARenamedCopy(): void {
    const chat = new Chat("c1", "p1", "Old", "t1", "t1");

    const renamed = chat.withTitle("New", "t2");

    Assert.areEqual("Old", chat.title);
    Assert.areEqual("New", renamed.title);
    Assert.areEqual("t2", renamed.updatedAt);
    Assert.areEqual("t1", renamed.createdAt);
    Assert.throws(() => chat.withTitle(" ", "t2"), ArgumentException);
  }
}
