/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AccountOrder, AuthStatus, ChatMember, ChatMemberSettings, Harness, LimitPool, MethodName, PlanUsage, PlanWindow, PlanWindowName, Provider, Teammate, TeammateFallback
} from "@noldova/teamrun.protocol";

import type { AccountMoveRow } from "../../../src/app/models/account-move-row";
import { AccountMoves } from "../../../src/app/services/account-moves";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { UsageFormatterService } from "../../../src/app/services/usage-formatter.service";
import { Resources } from "../../../src/resources";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../fixtures/teammate.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("AccountMoves", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let moves: AccountMoves;

  const provider = (id: string, kind: string = "codex", enabled: boolean = true, authStatus: AuthStatus = AuthStatus.LoggedIn): Provider =>
    new Provider(id, kind, id.toUpperCase(), `D:/${id}`, authStatus, null, null, null, null, "t", enabled);
  const plan = (id: string, percent: number, pool: string | null = null): PlanUsage =>
    new PlanUsage("codex", id, [new PlanWindow(PlanWindowName.Weekly, percent, null, null, null, false, null, pool)], SampleData.timestamp, null, percent === 100);
  const teammate = (name: string, own: string, fallbacks: readonly TeammateFallback[], sustain: boolean = true, model: string | null = null): Teammate =>
    new Teammate(name.toLowerCase(), name, null, own, Harness.Provider, model, null, "t", "t", null, null, null, [], sustain, fallbacks);
  const on = (...ids: string[]): TeammateFallback[] => ids.map(t => new TeammateFallback(t));
  const member = (id: string, settings: ChatMemberSettings | null = null): ChatMember => new ChatMember("c1", id, "t", null, false, null, settings);
  const marked = (rows: readonly AccountMoveRow[]): string[] => rows.map(t => `${t.label}${t.isInUse ? " in use" : ""}${t.canMove ? "" : " closed"}`);
  const create = async (teammates: readonly Teammate[], providers: readonly Provider[] = ["a1", "a2", "a3"].map(t => provider(t)),
    plans: readonly PlanUsage[] = []): Promise<void> => {
    new TeammateFixture(context).teammates = [...teammates];
    context.answer(MethodName.ProviderList, () => providers.map(t => t.toJson())).answer(MethodName.PlanUsageList, () => plans.map(t => t.toJson()));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    store = ChatStoreService.of(context);
    moves = new AccountMoves(store, TestBed.inject(UsageFormatterService));
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(plans.every(t => !Object.isNull(store.planUsageOfProvider(String(t.providerId), null)))).toBe(true));
  };

  beforeEach(() => {
    context = SampleData.createContext();
  });

  afterEach(() => {
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
  });

  it("lists a teammate's own account and those of its list, the one it works on marked, each with what is left", async () => {
    const alice = teammate("Alice", "a1", on("a2", "a3"));
    await create([alice], undefined, [plan("a1", 100), plan("a2", 40)]);

    const own = moves.rowsOf(alice);
    const moved = moves.rowsOf(alice.withWorksOn(new TeammateFallback("a2")));

    expect(marked(own)).toEqual(["A1 in use closed", "A2", "A3"]);
    expect(marked(moved)).toEqual(["A1 closed", "A2 in use", "A3"]);
    expect(own.map(t => t.description)).toEqual(["Used up", "Week 60% left", "No usage reported"]);
    expect(own.map(t => t.teammateIds)).toEqual([["alice"], ["alice"], ["alice"]]);
  });

  it("lists the accounts of the order for a teammate that follows it, with the one in use marked, in a chat too", async () => {
    const alice = teammate("Alice", "a1", [], false);
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), reportsLimits: true }])
      .answer(MethodName.AccountOrderList, () => [new AccountOrder("codex", true, ["a1", "a2", "a3"], ["a3"], true, "a2").toJson()]);
    await create([alice]);

    expect([marked(moves.rowsOf(alice)), marked(moves.rowsIn([member("alice")]))]).toEqual([["A1", "A2 in use"], ["A1", "A2 in use"]]);
  });

  it("lists nothing without Sustain, without a list or when the listed account is gone", async () => {
    const off = teammate("Alice", "a1", on("a2"), false);
    const alone = teammate("Bob", "a1", []);
    const gone = teammate("Cleo", "a1", on("missing"));
    await create([off, alone, gone]);

    expect([off, alone, gone].map(t => moves.rowsOf(t).length)).toEqual([0, 0, 0]);
    expect(moves.rowsIn([member("bob"), member("unknown")])).toEqual([]);
  });

  it("closes an account that is turned off or signed out and says why", async () => {
    const alice = teammate("Alice", "a1", on("a2", "a3"));
    await create([alice], [provider("a1"), provider("a2", "codex", false), provider("a3", "codex", true, AuthStatus.LoggedOut)]);

    const rows = moves.rowsOf(alice);

    expect(marked(rows)).toEqual(["A1 in use", "A2 closed", "A3 closed"]);
    expect(rows.slice(1).map(t => t.description)).toEqual(["A2 is turned off", "A3 is signed out"]);
  });

  it("moves in a chat each teammate that lists the account and names those that stay on another one", async () => {
    const alice = teammate("Alice", "a1", on("a2"));
    const bob = teammate("Bob", "a1", on("a3"));
    await create([alice, bob, teammate("Cleo", "a2", [])]);

    const rows = moves.rowsIn([member("alice"), member("bob"), member("cleo")]);

    expect(rows.map(t => [t.label, ...t.teammateIds])).toEqual([["A1", "alice", "bob"], ["A2", "alice"], ["A3", "bob"]]);
    expect(rows.map(t => t.description.split(Resources.titleSeparator).at(-1)))
      .toEqual(["Cleo stays: it isn't in its list", "Bob stays: it isn't in its list", "Alice and Cleo stay: it isn't in their lists"]);
    expect(marked(rows)).toEqual(["A1 in use", "A2", "A3"]);
  });

  it("marks in a chat the account moved to there, then the one chosen there, before the teammate's place elsewhere", async () => {
    const alice = teammate("Alice", "a1", on("a2", "a3")).withWorksOn(new TeammateFallback("a2"));
    await create([alice]);
    const chosen = member("alice", new ChatMemberSettings(null, null, null, "a3"));

    const inUse = [member("alice"), chosen, chosen.withWorksOn(new TeammateFallback("a1"))]
      .map(t => moves.rowsIn([t]).filter(u => u.isInUse).map(u => u.label).join());

    expect(inUse).toEqual(["A2", "A3", "A1"]);
  });

  it("lists in a chat the provider chosen there, which isn't in the teammate's list, first and with the teammate's own account next", async () => {
    const alice = teammate("Alice", "a1", on("a2"));
    await create([alice]);
    const chosen = member("alice", new ChatMemberSettings("gpt-5", null, null, "a3"));

    expect([chosen, chosen.withWorksOn(new TeammateFallback("a2"))].map(t => marked(moves.rowsIn([t]))))
      .toEqual([["A3 in use", "A1", "A2"], ["A3", "A1", "A2 in use"]]);
    expect(moves.rowsIn([chosen]).at(0)?.entry.model).toBe("gpt-5");
    expect(moves.rowsIn([chosen]).map(t => t.teammateIds)).toEqual([["alice"], ["alice"], ["alice"]]);
  });

  it("gives one row to an account that the teammates of a chat list with different models, for all of them", async () => {
    const teammates = [teammate("Alice", "a1", [new TeammateFallback("a2", "opus")], true, "gpt-5"),
      teammate("Bob", "a1", [new TeammateFallback("a2", "sonnet")]), teammate("Cleo", "a1", on("a2"))];
    await create(teammates);

    const rows = moves.rowsIn(["alice", "bob", "cleo"].map(t => member(t)));

    expect(rows.map(t => [t.label, ...t.teammateIds])).toEqual([["A1", "alice", "bob", "cleo"], ["A2", "alice", "bob", "cleo"]]);
    expect(rows.map(t => t.description)).toEqual(["No usage reported", "No usage reported"]);
  });

  it("marks the account of the chat's session for a teammate without a stored one, whose own account can be chosen then", async () => {
    const alice = teammate("Alice", "a1", on("a2", "a3"));
    await create([alice]);
    const session = (id: string | null): ChatMember => new ChatMember("c1", "alice", "t", "s1", false, null, null, id);

    const inUse = [session("a2"), session(null), session("gone"), member("alice")]
      .map(t => [moves.rowsIn([t]), moves.rowsOf(alice, [t])].map(rows => marked(rows).join()));

    expect(inUse).toEqual([["A1,A2 in use,A3", "A1,A2 in use,A3"], ...[1, 2, 3].map(() => ["A1 in use,A2,A3", "A1 in use,A2,A3"])]);
    expect(marked(moves.rowsOf(alice.withWorksOn(new TeammateFallback("a3")), [session("a2")]))).toEqual(["A1", "A2", "A3 in use"]);
  });

  it("names the kind when the accounts are of several, and the limit when one account is listed with two", async () => {
    const pools = [new LimitPool("gemini", "Gemini", "gemini-").toJson(), new LimitPool("3p", "Claude and GPT", "").toJson()];
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }, SampleData.claude.toJson()]);
    const alice = teammate("Alice", "a1", [new TeammateFallback("a1", "opus"), new TeammateFallback("b1")], true, "gemini-pro");
    await create([alice], [provider("a1"), provider("b1", "claude")], [plan("a1", 10, "gemini"), plan("a1", 20, "3p")]);

    const rows = moves.rowsOf(alice);

    expect(rows.map(t => t.label)).toEqual(["A1 · Codex · Gemini", "A1 · Codex · Claude and GPT", "B1 · Claude Code"]);
    expect(rows.map(t => t.entry.model)).toEqual(["gemini-pro", "opus", null]);
    expect(new Set(rows.map(t => t.key)).size).toBe(3);
  });

  it("names the used-up limit in the state of an account listed once, in its label when listed twice, and its other limit's figures", async () => {
    const pools = [new LimitPool("gemini", "Gemini", "gemini-").toJson(), new LimitPool("3p", "Claude and GPT", "").toJson()];
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }]);
    const fiveHour = new PlanUsage("codex", "a1",
      [new PlanWindow(PlanWindowName.FiveHour, 100, null, null, null, false, null, "gemini")], SampleData.timestamp, null, true);
    const [once, sibling] = [teammate("Alice", "a1", on("a2"), true, "gemini-pro"), teammate("Bob", "a1", on("a2"), true, "opus")];
    const twice = teammate("Cleo", "a1", [new TeammateFallback("a1", "opus")], true, "gemini-pro");
    await create([once, sibling, twice], [provider("a1"), provider("a2")], [fiveHour, plan("a1", 40, "3p"), plan("a2", 100, "gemini")]);
    const said = (listed: Teammate): readonly string[] => moves.rowsOf(listed).map(t => `${t.label}: ${t.description}`);

    expect(said(once)).toEqual(["A1: Gemini 5-hour used up", "A2: Gemini used up"]);
    expect(said(sibling).at(0)).toBe("A1: Week 60% left");
    expect(said(twice)).toEqual(["A1 \u00B7 Gemini: 5-hour used up", "A1 \u00B7 Claude and GPT: Week 60% left"]);
  });

  it("sends no model for the row of a Default model entry listed after a named one of the account's other limit", async () => {
    const pools = [new LimitPool("gemini", "Gemini", "gemini-").toJson(), new LimitPool("3p", "Claude and GPT", "").toJson()];
    const sent: unknown[] = [];
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }])
      .answer(MethodName.TeammateMoveTo, t => {
        sent.push(t);
        return [];
      });
    const alice = teammate("Alice", "a2", [new TeammateFallback("a1", "opus"), new TeammateFallback("a1")]);
    await create([alice], [provider("a1"), provider("a2")], [plan("a1", 10, "gemini"), plan("a1", 20, "3p")]);

    const rows = moves.rowsOf(alice);
    for (const row of rows.slice(1))
      await store.moveToAccount(row.teammateIds, row.entry, null);

    expect(rows.map(t => t.label)).toEqual(["A2", "A1 · Claude and GPT", "A1 · Gemini"]);
    expect(sent).toMatchObject([{ providerId: "a1", model: "opus" }, { providerId: "a1", model: null }]);
  });

  it("names both limits of an account listed with two, also while the usage of one of them is unknown", async () => {
    const pools = [new LimitPool("gemini", "Gemini", "gemini-").toJson(), new LimitPool("3p", "Claude and GPT", "").toJson()];
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: pools }]);
    const alice = teammate("Alice", "a1", [new TeammateFallback("a1", "opus")], true, "gemini-pro");
    await create([alice], [provider("a1")], [plan("a1", 10, "gemini")]);

    expect(moves.rowsOf(alice).map(t => t.label)).toEqual(["A1 · Gemini", "A1 · Claude and GPT"]);
  });
});
