/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatIdParams, ChatReminder, ChatRemindersPayload, EventName, MethodName, ReminderCancelParams } from "@noldova/teamrun.protocol";

import { EngineResync } from "../../../src/app/services/engine-resync";
import { ReminderStoreService } from "../../../src/app/services/reminder-store.service";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ReminderStoreService", () => {
  const reminder = (id: string, chatId: string = "c1"): ChatReminder =>
    new ChatReminder(id, chatId, null, "claude", `Check ${id}`, "2026-12-24T17:00:00.000Z", "0 9 * * *", false);
  const payload = (...ids: string[]): ChatRemindersPayload => new ChatRemindersPayload("c1", ids.map(t => reminder(t)));
  let context: FakeWindowPartContext;
  let store: ReminderStoreService;

  const idsOf = (chatId: string = "c1"): readonly string[] => store.remindersOf(chatId).map(t => t.id);

  beforeEach(() => {
    context = SampleData.createContext().answer(MethodName.ReminderList, () => payload("r1", "r2").toJson());
    store = ReminderStoreService.of(context);
  });

  afterEach(() => ReminderStoreService.release(context));

  it("reads a chat's reminders once, follows what the runtime tells of watched chats and forgets a deleted chat", async () => {
    expect(ReminderStoreService.of(context)).toBe(store);
    store.watch("c1");
    store.watch("c1");
    await Wait.until(() => expect(idsOf()).toEqual(["r1", "r2"]));
    expect(context.allParametersOf(MethodName.ReminderList)).toEqual([new ChatIdParams("c1").toJson()]);

    context.emit(EventName.RemindersChanged, payload("r2").toJson());
    context.emit(EventName.RemindersChanged, new ChatRemindersPayload("c2", [reminder("other", "c2")]).toJson());
    expect([idsOf(), idsOf("c2")]).toEqual([["r2"], []]);

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    expect(idsOf()).toEqual([]);
  });

  it("reads again on a state change and on an engine resync, and keeps what it was told meanwhile", async () => {
    store.watch("c1");
    await Wait.until(() => expect(idsOf()).toEqual(["r1", "r2"]));
    context.answer(MethodName.ReminderList, () => payload("r3").toJson());
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(idsOf()).toEqual(["r3"]));

    const late = new DeferredResponse();
    context.answer(MethodName.ReminderList, () => late.promise);
    EngineResync.request(context);
    context.emit(EventName.RemindersChanged, payload("r4").toJson());
    late.resolve(payload("r3").toJson());
    await late.promise;
    await Promise.resolve();

    expect(idsOf()).toEqual(["r4"]);
  });

  it("says why it couldn't read a chat's reminders, reads them on Retry, and leaves out a failure that came too late", async () => {
    context.fail(MethodName.ReminderList, "The disk is full.");
    store.watch("c1");
    await Wait.until(() => expect(store.loadErrorOf("c1")).toBe("The disk is full."));

    context.answer(MethodName.ReminderList, () => payload("r1").toJson());
    store.retry("c1");
    await Wait.until(() => expect(idsOf()).toEqual(["r1"]));
    store.retry("c1");
    expect([store.loadErrorOf("c1"), context.count(MethodName.ReminderList)]).toEqual([null, 2]);

    const late = new DeferredResponse();
    context.answer(MethodName.ReminderList, () => late.promise);
    EngineResync.request(context);
    context.emit(EventName.RemindersChanged, payload("r2").toJson());
    late.reject(new Error("Too late."));
    await late.promise.catch(() => null);
    await Promise.resolve();
    expect([idsOf(), store.loadErrorOf("c1")]).toEqual([["r2"], null]);
  });

  it("cancels a reminder with one request, and says why when it couldn't, unless the reminder left meanwhile", async () => {
    store.watch("c1");
    await Wait.until(() => expect(idsOf()).toEqual(["r1", "r2"]));
    const answer = new DeferredResponse();
    context.answer(MethodName.ReminderCancel, () => answer.promise);

    const cancelled = store.cancelAsync(reminder("r1"));
    expect([...store.cancelling()]).toEqual(["r1"]);
    answer.resolve(payload("r2").toJson());
    await cancelled;
    expect([idsOf(), [...store.cancelling()], context.parametersOf(MethodName.ReminderCancel)]).toEqual([["r2"], [], new ReminderCancelParams("c1", "r1").toJson()]);

    context.answer(MethodName.ReminderCancel, () => Promise.reject("No answer."));
    await store.cancelAsync(reminder("r2"));
    await store.cancelAsync(reminder("r1"));
    expect([idsOf(), [...store.cancelErrors()]]).toEqual([["r2"], [["r2", "No answer."]]]);
  });
});
