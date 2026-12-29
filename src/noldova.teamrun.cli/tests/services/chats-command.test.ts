/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import type { JsonValue } from "@noldova/context.json";
import {
  AuthStatus, Chat, ChatArchive, ChatIdParams, ChatListParams, ChatMember, ChatMemberSettings, ChatPlace, ChatReplySettings, Harness, MessageStatus,
  Organization, OrganizationChat, OrganizationParent, Provider, RequestedSettings, Teammate
} from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class ChatsCommandTests {
  @TestMethod
  public async listsTheChatsOfEveryProjectAndThenThoseWithoutOne(): Promise<void> {
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync());
    const listed = new Map<string | null, unknown>([["p1", [SampleData.release.toJson()]], ["p2", [SampleData.notes.toJson()]], [null, [SampleData.scratch.toJson()]]]);
    context.answer("teamrun.chatList", t => listed.get(ChatListParams.fromJson(t).projectId) as never);

    const result = await context.runAsync("teamrun.listChats");

    Assert.areEqual("c1  Release  teammates: Alice, Chat GPT  replying  main folder: /work/site\nc2  Notes  no teammates  idle  main folder: /work/docs\n"
      + "c4  Scratch  no teammates  idle  main folder: /data/chats/c4", result.text);
    Assert.areEqual("p1,p2,null", context.payloadsOf("teamrun.chatList").map(t => String(ChatListParams.fromJson(t).projectId)).join(","));
    Assert.areEqual("null", JSON.stringify((result.value as readonly { readonly projectId: unknown }[])[2]?.projectId));
  }

  @TestMethod
  public async listsOnlyTheGivenProjectsChats(): Promise<void> {
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync());
    context.answer("teamrun.chatList", () => [SampleData.notes.toJson()]);

    const result = await context.runAsync("teamrun.listChats", { project: "p2" });

    Assert.areEqual("c2  Notes  no teammates  idle  main folder: /work/docs", result.text);
    Assert.areEqual(1, context.payloadsOf("teamrun.chatList").length);
    Assert.areEqual("p2", ChatListParams.fromJson(context.payloadsOf("teamrun.chatList")[0]).projectId);
  }

  @TestMethod
  public async printsEachChatsTeammatesAndWhetherAReplyIsRunningAsJson(): Promise<void> {
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync());
    context.answer("teamrun.chatList", () => [SampleData.release.toJson()]);

    const result = await context.runAsync("teamrun.listChats", { project: "p1" });

    Assert.areEqual(JSON.stringify([{ ...SampleData.release.toJson(), mainFolder: "/work/site", teammates: ["Alice", "Chat GPT"], replying: true,
      settings: [] }]), JSON.stringify(result.value));
    Assert.areEqual("c1", ChatIdParams.fromJson(context.payloadsOf("teamrun.chatListMembers")[0]).chatId);
  }

  @TestMethod
  public async saysThatAChatIsReplyingOnlyOnceAReplyInItHasBegun(): Promise<void> {
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync());
    context.answer("teamrun.chatList", () => [SampleData.release.toJson(), SampleData.notes.toJson()])
      .answer("teamrun.messageListOpen", () => [SampleData.reply("m2", "c1", 1, MessageStatus.Pending), SampleData.reply("m3", "c2", 1, MessageStatus.Pending),
        SampleData.reply("m4", "c2", 2, MessageStatus.AwaitingApproval)].map(t => t.toJson()));

    const result = await context.runAsync("teamrun.listChats", { project: "p1" });

    Assert.areEqual("c1  Release  teammates: Alice, Chat GPT  idle  main folder: /work/site\n"
      + "c2  Notes  no teammates  replying  main folder: /work/docs", result.text);
  }

  @TestMethod
  public async namesAMemberNoLongerAmongTheTeammatesByItsId(): Promise<void> {
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
      .answer("teamrun.chatList", () => [SampleData.release.toJson()])
      .answer("teamrun.chatListMembers", () => [new ChatMember("c1", "t9", SampleData.time, null, false).toJson()]);

    const result = await context.runAsync("teamrun.listChats", { project: "p1" });

    Assert.areEqual("c1  Release  teammates: t9  replying  main folder: /work/site", result.text);
  }

  @TestMethod
  public async namesEachChatsTeammatesByNameIgnoringCaseWithAnAccentedNameBesideItsLetterInItsTextAndItsJson(): Promise<void> {
    const names = ["zoe", "Émile", "bob", "Alice", "edgar"];
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
      .answer("teamrun.chatList", () => [SampleData.release.toJson()])
      .answer("teamrun.teammateList", () => names.map(t => new Teammate(t, t, null, "a1", Harness.Provider, null, null, SampleData.time, SampleData.time).toJson()))
      .answer("teamrun.chatListMembers", () => names.map(t => new ChatMember("c1", t, SampleData.time, null, false).toJson()));

    const result = await context.runAsync("teamrun.listChats", { project: "p1" });

    Assert.areEqual("c1  Release  teammates: Alice, bob, edgar, Émile, zoe  replying  main folder: /work/site", result.text);
    Assert.areEqual(JSON.stringify(["Alice", "bob", "edgar", "Émile", "zoe"]), JSON.stringify((result.value as Record<string, JsonValue>[])[0]!["teammates"]));
  }

  @TestMethod
  public async marksAnArchivedChat(): Promise<void> {
    const away = new Chat("c6", "p9", "Lost", SampleData.time, SampleData.time).withArchive(new ChatArchive(SampleData.time));
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync()).answer("teamrun.chatList", () => [away.toJson()]);

    const result = await context.runAsync("teamrun.listChats", { project: "p9" });

    Assert.areEqual("c6  Lost  no teammates  idle  archived  no main folder", result.text);
  }

  @TestMethod
  public async namesEachChatsMainFolderAndExtraFoldersInItsTextAndItsJson(): Promise<void> {
    const attached = new Chat("c5", null, "Plans", SampleData.time, SampleData.time, false, null, null, false, "/work/plans", false, [], false, false,
      "/work/plans", null, null, ["/work/site", "/work/docs"]);
    const lost = new Chat("c6", "p9", "Lost", SampleData.time, SampleData.time);
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
      .answer("teamrun.chatList", () => [attached.toJson(), lost.toJson()]);

    const result = await context.runAsync("teamrun.listChats", { project: "p9" });

    Assert.areEqual("c5  Plans  no teammates  idle  main folder: /work/plans  extra folders: /work/site, /work/docs\nc6  Lost  no teammates  idle  no main folder",
      result.text);
    Assert.areEqual(JSON.stringify([["/work/plans", ["/work/site", "/work/docs"]], [null, null]]),
      JSON.stringify((result.value as Record<string, JsonValue>[]).map(t => [t["mainFolder"], t["extraFolders"]])));
  }

  @TestMethod
  public async namesTheOrganizationsFolderForAChatThatWorksThereAndTheAttachedOneOverIt(): Promise<void> {
    const own = new Chat("c7", null, "Alice", SampleData.time, SampleData.time, false, null, null, false, "/data/chats/c7", false, [], false, false,
      null, new OrganizationChat("o1", "t1"));
    const placed = new Chat("c8", null, "Plan", SampleData.time, SampleData.time, false, null, null, false, "/data/chats/c8", false, [], false, false,
      null, null, new ChatPlace("o1", OrganizationParent.teammate("t1")));
    const listed = [own, placed, own.withAttachedFolder("/work/site", SampleData.time)];
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
      .answer("teamrun.projectList", () => [])
      .answer("teamrun.chatList", () => listed.map(t => t.toJson()))
      .answer("teamrun.organizationList", () => [new Organization("o1", "Studio", "/work/studio", 0, SampleData.time, SampleData.time, [], [], []).toJson()]);

    const result = await context.runAsync("teamrun.listChats");

    Assert.areEqual("c7  Alice  no teammates  idle  main folder: /work/studio\nc8  Plan  no teammates  idle  main folder: /work/studio\n"
      + "c7  Alice  no teammates  idle  main folder: /work/site", result.text);
    Assert.areEqual("/work/studio /work/studio /work/site", (result.value as Record<string, JsonValue>[]).map(t => t["mainFolder"]).join(" "));
  }

  @TestMethod
  @TestData("\n")
  @TestData("\r")
  @TestData("\r\n")
  @TestData("\v")
  @TestData("\f")
  @TestData("\u0085")
  @TestData("\u2028")
  @TestData("\u2029")
  public async givesOnlyTheFirstLineOfATeammatesRole(lineBreak: string): Promise<void> {
    const teammate = new Teammate("t1", "Alice", `Reviews${lineBreak}Her own instructions`, "a1", Harness.Provider, null, null, SampleData.time,
      SampleData.time);
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
      .answer("teamrun.chatList", () => [SampleData.release.toJson()])
      .answer("teamrun.teammateList", () => [teammate.toJson()])
      .answer("teamrun.chatReplySettingsList", () => [new ChatReplySettings("c1", "t1", "a1", new RequestedSettings("codex", null, null), []).toJson()]);

    const result = await context.runAsync("teamrun.listChats", { project: "p1" });

    Assert.areEqual("Alice's own: provider Work; role: Reviews", result.text.split("\n").at(-1));
    Assert.isFalse(JSON.stringify(result.value).includes("instructions"));
  }

  @TestMethod
  public async givesWhatEachTeammatesNextReplyThereUsesMarkingWhatIsSetInTheChat(): Promise<void> {
    const settings = [
      new ChatReplySettings("c1", "t2", "a1", new RequestedSettings("codex", "gpt-4", null), [], true),
      new ChatReplySettings("c1", "t1", "a1", new RequestedSettings("codex", "gpt-5", "high", "fast", "plan", true, 500000),
        ["model", "effort", "speed", "mode"], false,
        new ChatMemberSettings("gpt-4", "low")),
      new ChatReplySettings("c1", null, null, new RequestedSettings("claude", "opus", null), ["provider", "model", "effort"]),
      new ChatReplySettings("c1", "t9", "gone", new RequestedSettings("codex", null, null), [])
    ];
    const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
      .answer("teamrun.chatList", () => [SampleData.release.toJson()])
      .answer("teamrun.chatReplySettingsList", () => settings.map(t => t.toJson()));

    const result = await context.runAsync("teamrun.listChats", { project: "p1" });

    Assert.areEqual(["c1  Release  teammates: Alice, Chat GPT  replying  main folder: /work/site",
      "  Alice: provider Work, model gpt-5 (in this chat), effort high (in this chat), speed fast (in this chat), "
        + "context window 500K, mode plan (in this chat), plan first; "
        + "last ran model gpt-4, effort low",
      "  Chat GPT: provider Work, model gpt-4 (no longer offered)",
      "  default teammate: provider claude (in this chat), model opus (in this chat)",
      "  t9: provider codex",
      "Alice's own: provider Work, model gpt-5, effort high; role: Review",
      "Chat GPT's own: provider Work"].join("\n"), result.text);
    Assert.areEqual(JSON.stringify([
      { teammateId: "t1", name: "Alice", provider: "Work", model: "gpt-5", effort: "high", speed: "fast", contextWindow: 500000, mode: "plan", planFirst: true,
        setInChat: ["model", "effort", "speed", "mode"], ran: { model: "gpt-4", effort: "low", speed: null } },
      { teammateId: "t2", name: "Chat GPT", provider: "Work", model: "gpt-4", unavailableModel: true },
      { name: "default teammate", provider: "claude", model: "opus", setInChat: ["provider", "model"] },
      { teammateId: "t9", name: "t9", provider: "codex" }
    ]), JSON.stringify((result.value as Record<string, JsonValue>[])[0]!["settings"]));
  }

  @TestMethod
  public async leavesOutTheLineOfATeammateWhoUsesItsOwnThereAndGivesEachOnesOwnOnceAtTheEnd(): Promise<void> {
    const bea = new Teammate("t3", "Bea", null, "gone", Harness.Provider, "gpt-5", "high", SampleData.time, SampleData.time, "fast", "plan", 500000);
    const own = new RequestedSettings("codex", "gpt-5", "high", "fast", "plan", false, 500000);
    const others = [new ChatReplySettings("c1", "t3", "a1", own, []), new ChatReplySettings("c1", "t3", "gone", own, ["effort"]),
      new ChatReplySettings("c1", "t3", "gone", own, [], true),
      new ChatReplySettings("c1", "t3", "gone", own, [], false, new ChatMemberSettings("gpt-4", null)),
      new ChatReplySettings("c1", "t3", "gone", own.withPlanFirst(true), []),
      new ChatReplySettings("c1", "t3", "gone", new RequestedSettings("codex", "gpt-4", "high", "fast", "plan", false, 500000), [])];
    const printed: string[] = [];
    const listed: JsonValue[] = [];
    for (const settings of [new ChatReplySettings("c1", "t3", "gone", own, []), ...others]) {
      const context = ChatsCommandTests.answering(await RecordingCliContext.activateAsync())
        .answer("teamrun.chatList", () => [SampleData.release.toJson()])
        .answer("teamrun.teammateList", () => [SampleData.alice.toJson(), bea.toJson()])
        .answer("teamrun.chatReplySettingsList", () => [settings.toJson()]);
      const result = await context.runAsync("teamrun.listChats", { project: "p1" });
      printed.push(result.text ?? String.empty);
      listed.push((result.value as Record<string, JsonValue>[])[0]!["settings"]!);
    }

    Assert.areEqual(["c1  Release  teammates: Alice, t2  replying  main folder: /work/site",
      "Bea's own: provider gone, model gpt-5, effort high, speed fast, context window 500K, mode plan"].join("\n"), printed[0]);
    Assert.areEqual(JSON.stringify([{ teammateId: "t3", name: "Bea", provider: "codex", model: "gpt-5", effort: "high", speed: "fast", contextWindow: 500000,
      mode: "plan" }]), JSON.stringify(listed[0]));
    Assert.areEqual("3,3,3,3,3,3", printed.slice(1).map(t => String(t.split("\n").length)).join(","));
  }

  private static answering(context: RecordingCliContext): RecordingCliContext {
    return context.answer("teamrun.projectList", () => SampleData.listed.map(t => t.toJson()))
      .answer("teamrun.chatReplySettingsList", () => [])
      .answer("teamrun.providerList", () => [new Provider("a1", "codex", "Work", "/profiles/a1", AuthStatus.LoggedIn, null, null, null, null,
        SampleData.time).toJson()])
      .answer("teamrun.teammateList", () => [SampleData.alice.toJson(), SampleData.chat.toJson()])
      .answer("teamrun.organizationList", () => [])
      .answer("teamrun.messageListOpen", () => [SampleData.reply("m2", "c1", 1, MessageStatus.Running).toJson()])
      .answer("teamrun.chatListMembers", t => ChatIdParams.fromJson(t).chatId === "c1"
        ? ["t1", "t2"].map(u => new ChatMember("c1", u, SampleData.time, null, false).toJson()) : []);
  }
}
