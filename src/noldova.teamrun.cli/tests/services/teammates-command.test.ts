/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import {
  AuthStatus,
  ContextUsage,
  ChatIdParams,
  ChatListParams,
  ChatMember,
  ChatReplySettings,
  Department,
  Harness,
  MessageStatus,
  NodeType,
  Organization,
  OrganizationParent,
  PlanUsage,
  PlanWindow,
  PlanWindowName,
  Provider,
  ProviderContextWindows,
  ProviderIdentity,
  ProviderListModelsParams,
  ProviderModel,
  ProviderModelList,
  ReplyUsage,
  RequestedSettings,
  Teammate,
  TeammatePlacement,
  TeammateUsage
} from "@noldova/teamrun.protocol";

import { RecordingCliContext } from "../fixtures/recording-cli-context.fixture.js";
import { SampleData } from "../fixtures/sample-data.fixture.js";

@TestClass
export class TeammatesCommandTests {
  @TestMethod
  public async listsEachTeammatesProviderAccountModelChatsAnsweringAndUsage(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.areEqual([
      "t1  Alice  Provider  provider Work (dev@example.com), model gpt-5, effort high  chats: Release (c1), Notes (c2)  answering",
      "  role: Review",
      "  context window: the provider's own, the model allows 100K to 1M",
      "  in Notes (c2) instead: model gpt-5-mini, effort low, mode plan",
      "  last reply in Release (c1): 1200 input tokens, 300 output tokens, $0.0200, context 4000 of 200000 tokens",
      "  last reply in chat c3: 10 input tokens",
      "  plan: FiveHour 40% used, Weekly",
      "  in Acme: the Devs department, reports to the person",
      "t2  Chat GPT  Provider  provider Work (dev@example.com)  chats: Release (c1)  idle",
      "  plan: FiveHour 40% used, Weekly",
      "  in Acme: the Devs department, reports to Alice",
      "t3  Bob  Provider  provider (deleted provider)  no chats  idle",
      "t4  Dana  Provider  provider Home  chats: Scratch (c4)  idle",
      "  context window: 500K",
      "  in Acme: the Devs department, reports to Alice",
      "t5  Eve  Provider  provider Pilot (octo)  no chats  idle",
      "  in Lab: no department, reports to t9",
      "t6  Finn  Provider  provider Desk (Account not reported)  no chats  idle",
      "  in Lab: no department, reports to the person"
    ].join("\n"), result.text);
  }

  @TestMethod
  public async namesOnlyTheSettingsChosenInEachChat(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    const next = new RequestedSettings("codex", "gpt-5", "high", "fast", "plan");
    context.answer("teamrun.chatReplySettingsList", t => ChatListParams.fromJson(t).projectId === SampleData.notes.projectId ? [
      new ChatReplySettings("c1", "t1", "a1", next, ["speed"]).toJson(),
      new ChatReplySettings("c2", "t1", "a1", next, ["model", "effort", "mode"]).toJson()
    ] : []);

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.areEqual("  in Release (c1) instead: speed fast|  in Notes (c2) instead: model gpt-5, effort high, mode plan",
      result.text.split("\n").filter(t => t.includes(" instead: ")).join("|"));
  }

  @TestMethod
  public async namesTheProviderChosenInAChatByItsLabelOrItsKindOnceItIsGone(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    context.answer("teamrun.chatReplySettingsList", t => ChatListParams.fromJson(t).projectId === SampleData.notes.projectId ? [
      new ChatReplySettings("c1", "t1", "a2", new RequestedSettings("claude", null, null), ["provider"]).toJson(),
      new ChatReplySettings("c2", "t1", "gone", new RequestedSettings("claude", "opus", null), ["provider", "model"]).toJson()
    ] : []);

    const result = await context.runAsync("teamrun.listTeammates");
    const listed = JsonReader.fromValue({ rows: result.value }).readObjectArray("rows")[0]?.readObjectArray("chatSettings");

    Assert.areEqual("  in Release (c1) instead: provider Home|  in Notes (c2) instead: provider claude, model opus",
      result.text.split("\n").filter(t => t.includes(" instead: ")).join("|"));
    Assert.areEqual("Home,claude", listed?.map(t => t.readString("provider")).join(","));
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
  public async givesOnlyTheFirstLineOfATeammatesRoleInItsTextAndItsJson(lineBreak: string): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    const teammate = new Teammate("t1", "Alice", `Reviews pull requests${lineBreak}Her own instructions`, "a1", Harness.Provider, null, null, SampleData.time,
      SampleData.time);
    context.answer("teamrun.teammateList", () => [teammate.toJson()]);

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.areEqual("  role: Reviews pull requests", result.text.split("\n").filter(t => t.includes("role: ")).join("|"));
    Assert.areEqual("Reviews pull requests", JsonReader.fromValue({ rows: result.value }).readObjectArray("rows")[0]?.readString("role"));
    Assert.isFalse(`${result.text}${JSON.stringify(result.value)}`.includes("instructions"));
  }

  @TestMethod
  public async showsEachTeammateTheLimitsItsOwnModelShares(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    const usage = (pool: string, used: number): PlanUsage =>
      new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, used, null, null, null, false, null, pool)], SampleData.time);
    context.answer("teamrun.providerKindList", () => [SampleData.pooledKind.toJson()])
      .answer("teamrun.planUsageList", () => [usage("gemini", 100), usage("3p", 10)].map(t => t.toJson()));

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.areEqual("  plan: FiveHour 10% used,  plan: FiveHour 100% used", result.text.split("\n").filter(t => t.startsWith("  plan:")).join(","));
  }

  @TestMethod
  public async saysATeammatesStopBeforeTheWindowsItsModelShares(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    const room = new PlanWindow(PlanWindowName.FiveHour, 20, null, null, null, false, null, "gemini");
    context.answer("teamrun.providerKindList", () => [SampleData.pooledKind.toJson()])
      .answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", [room], SampleData.time, null, true, null).toJson(),
        new PlanUsage("codex", "a1", [], SampleData.time, null, true, "2026-10-22T05:00:00.000Z", "3p").toJson()]);

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.areEqual("  plan: used up, resets 2026-10-22T05:00:00.000Z|  plan: used up, no reset time reported, FiveHour 20% used",
      result.text.split("\n").filter(t => t.startsWith("  plan:")).join("|"));
  }

  @TestMethod
  public async readsEachTeammatesProviderModelsOnceAndListsTheTeammatesOfAProviderWhoseModelsCantBeReadWithoutTheirBounds(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.areEqual(JSON.stringify(["a1", "a2", "a3", "a4"]),
      JSON.stringify(context.payloadsOf("teamrun.providerModelCatalog").map(t => ProviderListModelsParams.fromJson(t).providerId)));
    Assert.isTrue(result.text.includes("t4  Dana"));
  }

  @TestMethod
  @TestData(null, null, "the model allows any size")
  @TestData(100000, null, "the model allows 100K or more")
  @TestData(2048, null, "the model allows 2.048K or more")
  @TestData(null, 1000000, "the model allows up to 1M")
  public async namesOnlyTheBoundsTheProviderReportsForATeammatesModel(minimum: number | null, maximum: number | null, named: string): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    const windows = new ProviderContextWindows([], minimum, maximum, false);
    const model = new ProviderModel("gpt-5", "GPT-5", "", null, false, null, null, null, {}, [], null, windows);
    context.answer("teamrun.providerModelCatalog", () => new ProviderModelList([model], true).toJson());

    const result = await context.runAsync("teamrun.listTeammates");

    Assert.isTrue(result.text.includes(`  context window: the provider's own, ${named}\n`), result.text);
  }

  @TestMethod
  public async asksEveryProviderForItsModelsAtOnceAndPassesOnAFailureThatIsntTheRuntimes(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    const defect = new Error("The catalog request broke.");
    context.answer("teamrun.providerModelCatalog", () => {
      throw defect;
    });

    const failure = await Assert.throwsAsync(() => context.runAsync("teamrun.listTeammates"), Error);

    Assert.isTrue(failure === defect);
    Assert.areEqual(4, context.payloadsOf("teamrun.providerModelCatalog").length);
  }

  @TestMethod
  public async givesTheSameFieldsInItsJsonWithThePlanItsPlanReadNamesForAnAccountThatNamesNoneLeavingOutWhatTheProviderDoesNotReport(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();

    const rows = JsonReader.fromValue({ rows: (await context.runAsync("teamrun.listTeammates")).value }).readObjectArray("rows").map(t => t.toJson());

    Assert.areEqual(JSON.stringify({
      id: "t1", name: "Alice", role: "Review", harness: "Provider",
      provider: { id: "a1", kind: "codex", label: "Work", email: "dev@example.com", plan: "plus", organization: "Acme" },
      model: "gpt-5", effort: "high", speed: null, mode: null, contextWindow: null,
      contextWindows: { presets: [200000, 1000000], minimum: 100000, maximum: 1000000, reported: true },
      chats: [{ id: "c1", title: "Release" }, { id: "c2", title: "Notes" }],
      chatSettings: [{ chatId: "c2", model: "gpt-5-mini", effort: "low", mode: "plan" }], answering: true,
      usage: [{ chatId: "c1", inputTokens: 1200, outputTokens: 300, costUsd: 0.02, contextTokens: 4000, contextWindowTokens: 200000 }, { chatId: "c3", inputTokens: 10 }],
      planWindows: [{ name: "FiveHour", usedPercent: 40, unlimited: false }, { name: "Weekly", used: 2, allowance: 10, unlimited: false }],
      planStops: [],
      organizations: [{ id: "o1", name: "Acme", department: "Devs", manager: null }]
    }), JSON.stringify(rows[0]));
    Assert.areEqual(JSON.stringify([{ id: "o1", name: "Acme", department: "Devs", manager: { id: "t1", name: "Alice" } }]), JSON.stringify(rows[3]?.["organizations"]));
    Assert.areEqual(JSON.stringify([[{ id: "o2", name: "Lab", department: null, manager: { id: "t9", name: null } }], [{ id: "o2", name: "Lab", department: null, manager: null }]]),
      JSON.stringify([rows[4]?.["organizations"], rows[5]?.["organizations"]]));
    Assert.areEqual(JSON.stringify([{ chatId: "c1" }]), JSON.stringify(rows[1]?.["usage"]));
    Assert.areEqual(JSON.stringify({
      id: "t3", name: "Bob", role: null, harness: "Provider", provider: null, model: null, effort: null, speed: null, mode: null, contextWindow: null,
      contextWindows: null, chats: [], chatSettings: [],
      answering: false, usage: [], planWindows: [], planStops: [],
      organizations: []
    }), JSON.stringify(rows[2]));
    Assert.areEqual(JSON.stringify({ id: "a2", kind: "claude", label: "Home" }), JSON.stringify(rows[3]?.["provider"]));
    Assert.areEqual(JSON.stringify({ id: "a3", kind: "copilot", label: "Pilot", userName: "octo", plan: "pro" }), JSON.stringify(rows[4]?.["provider"]));
    Assert.areEqual(JSON.stringify({ id: "a4", kind: "codex", label: "Desk" }), JSON.stringify(rows[5]?.["provider"]));
    Assert.areEqual(JSON.stringify([[null, null], [500000, null], [null, null]]),
      JSON.stringify([rows[1], rows[3], rows[4]].map(t => [t?.["contextWindow"], t?.["contextWindows"]])));
    Assert.isFalse(JSON.stringify(rows).includes("/profiles/"));
  }

  @TestMethod
  public async saysThatATeammateAnswersOnlyOnceItsReplyHasBegunAlsoWhileItWaitsForADecision(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();
    context.answer("teamrun.messageListOpen", () => [SampleData.reply("m9", "c1", 4, MessageStatus.AwaitingApproval, [], SampleData.alice),
      SampleData.reply("m10", "c1", 5, MessageStatus.Pending, [], SampleData.chat)].map(t => t.toJson()));

    const result = await context.runAsync("teamrun.listTeammates");

    const rows = JsonReader.fromValue({ rows: result.value }).readObjectArray("rows");
    Assert.areEqual("t1 true,t2 false", rows.slice(0, 2).map(t => `${t.readString("id")} ${String(t.readBoolean("answering"))}`).join(","));
    Assert.isTrue(result.text.includes("t2  Chat GPT  Provider  provider Work (dev@example.com)  chats: Release (c1)  idle"), result.text);
  }

  @TestMethod
  public async listsOnlyTheOrganizationsTheCallingTeammateIsPlacedInAndNoneForACallWithNoTeammate(): Promise<void> {
    const context = await TeammatesCommandTests.activateAsync();

    const inAcme = await TeammatesCommandTests.organizationsAsync(context, { caller: "t2" });
    const inLab = await TeammatesCommandTests.organizationsAsync(context, { caller: "t6" });
    const outside = await TeammatesCommandTests.organizationsAsync(context, { caller: "t3" });
    const unscoped = await TeammatesCommandTests.organizationsAsync(context, { caller: "" });
    const person = await TeammatesCommandTests.organizationsAsync(context, {});
    const text = (await context.runAsync("teamrun.listTeammates", { caller: "t6" })).text;

    Assert.areEqual("o1,o1,o1", inAcme);
    Assert.areEqual("o2,o2", inLab);
    Assert.areEqual(String.empty, outside);
    Assert.areEqual(String.empty, unscoped);
    Assert.areEqual("o1,o1,o1,o2,o2", person);
    Assert.areEqual("false true", `${String(text.includes("in Acme:"))} ${String(text.includes("in Lab:"))}`, text);
  }

  private static async organizationsAsync(context: RecordingCliContext, values: Readonly<Record<string, string>>): Promise<string> {
    const rows = JsonReader.fromValue({ rows: (await context.runAsync("teamrun.listTeammates", values)).value }).readObjectArray("rows");
    return rows.flatMap(t => t.readObjectArray("organizations").map(u => u.readString("id"))).join(",");
  }

  private static catalogOf(providerId: string | null): ProviderModelList {
    if (providerId === "a2")
      throw new MethodFailureException(new Failure(FailureCode.Conflict, "The provider couldn't list its models."));
    const windows = new ProviderContextWindows([200000, 1000000], 100000, 1000000, true);
    return providerId === "a1" ? new ProviderModelList([new ProviderModel("gpt-5", "GPT-5", "", null, false, null, null, null, {}, [], null, windows),
      new ProviderModel("gpt-5-mini", "GPT-5 mini", "", null, true, null, null)], true) : new ProviderModelList([], true);
  }

  private static async activateAsync(): Promise<RecordingCliContext> {
    const time = SampleData.time;
    const work = new Provider("a1", "codex", "Work", "/profiles/a1", AuthStatus.LoggedIn, new ProviderIdentity("dev@example.com", "plus", "Acme"), null, null, null,
      time);
    const home = new Provider("a2", "claude", "Home", "/profiles/a2", AuthStatus.LoggedOut, null, null, null, null, time);
    const pilot = new Provider("a3", "copilot", "Pilot", "/profiles/a3", AuthStatus.LoggedIn, new ProviderIdentity(undefined, "", undefined, "user", "octo"),
      null, null, null, time);
    const desk = new Provider("a4", "codex", "Desk", "/profiles/a4", AuthStatus.LoggedIn, null, null, null, null, time);
    const bob = new Teammate("t3", "Bob", null, "gone", Harness.Provider, null, null, time, time);
    const dana = new Teammate("t4", "Dana", null, "a2", Harness.Provider, null, null, time, time, null, null, 500000);
    const eve = new Teammate("t5", "Eve", null, "a3", Harness.Provider, null, null, time, time);
    const finn = new Teammate("t6", "Finn", null, "a4", Harness.Provider, null, null, time, time);
    const windows = [new PlanWindow(PlanWindowName.FiveHour, 40, null), new PlanWindow(PlanWindowName.Weekly, null, null, 2, 10)];
    const member = (chatId: string, teammateId: string): ChatMember => new ChatMember(chatId, teammateId, time, null, false);
    const members = [member("c1", "t1"), member("c1", "t2"), member("c2", "t1"), member("c4", "t4")];
    const acme = new Organization("o1", "Acme", null, 0, time, time, [new NodeType("u1", "Team", null, null, time, time)],
      [new Department("d1", "Devs", "u1", OrganizationParent.person, "t1", 0, time, time)],
      [new TeammatePlacement("t1", OrganizationParent.department("d1"), 0), new TeammatePlacement("t2", OrganizationParent.department("d1"), 1),
        new TeammatePlacement("t4", OrganizationParent.teammate("t1"), 0)]);
    const lab = new Organization("o2", "Lab", null, 1, time, time, [], [],
      [new TeammatePlacement("t6", OrganizationParent.person, 0), new TeammatePlacement("t9", OrganizationParent.person, 1),
        new TeammatePlacement("t5", OrganizationParent.teammate("t9"), 0)]);
    const context = await RecordingCliContext.activateAsync();
    context.answer("teamrun.teammateList", () => [SampleData.alice, SampleData.chat, bob, dana, eve, finn].map(t => t.toJson()))
      .answer("teamrun.providerList", () => [work.toJson(), home.toJson(), pilot.toJson(), desk.toJson()])
      .answer("teamrun.projectList", () => SampleData.listed.map(t => t.toJson()))
      .answer("teamrun.chatList", t => [SampleData.release, SampleData.notes, SampleData.scratch]
        .filter(u => u.projectId === ChatListParams.fromJson(t).projectId).map(u => u.toJson()))
      .answer("teamrun.chatListMembers", t => members.filter(u => u.chatId === ChatIdParams.fromJson(t).chatId).map(u => u.toJson()))
      .answer("teamrun.chatReplySettingsList", t => ChatListParams.fromJson(t).projectId === SampleData.notes.projectId ? [
        new ChatReplySettings("c2", "t1", "a1", new RequestedSettings("codex", "gpt-5-mini", "low", null, "plan"), ["model", "effort", "mode"]).toJson(),
        new ChatReplySettings("c2", "t2", "a1", new RequestedSettings("codex", null, null), []).toJson()
      ] : [])
      .answer("teamrun.messageListOpen", () => [SampleData.reply("m9", "c1", 4, MessageStatus.Running, [], SampleData.alice).toJson()])
      .answer("teamrun.teammateUsageList", () => [
        new TeammateUsage("t1", "c1", "m8", time, time, new ReplyUsage(1200, 300, 0.02, new ContextUsage(4000, 200000, null))).toJson(),
        new TeammateUsage("t2", "c1", "m7", null, null, new ReplyUsage(null, null, null, null)).toJson(),
        new TeammateUsage("t1", "c3", "m6", time, time, new ReplyUsage(10, null, null, null)).toJson()
      ])
      .answer("teamrun.providerKindList", () => [])
      .answer("teamrun.planUsageList", () => [new PlanUsage("codex", "a1", windows, time, "free").toJson(), new PlanUsage("copilot", "a3", [], time, "pro").toJson(),
        new PlanUsage("claude", "a1", [new PlanWindow(PlanWindowName.WeeklyOpus, 90, null)], time).toJson()])
      .answer("teamrun.organizationList", () => [acme.toJson(), lab.toJson()])
      .answer("teamrun.providerModelCatalog", t => TeammatesCommandTests.catalogOf(ProviderListModelsParams.fromJson(t).providerId).toJson());
    return context;
  }
}
