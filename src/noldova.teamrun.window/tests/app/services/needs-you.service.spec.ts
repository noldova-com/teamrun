/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AuthStatus, EventName, Harness, MethodName, Provider, Teammate, TeammateLastReply } from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { NeedsYouService } from "../../../src/app/services/needs-you.service";
import { TeammateStatusStoreService } from "../../../src/app/services/teammate-status-store.service";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { TodayPart } from "../../fixtures/today-part.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("NeedsYouService", () => {
  let today: TodayPart;

  beforeEach(() => {
    today = new TodayPart();
  });

  afterEach(() => today.release());

  it("lists the newest request first, without one in a chat it doesn't know", async () => {
    today.ask("a1", "c1", "builder", "npm test", 9);
    today.ask("a2", "c99", "designer", "npm test", 5);
    today.ask("a3", "c2", "tester", "npm test", 2);
    const needs = NeedsYouService.of(today.context);
    await Wait.until(() => expect(needs.count()).toBe(2));
    const store = ChatStoreService.of(today.context);
    await Wait.until(() => expect(store.teammates()).toHaveLength(5));

    expect(needs.requests().map(t => [t.id, t.note.chatId, t.note.teammateName])).toEqual([["a3", "c2", "Tester"], ["a1", "c1", "Builder"]]);
  });

  it("lists an account that is signed out once a teammate has worked with it", async () => {
    const needs = NeedsYouService.of(today.context);
    const store = ChatStoreService.of(today.context);
    await Wait.until(() => expect(store.teammates()).toHaveLength(5));
    expect(needs.accounts()).toEqual([]);
    today.release();

    today.lastReplies = [new TeammateLastReply("translator", "c4", "m9", "Done.", TodayPart.ago(26), "a2"),
      new TeammateLastReply("builder", "c1", "m8", "Done.", TodayPart.ago(3), "a1")];
    const again = NeedsYouService.of(today.context);
    await Wait.until(() => expect(again.accounts()).toHaveLength(1));

    expect(again.accounts().map(t => [t.id, t.label, t.teammateIds, t.last.messageId])).toEqual([["a2", "Texts", ["translator"], "m9"]]);
  });

  it("lists no account for a reply that another account gave, also after a restart, until its own reply", async () => {
    today.lastReplies = [new TeammateLastReply("translator", "c4", "m9", "Done.", TodayPart.ago(26), "a1")];
    for (const _ of ["first start", "restart"]) {
      today.release();
      const needs = NeedsYouService.of(today.context);
      const last = TeammateStatusStoreService.of(today.context).lastReplyOf("translator");
      await Wait.until(() => expect([last()?.messageId, ChatStoreService.of(today.context).providers().length]).toEqual(["m9", 2]));
      expect(needs.accounts()).toEqual([]);
    }
    today.lastReplies = [new TeammateLastReply("translator", "c4", "m10", "Done.", TodayPart.ago(1), "a2")];
    today.context.emit(EventName.StateInvalidated, null);

    await Wait.until(() => expect(NeedsYouService.of(today.context).accounts().map(t => [t.id, t.last.messageId])).toEqual([["a2", "m10"]]));
  });

  it("gives one service for a window until it's released", () => {
    const needs = NeedsYouService.of(today.context);
    expect(NeedsYouService.of(today.context)).toBe(needs);
    NeedsYouService.release(today.context);

    expect(NeedsYouService.of(today.context)).not.toBe(needs);
  });

  it("lists the account that stopped a teammate last first, each with its teammates in the same order", async () => {
    const accounts = [["a1", "Work"], ["a2", "Texts"]] as const;
    const people = [["builder", "a1"], ["tester", "a2"], ["writer", "a2"], ["designer", "a2"]] as const;
    today.context.answer(MethodName.ProviderList, () => accounts.map(([id, label]) => new Provider(id, "codex", label, `D:\\profiles\\${id}`,
      AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null, SampleData.timestamp).toJson()))
      .answer(MethodName.TeammateList, () => people.map(([id, providerId]) => new Teammate(id, id, null, providerId, Harness.Provider, null, null,
        SampleData.timestamp, SampleData.timestamp).toJson()));
    today.lastReplies = [new TeammateLastReply("builder", "c1", "m1", "Done.", TodayPart.ago(9), "a1"),
      new TeammateLastReply("tester", "c2", "m2", "Done.", TodayPart.ago(12), "a2"),
      new TeammateLastReply("writer", "c3", "m3", "Done.", TodayPart.ago(3), "a2")];
    const needs = NeedsYouService.of(today.context);
    await Wait.until(() => expect(needs.accounts()).toHaveLength(2));

    expect(needs.accounts().map(t => [t.id, t.teammateIds])).toEqual([["a2", ["writer", "tester"]], ["a1", ["builder"]]]);
  });
});
