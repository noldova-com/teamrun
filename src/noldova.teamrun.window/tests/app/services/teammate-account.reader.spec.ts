/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException } from "@noldova/desktop.window";
import {
  AccountOrder, AuthStatus, ChatMember, ChatMemberSettings, EventName, Harness, LimitPool, Message, MessageAuthor, MessageStatus, MethodName, PlanUsage, PlanWindow,
  PlanWindowName, Provenance, Provider, ProviderListModelsParams, ProviderModel, ProviderSpeed, RequestedSettings, Teammate, TeammateFallback, TeammateUpdateParams
} from "@noldova/teamrun.protocol";

import { TeammateStopReason } from "../../../src/app/enums/teammate-stop-reason";
import type { TeammateAccounts } from "../../../src/app/models/teammate-accounts";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { TeammateAccountReader } from "../../../src/app/services/teammate-account.reader";
import { Resources } from "../../../src/resources";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SessionResets } from "../../fixtures/session-resets.fixture";
import { TeammateFixture } from "../../fixtures/teammate.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("TeammateAccountReader", () => {
  const readAt = "2026-10-22T09:00:00.000Z";
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let people: TeammateFixture;
  let clock: FakeClock;

  const provider = (id: string, enabled: boolean = true, authStatus: AuthStatus = AuthStatus.LoggedIn): Provider =>
    new Provider(id, "codex", id.toUpperCase(), `D:/${id}`, authStatus, null, null, null, null, "t", enabled);
  const plan = (id: string, percent: number, resetsAt: string | null = null, pool: string | null = null): PlanUsage =>
    new PlanUsage("codex", id, [new PlanWindow(PlanWindowName.Weekly, percent, resetsAt, null, null, false, null, pool)], readAt, null, percent === 100);
  const teammate = (fallbacks: readonly (string | TeammateFallback)[], sustain: boolean = true, soonest: boolean = true, own: string = "a1"): Teammate =>
    new Teammate("alice", "Alice", null, own, Harness.Provider, null, null, "t", "t", null, null, null, [], sustain,
      fallbacks.map(t => typeof t === "string" ? new TeammateFallback(t) : t), soonest);
  const reply = (sequence: number, providerId: string, status: MessageStatus): Message =>
    new Message(`r${sequence}`, "c1", sequence, MessageAuthor.Provider, null, status, [],
      new Provenance(providerId, SampleData.provenance.requested, SampleData.provenance.observed, "s1", false), SampleData.timestamp,
      status === MessageStatus.Pending ? null : SampleData.timestamp, status === MessageStatus.Completed ? SampleData.timestamp : null, [], "alice", "Alice");
  const reset = (sequence: number): Message =>
    new Message(`n${sequence}`, "c1", sequence, MessageAuthor.TeamRun, null, MessageStatus.Completed, [SessionResets.note(SessionResets.payload({
      teammateId: "alice", teammateName: "Alice" }))], null, SampleData.timestamp, null, SampleData.timestamp);
  const create = async (alice: Teammate, plans: readonly PlanUsage[], sessionOn: string | null = null,
    providers: readonly Provider[] = ["a1", "a2", "a3"].map(t => provider(t)), chosen: ChatMemberSettings | null = null,
    movedTo: TeammateFallback | null = null): Promise<void> => {
    people.teammates = [alice];
    people.members = [new ChatMember("c1", "alice", "t", Object.isNull(sessionOn) ? null : "s0", false, null, chosen, sessionOn).withWorksOn(movedTo)];
    context.answer(MethodName.ProviderList, () => providers.map(t => t.toJson())).answer(MethodName.PlanUsageList, () => plans.map(t => t.toJson()));
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    await Wait.until(() => expect(plans.every(t => !Object.isNull(store.planUsageOfProvider(String(t.providerId), null)))).toBe(true));
  };
  const accounts = (model: string | null = null): TeammateAccounts | null =>
    new TeammateAccountReader(store, clock).read("c1", Required.of(store.teammateIn("c1", "alice")), new ChatMemberSettings(model, null));
  const order = (): readonly string[] | undefined => accounts()?.all.map(t => t.provider.id);

  beforeEach(() => {
    context = SampleData.createContext();
    clock = new FakeClock(Date.parse(readAt));
    people = new TeammateFixture(context);
  });

  afterEach(() => {
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
  });

  it("goes by the account of the last session while that has usage left, though the teammate's own one has too", async () => {
    await create(teammate(["a2"]), [plan("a1", 20), plan("a2", 77)], "a2");

    expect([order(), accounts()?.areUsedUp]).toEqual([["a2", "a1"], false]);
  });

  it("goes by the account the teammate works on whatever the chat's session is on, until that one is used up", async () => {
    await create(teammate(["a2", "a3"]).withWorksOn(new TeammateFallback("a2")), [plan("a1", 20), plan("a2", 77), plan("a3", 5, "2026-10-23T09:00:00.000Z")], "a1");
    const before = order();

    context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a2", [new PlanWindow(PlanWindowName.Weekly, 100, null)], "2026-10-22T10:00:00.000Z", null, true).toJson());

    expect([before, order()]).toEqual([["a2", "a3", "a1"], ["a3", "a1", "a2"]]);
  });

  it("comes back from another kind of provider once an account of the teammate's own kind has usage", async () => {
    const claude = new Provider("c1", "claude", "C1", "D:/c1", AuthStatus.LoggedIn, null, null, null, null, "t");
    const away = teammate(["c1", "a2"]).withWorksOn(new TeammateFallback("c1"));
    const usage = new PlanUsage("claude", "c1", [new PlanWindow(PlanWindowName.Weekly, 10, null)], readAt);
    const providers = [provider("a1"), provider("a2"), claude];
    await create(away, [plan("a1", 100), plan("a2", 100), usage], null, providers);
    const before = order()?.at(0);
    ChatStoreService.release(context);
    await create(away, [plan("a1", 100), plan("a2", 50), usage], null, providers);

    expect([before, order()?.at(0)]).toEqual(["c1", "a2"]);
  });

  it("stays on another kind of provider the person moved the teammate to, and in a chat on the one moved to there", async () => {
    const claude = new Provider("c1", "claude", "C1", "D:/c1", AuthStatus.LoggedIn, null, null, null, null, "t");
    const away = teammate(["c1", "a2"]).withWorksOn(new TeammateFallback("c1"), true);
    const plans = [plan("a1", 20), plan("a2", 50), new PlanUsage("claude", "c1", [new PlanWindow(PlanWindowName.Weekly, 10, null)], readAt)];
    const providers = [provider("a1"), provider("a2"), claude];
    await create(away, plans, null, providers);
    const everywhere = order()?.at(0);
    ChatStoreService.release(context);
    await create(away, plans, null, providers, null, new TeammateFallback("a2"));

    expect([everywhere, order()?.at(0)]).toEqual(["c1", "a2"]);
  });

  it("goes on from the account the teammate works on once the one the chat was moved to is used up", async () => {
    await create(teammate(["a2", "a3", "a4"]).withWorksOn(new TeammateFallback("a2")),
      [plan("a1", 100), plan("a2", 20), plan("a3", 100), plan("a4", 5, "2026-10-23T09:00:00.000Z")], "a3",
      ["a1", "a2", "a3", "a4"].map(t => provider(t)), null, new TeammateFallback("a3"));

    expect(order()?.slice(0, 2)).toEqual(["a2", "a4"]);
  });

  it("goes by the chat's session where the account the teammate works on is gone", async () => {
    await create(teammate(["a2"]).withWorksOn(new TeammateFallback("gone")), [plan("a1", 20), plan("a2", 77)], "a2");

    expect(order()).toEqual(["a2", "a1"]);
  });

  it("stays on the account of the last session while the own one is used up", async () => {
    await create(teammate(["a2", "a3"], true, false), [plan("a1", 100), plan("a2", 10), plan("a3", 77)], "a3");

    expect([order(), accounts()?.areUsedUp]).toEqual([["a3", "a2", "a1"], false]);
  });

  it("follows the account of the latest reply's session, and forgets it at a session reset", async () => {
    await create(teammate(["a2", "a3"], true, false), [plan("a1", 100), plan("a2", 10), plan("a3", 77)], "a2");

    context.emit(EventName.MessageUpdated, reply(7, "a2", MessageStatus.Completed).toJson());
    context.emit(EventName.MessageCreated, reply(8, "a3", MessageStatus.Running).toJson());
    expect(store.sessionProviderOf("c1", "alice")).toBe("a3");
    context.emit(EventName.MessageUpdated, reply(8, "a3", MessageStatus.Completed).toJson());
    expect(order()?.at(0)).toBe("a3");
    context.emit(EventName.MessageCreated, reset(9).toJson());
    expect([order()?.at(0), store.sessionProviderOf("c1", "alice")]).toEqual(["a2", null]);
    context.emit(EventName.MessageUpdated, reply(10, "a3", MessageStatus.Completed).toJson());
    expect(order()?.at(0)).toBe("a3");
  });

  it("shows the account a running reply is on, even once it is used up, and none for a reply that hasn't started", async () => {
    await create(teammate(["a2"]), [plan("a1", 20), plan("a2", 100)]);

    context.emit(EventName.MessageCreated, reply(7, "a2", MessageStatus.Pending).toJson());
    expect(order()?.at(0)).toBe("a1");
    context.emit(EventName.MessageUpdated, reply(7, "a2", MessageStatus.Running).toJson());
    expect([order()?.at(0), accounts()?.inUse.hasRoom, accounts()?.areUsedUp]).toEqual(["a2", false, false]);
    context.emit(EventName.MessageUpdated, reply(7, "a2", MessageStatus.Completed).toJson());
    expect(order()?.at(0)).toBe("a1");
  });

  it.each([["a1", "a2"], ["a2", "a1"]])("keeps %s in use while a reply runs on it, and names %s for the next reply once the person chose that one, with usage left on both",
    async (running, chosen) => {
      await create(teammate(["a2"]).withWorksOn(new TeammateFallback(chosen)), [plan("a1", 20), plan("a2", 40)], running);
      context.emit(EventName.MessageCreated, reply(7, running, MessageStatus.Running).toJson());

      expect([accounts()?.inUse.provider.id, accounts()?.next?.provider.id ?? "a1"]).toEqual([running, chosen]);
      context.emit(EventName.MessageUpdated, reply(7, running, MessageStatus.Completed).toJson());
      expect(order()).toEqual([chosen, running]);
    });

  it("keeps the account in use in view until a reply starts on another one, whatever account it was prepared for", async () => {
    await create(teammate(["a2", "a3"]), [plan("a1", 99), plan("a2", 2), plan("a3", 5)], "a2");
    const awaiting = (sequence: number, status: MessageStatus): Message => {
      const { requested, observed } = SampleData.provenance;
      return reply(sequence, "a1", status).withProvenance(new Provenance("a1", requested, observed, null, false).withAccountAwaited(true));
    };
    const seen = [order()?.at(0)];
    const show = (name: EventName, message: Message): void => {
      context.emit(name, message.toJson());
      seen.push(order()?.at(0));
    };

    show(EventName.MessageCreated, awaiting(7, MessageStatus.Pending));
    show(EventName.MessageUpdated, awaiting(7, MessageStatus.Running));
    show(EventName.MessageUpdated, reply(7, "a2", MessageStatus.Running));
    show(EventName.MessageCreated, awaiting(8, MessageStatus.Pending));
    show(EventName.MessageUpdated, reply(7, "a2", MessageStatus.Completed));
    show(EventName.MessageUpdated, SampleData.withStatus(awaiting(8, MessageStatus.Pending), MessageStatus.Cancelled));
    show(EventName.MessageCreated, awaiting(9, MessageStatus.Pending));
    show(EventName.MessageUpdated, awaiting(9, MessageStatus.Running));
    show(EventName.MessageUpdated, reply(9, "a3", MessageStatus.Running));
    show(EventName.MessageUpdated, reply(9, "a3", MessageStatus.Completed));

    expect(seen.join()).toBe("a2,a2,a2,a2,a2,a2,a2,a2,a2,a3,a3");
  });

  it("goes on with the account that resets soonest, or in the list's order with that option off, before any session", async () => {
    const plans = [plan("a1", 100), plan("a2", 10), plan("a3", 10, "2026-10-23T09:00:00.000Z")];
    await create(teammate(["a2", "a3"]), plans);
    const soonest = order();
    ChatStoreService.release(context);
    await create(teammate(["a2", "a3"], true, false), plans);

    expect([soonest, order()]).toEqual([["a3", "a2", "a1"], ["a2", "a3", "a1"]]);
  });

  it("puts an account whose reset has passed after one that resets in a few days", async () => {
    await create(teammate(["a2", "a3"]), [plan("a1", 100), plan("a2", 10, "2026-10-22T08:50:00.000Z"), plan("a3", 10, "2026-10-25T09:00:00.000Z")]);

    expect(order()).toEqual(["a3", "a2", "a1"]);
  });

  it("puts an account whose usage isn't read yet after one whose reset is known", async () => {
    await create(teammate(["a2", "a3"]), [plan("a1", 100), plan("a3", 10, "2026-10-23T09:00:00.000Z")]);

    expect(order()).toEqual(["a3", "a2", "a1"]);
  });

  it("is used up only when every account is, and then goes by the own one", async () => {
    await create(teammate(["a2", "a3"]), [plan("a1", 100), plan("a2", 100), plan("a3", 100)], "a2");

    expect([order(), accounts()?.areUsedUp]).toEqual([["a1", "a2", "a3"], true]);
  });

  it("passes over an account Core says the chat's mode doesn't fit, also after the mode changes", async () => {
    const plans = [plan("a1", 100), plan("a2", 10), plan("a3", 20)];
    await create(teammate(["a2", "a3"], true, false), plans);
    const unfit: ReadonlyMap<string | null, readonly string[]> = new Map([["read-only", ["a2"]], ["plan", ["a2", "a3"]]]);
    context.answer(MethodName.ChatListMembers, () => people.members.map(t => t.withUnfitProviders(unfit.get(t.mode) ?? []).toJson()));
    const seenIn = async (mode: string): Promise<unknown> => {
      await store.setMemberMode("c1", "alice", mode);
      return [order(), accounts()?.areUsedUp];
    };

    expect([await seenIn("edit"), await seenIn("read-only"), await seenIn("plan")])
      .toEqual([[["a2", "a3", "a1"], false], [["a3", "a1"], false], [["a1"], true]]);
  });

  it("counts every usable account of a teammate that isn't in the chat", async () => {
    await create(teammate(["a2"]), [plan("a1", 100), plan("a2", 10)]);

    await store.removeMember("c1", "alice");

    expect(order()).toEqual(["a2", "a1"]);
  });

  it("saves a teammate also when the chat's members can't be read again", async () => {
    await create(teammate(["a2"]), [plan("a1", 100), plan("a2", 10)]);
    let reads = 0;
    context.answer(MethodName.ChatListMembers, () => {
      reads += 1;
      throw new RuntimeRequestException(FailureCode.Unavailable, "The runtime is restarting.");
    });

    const isSaved = await store.saveTeammate(TeammateUpdateParams.of("alice", { role: "Review" }, "a1"));

    await Wait.until(() => expect(reads).toBe(1));
    expect([isSaved, order()]).toEqual([true, ["a2", "a1"]]);
  });

  it("asks Core again which accounts fit once the teammate's own settings change", async () => {
    await create(teammate(["a2"]), [plan("a1", 100), plan("a2", 10)]);
    people.members = people.members.map(t => t.withUnfitProviders(["a2"]));

    await store.saveTeammate(TeammateUpdateParams.of("alice", { mode: "read-only" }, "a1"));

    await Wait.until(() => expect(order()).toEqual(["a1"]));
  });

  it("stays on a running reply's account and limit pool when another pool of it gets room again, and when the list changes", async () => {
    const pools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }]);
    await create(teammate([new TeammateFallback("a1", "gpt-other")]), [plan("a1", 100, null, "rest"), plan("a1", 30, null, "other")]);
    const seen = (): unknown => [accounts("gpt-5")?.all.map(t => t.usage?.pool), accounts("gpt-5")?.inUse.entry.model];
    const running = new Message("r7", "c1", 7, MessageAuthor.Provider, null, MessageStatus.Running, [],
      new Provenance("a1", new RequestedSettings("codex", "gpt-other", null), SampleData.provenance.observed, "s1", false), SampleData.timestamp,
      SampleData.timestamp, null, [], "alice", "Alice");
    context.emit(EventName.MessageCreated, running.toJson());
    context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.Weekly, 1, null, null, null, false, null, "rest")],
      "2026-10-22T10:00:00.000Z").toJson());
    const reset = seen();
    await store.saveTeammate(TeammateUpdateParams.of("alice", { sustain: false }, "a1"));
    const edited = seen();
    context.emit(EventName.MessageUpdated, SampleData.withStatus(running, MessageStatus.Completed).toJson());

    expect([reset, edited, seen()]).toEqual([[["other", "rest"], "gpt-other"], [["other", "rest"], "gpt-other"], [["rest"], "gpt-5"]]);
  });

  it("forgets the session of a reply that was stopped before it was sent", async () => {
    await create(teammate(["a2", "a3"], true, false), [plan("a1", 100), plan("a2", 10), plan("a3", 77)]);
    const unsent = (status: MessageStatus, session: string | null): Message => new Message("r7", "c1", 7, MessageAuthor.Provider, null, status, [],
      new Provenance("a3", SampleData.provenance.requested, SampleData.provenance.observed, session, false), SampleData.timestamp, SampleData.timestamp,
      status === MessageStatus.Running ? null : SampleData.timestamp, [], "alice", "Alice");

    context.emit(EventName.MessageCreated, unsent(MessageStatus.Running, "s7").toJson());
    const running = order()?.at(0);
    context.emit(EventName.MessageUpdated, unsent(MessageStatus.Cancelled, null).toJson());

    expect([running, order()?.at(0), store.sessionProviderOf("c1", "alice")]).toEqual(["a3", "a2", null]);
  });

  it("reads the members again once a reply ends without its session, so one Core took back doesn't count", async () => {
    const takenBack = async (before: string | null): Promise<unknown> => {
      await create(teammate(["a2", "a3"], true, false), [plan("a1", 100), plan("a2", 10), plan("a3", 77)], "a3");
      const starting = [order()?.at(0), store.sessionProviderOf("c1", "alice")];
      people.members = [new ChatMember("c1", "alice", "t", Object.isNull(before) ? null : "s0", false, null, null, before)];
      context.emit(EventName.MessageUpdated, new Message("r7", "c1", 7, MessageAuthor.Provider, null, MessageStatus.Cancelled, [],
        new Provenance("a3", SampleData.provenance.requested, SampleData.provenance.observed, null, false), SampleData.timestamp, SampleData.timestamp,
        SampleData.timestamp, [], "alice", "Alice").toJson());
      await Wait.until(() => expect(store.sessionProviderOf("c1", "alice")).toBe(before));
      const seen = [starting, order()?.at(0)];
      ChatStoreService.release(context);
      return seen;
    };

    expect([await takenBack(null), await takenBack("a2")]).toEqual([[["a3", "a3"], "a2"], [["a3", "a3"], "a2"]]);
  });

  it("counts no other account with Sustain off, nor one that is turned off, signed out or gone", async () => {
    const plans = [plan("a1", 100), plan("a2", 10), plan("a3", 10)];
    await create(teammate(["a2", "a3"], false), plans, "a2");
    const off = [order(), accounts()?.areUsedUp];
    ChatStoreService.release(context);
    await create(teammate(["a2", "a3", "gone"]), plans, null, [provider("a1"), provider("a2", false), provider("a3", true, AuthStatus.LoggedOut)]);

    expect([off, [order(), accounts()?.areUsedUp]]).toEqual([[["a1"], true], [["a1"], true]]);
  });

  it.each([
    { title: "turned off", own: provider("a1", false), reason: TeammateStopReason.ProviderTurnedOff, name: Resources.formatProviderDisabled("Alice") },
    { title: "signed out", own: provider("a1", true, AuthStatus.LoggedOut), reason: TeammateStopReason.SignedOut, name: Resources.formatUnavailable("Alice") }
  ])("goes on with an account that can reply while the teammate's own one is $title, and stops only when none can", async ({ own, reason, name }) => {
    const read = async (alice: Teammate, plans: readonly PlanUsage[], sessionOn: string | null = null, unfit: readonly string[] = []): Promise<readonly unknown[]> => {
      context.answer(MethodName.ChatListMembers, () => people.members.map(t => t.withUnfitProviders(unfit).toJson()));
      await create(alice, plans, sessionOn, [own, provider("a2"), provider("a3")]);
      const result = [accounts()?.next?.provider.id ?? null, store.teammateStopReason("alice", "c1"), store.isTeammateUnavailable("alice", "c1"), store.listedName(alice)];
      ChatStoreService.release(context);
      return result;
    };
    const room = [plan("a1", 10), plan("a2", 20), plan("a3", 30)];
    const usedUp = [plan("a1", 10), plan("a2", 100), plan("a3", 100)];

    expect(await read(teammate(["a2", "a3"]), room)).toEqual(["a2", null, false, "Alice"]);
    expect(await read(teammate(["a2", "a3"]), room, "a3")).toEqual(["a3", null, false, "Alice"]);
    expect(await read(teammate(["a2", "a3"]), room, null, ["a2"])).toEqual(["a3", null, false, "Alice"]);
    expect(await read(teammate(["a2", "a3"]), usedUp)).toEqual([null, reason, true, name]);
    expect(await read(teammate(["a2", "a3"], false), room)).toEqual([null, reason, true, name]);
    expect(await read(teammate(["a2", "a3"]), room, null, ["a2", "a3"])).toEqual([null, reason, true, "Alice"]);
  });

  it("stops a teammate whose own account is turned off and of a kind TeamRun doesn't have, though another account can reply", async () => {
    const gone = new Provider("a1", "gone", "A1", "D:/a1", AuthStatus.LoggedIn, null, null, null, null, "t", false);
    await create(teammate(["a2"]), [plan("a2", 20)], null, [gone, provider("a2")]);

    expect([store.teammateStopReason("alice", "c1"), store.isTeammateUnavailable("alice", "c1")]).toEqual([TeammateStopReason.KindMissing, true]);
  });

  it("puts the teammate's own account right after the provider chosen in the chat", async () => {
    await create(teammate(["a3"]), [plan("a1", 10), plan("a2", 100), plan("a3", 10, readAt)], null, undefined,
      new ChatMemberSettings(null, null, null, "a2"));

    expect(order()).toEqual(["a1", "a3", "a2"]);
  });

  it("tells two limit pools of one account apart, and lists an account named twice with the same limits once", async () => {
    const pools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }]);
    await create(teammate([new TeammateFallback("a1", "gpt-other"), new TeammateFallback("a1", "gpt-5"), new TeammateFallback("a1", "gpt-other", "low")]),
      [plan("a1", 100, null, "rest"), plan("a1", 30, null, "other")], "a1");

    expect(accounts("gpt-5")?.all.map(t => t.usage?.pool)).toEqual(["other", "rest"]);
  });

  it("holds the chat's choice on another account of the same kind that offers it, and takes the entry's settings elsewhere", async () => {
    const claude = new Provider("c1", "claude", "C1", "D:/c1", AuthStatus.LoggedIn, null, null, null, null, "t");
    const next = async (entry: TeammateFallback, chosen: ChatMemberSettings | null, models: readonly ProviderModel[] | null,
      full: number = 100): Promise<unknown> => {
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models ?? []));
      await create(teammate([entry]), [plan("a1", full)], null, [provider("a1"), provider("a2"), claude], chosen);
      if (!Object.isNull(models))
        await store.modelCatalogs.load("codex", "a2");
      const alice = Required.of(store.teammateIn("c1", "alice"));
      const reader = new TeammateAccountReader(store, clock);
      const settings = alice.settingsWith(chosen);
      const { model, effort, speed, providerId } = reader.nextSettings("c1", alice, settings, reader.read("c1", alice, settings));
      ChatStoreService.release(context);
      return [model, effort, speed, providerId];
    };
    const spare = new TeammateFallback("a2", "spare", "low");
    const large = new ProviderModel("large", "Large", "", ["low", "high"], true, null, true, null, {}, [new ProviderSpeed("fast")]);
    const chosen = new ChatMemberSettings("large", "high", "fast");

    expect([await next(spare, null, [large]), await next(spare, chosen, [large]), await next(spare, chosen, null),
      await next(spare, new ChatMemberSettings(null, "high"), null),
      await next(spare, chosen, [new ProviderModel("spare", "Spare", "", ["low"], true, null, true)]),
      await next(new TeammateFallback("c1", "opus", "max"), chosen, null), await next(spare, chosen, [large], 10)])
      .toEqual([["spare", "low", null, "a2"], ["large", "high", "fast", "a2"], ["large", "high", "fast", "a2"], ["spare", "high", null, "a2"],
        ["spare", "low", null, "a2"], ["opus", "max", null, "c1"], ["large", "high", "fast", null]]);
  });

  it("holds the chat's choice on the teammate's own account only as far as that one offers it", async () => {
    const small = new ProviderModel("small", "Small", "", ["low", "medium"], true, null, true);
    const next = async (chosen: ChatMemberSettings | null, sustain: boolean = true, models: readonly ProviderModel[] | null = [small]): Promise<unknown> => {
      context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(models ?? []));
      const own = new Teammate("alice", "Alice", null, "a1", Harness.Provider, "small", "medium", "t", "t", null, null, null, [], sustain,
        [new TeammateFallback("a2", "spare", "low")]);
      await create(own, [plan("a1", 10), plan("a2", 100)], null, undefined, chosen);
      if (!Object.isNull(models))
        await store.modelCatalogs.load("codex", "a1");
      const alice = Required.of(store.teammateIn("c1", "alice"));
      const reader = new TeammateAccountReader(store, clock);
      const settings = alice.settingsWith(chosen);
      const read = reader.read("c1", alice, settings);
      const { model, effort, speed } = reader.nextSettings("c1", alice, settings, read);
      ChatStoreService.release(context);
      return [model, effort, speed, read?.inUse.entry.model];
    };

    expect([await next(new ChatMemberSettings("spare-only", "high", "fast")), await next(new ChatMemberSettings(null, "max")),
      await next(new ChatMemberSettings("small", "low", "fast")), await next(null)])
      .toEqual([["small", "medium", null, "small"], ["small", "medium", null, "small"], ["small", "low", null, "small"], ["small", "medium", null, "small"]]);
    expect([await next(new ChatMemberSettings("spare-only", "high", "fast"), false), await next(new ChatMemberSettings("spare-only", "high"), true, null)])
      .toEqual([["small", "medium", null, "small"], ["spare-only", "high", null, "spare-only"]]);
  });

  it("shows the default model of the account the chat names where that one lacks the chat's choice", async () => {
    const small = new ProviderModel("small", "Small", "", ["low", "medium"], true, null, true);
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([small]));
    const next = async (chosen: ChatMemberSettings, sustain: boolean = true): Promise<unknown> => {
      const own = new Teammate("alice", "Alice", null, "a2", Harness.Provider, "large", null, "t", "t", null, null, null, [], sustain,
        [new TeammateFallback("a3", "small", null)]);
      await create(own, [plan("a1", 10), plan("a2", 100), plan("a3", 100)], null, undefined, chosen);
      await store.modelCatalogs.load("codex", "a1");
      const alice = Required.of(store.teammateIn("c1", "alice"));
      const reader = new TeammateAccountReader(store, clock);
      const settings = alice.settingsWith(chosen);
      const { model, effort, speed, providerId } = reader.nextSettings("c1", alice, settings, reader.read("c1", alice, settings));
      ChatStoreService.release(context);
      return [providerId, model, effort, speed];
    };

    expect([await next(new ChatMemberSettings("spare-only", "high", "fast", "a1")), await next(new ChatMemberSettings(null, "max", null, "a1")),
      await next(new ChatMemberSettings(null, null, "fast", "a1")), await next(new ChatMemberSettings("small", "low", "fast", "a1")),
      await next(new ChatMemberSettings("spare-only", "high", null, "a1"), false)])
      .toEqual([["a1", null, null, null], ["a1", null, null, null], ["a1", null, null, null], ["a1", "small", "low", null], ["a1", null, null, null]]);
  });

  it("takes the entry's settings when the chat's model counts against another limit of that account", async () => {
    const pools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
    const chosen = new ChatMemberSettings("gpt-5", "high");
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }]);
    const plans = [plan("a1", 100, null, "rest"), plan("a1", 30, null, "other")];
    await create(teammate([new TeammateFallback("a1", "gpt-other", "low")]), plans, null, undefined, chosen);
    const alice = Required.of(store.teammateIn("c1", "alice"));
    const reader = new TeammateAccountReader(store, clock);
    const settings = alice.settingsWith(chosen);

    expect(reader.nextSettings("c1", alice, settings, reader.read("c1", alice, settings))).toMatchObject({ model: "gpt-other", effort: "low" });
  });

  it("goes on with the entry the teammate or the chat works on, though the list names another of that account before it", async () => {
    const [first, second] = [new TeammateFallback("a2", "gpt-5", "low"), new TeammateFallback("a2", "gpt-5", "high")];
    const plans = [plan("a1", 20), plan("a2", 50, "2026-10-23T09:00:00.000Z")];
    const seen: (string | null | undefined)[] = [];
    for (const soonest of [true, false])
      for (const isInChat of [true, false]) {
        const alice = teammate([first, second], true, soonest).withWorksOn(isInChat ? first : second, true);
        await create(alice, plans, null, undefined, null, isInChat ? second : null);
        seen.push(accounts()?.next?.entry.effort);
        ChatStoreService.release(context);
      }
    await create(teammate([first, second]), plans, "a2");

    expect([seen, accounts()?.next?.entry.effort]).toEqual([["high", "high", "high", "high"], "low"]);
  });

  it("tells an account's limits apart by the models before any usage of it is read", async () => {
    const pools = [new LimitPool("other", "Other", "gpt-other"), new LimitPool("rest", "Rest", String.empty)].map(t => t.toJson());
    const chosen = new ChatMemberSettings("gpt-5", "high");
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }]);
    await create(teammate([new TeammateFallback("a2", "gpt-other", "low"), new TeammateFallback("a2", "gpt-5", "low")]),
      [plan("a1", 100, null, "rest"), plan("a1", 10, null, "other")], null, undefined, chosen);
    const alice = Required.of(store.teammateIn("c1", "alice"));
    const reader = new TeammateAccountReader(store, clock);
    const settings = alice.settingsWith(chosen);
    const read = reader.read("c1", alice, settings);

    expect(read?.all.map(t => [t.provider.id, t.pool, t.usage?.pool])).toEqual([["a2", "other", undefined], ["a2", "rest", undefined], ["a1", "rest", "rest"]]);
    expect(reader.nextSettings("c1", alice, settings, read)).toMatchObject({ model: "gpt-other", effort: "low", providerId: "a2" });
  });

  it("goes by the order of the accounts with Sustain off, and by the teammate's own list only once every account of the order is used up", async () => {
    const orders = [new AccountOrder("codex", true, ["a1", "a2", "a3"], ["a3"], true, "a2")];
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), reportsLimits: true }])
      .answer(MethodName.AccountOrderList, () => orders.map(t => t.toJson()));
    const soon = "2026-10-22T10:00:00.000Z";
    await create(teammate([], false), [plan("a1", 20), plan("a2", 60)]);
    const off = [order(), accounts()?.next?.provider.id];
    ChatStoreService.release(context);
    await create(teammate(["a3", "a1"]), [plan("a1", 20), plan("a2", 100), plan("a3", 5, soon)]);
    const [left] = order() ?? [];
    ChatStoreService.release(context);
    await create(teammate(["a3", "a1"]), [plan("a1", 100), plan("a2", 100), plan("a3", 5, soon)]);

    expect([off, left, order()?.at(0)]).toEqual([[["a2", "a1"], "a2"], "a1", "a3"]);
  });

  it.each([
    ["a2", "", "a1", "", [20, 60, 5], ["a1", "a3"]],
    ["a2", "a3", "a1", "", [100, 60, 5], ["a1"]],
    ["a2", "", "a2", "", [100, 60, 100], ["a1", "a3"]],
    ["", "a1", "a2", "", [20, 100, 100], ["a2", "a3"]],
    ["a2,a3", "a1", "a2", "", [20, 60, 5], ["a1"]],
    ["", "", "a2", "a2", [100, 60, 100], ["a1", "a3"]]
  ])("goes to no account without the model (%s) or with limits TeamRun can't read (%s) by itself, with %s in use and %s off", async (lacking, unread, inUse, off, used,
    expected) => {
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), reportsLimits: true }])
      .answer(MethodName.AccountOrderList, () => [new AccountOrder("codex", true, ["a1", "a2", "a3"], [], false, inUse).toJson()])
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog([new ProviderModel(
        lacking.split(",").includes(String(ProviderListModelsParams.fromJson(t).providerId)) ? "gpt-4" : "gpt-5", "Model", "Fixture", [], true, null, true)]));
    const providers = ["a1", "a2", "a3"].map(t => new Provider(t, "codex", t.toUpperCase(), `D:/${t}`, AuthStatus.LoggedIn, null, null, null, null, "t",
      t !== off, false, null, null, unread.split(",").includes(t) ? "http://127.0.0.1:11434" : null));
    const alice = new Teammate("alice", "Alice", null, "a1", Harness.Provider, "gpt-5", null, "t", "t");
    await create(alice, ["a1", "a2", "a3"].map((t, index) => plan(t, used[index] ?? 0)), null, providers);

    for (const { id } of providers)
      await store.modelCatalogs.load("codex", id);

    expect(accounts("gpt-5")?.all.map(t => t.provider.id)).toEqual(expected);
  });

  it("knows no accounts when the teammate's own provider is gone", async () => {
    await create(teammate(["a2"], true, true, "gone"), [plan("a2", 10)]);

    expect(accounts()).toBeNull();
  });
});
