/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  ChatIdParams, CheckCandidate, EventName, MessageIdParams, MessageStatus, MethodName, PrivateFolder, WorkCheck, WorkCheckAcceptParams, WorkCheckChanges,
  WorkCheckOptions, WorkCheckSendBackParams, WorkChecksPayload, WorkCheckStartParams, WorkCheckState
} from "@noldova/teamrun.protocol";

import { Resources } from "../../../src/resources";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { WorkCheckStoreService } from "../../../src/app/services/work-check-store.service";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("WorkCheckStoreService", () => {
  const payload = (state: WorkCheckState, chatId: string = "c1"): WorkChecksPayload =>
    new WorkChecksPayload(chatId, [new WorkCheck(chatId, "m1", "ben", "Ben", "Codex", "Ada", state, SampleData.timestamp)], true);
  let context: FakeWindowPartContext;
  let store: WorkCheckStoreService;

  const stateOf = (chatId: string = "c1"): WorkCheckState | null => store.checkOf(chatId, "m1")?.state ?? null;

  beforeEach(() => {
    context = SampleData.createContext().answer(MethodName.WorkCheckList, () => payload(WorkCheckState.Running).toJson());
    store = WorkCheckStoreService.of(context);
  });

  afterEach(() => WorkCheckStoreService.release(context));

  it("reads a chat's checks once, follows what the runtime tells of watched chats and forgets a deleted chat", async () => {
    expect([WorkCheckStoreService.of(context), store.isOffered("c1"), stateOf()]).toEqual([store, false, null]);
    store.watch("c1");
    store.watch("c1");
    await Wait.until(() => expect(stateOf()).toBe(WorkCheckState.Running));
    expect([store.isOffered("c1"), store.checkOf("c1", "m2"), context.allParametersOf(MethodName.WorkCheckList)])
      .toEqual([true, null, [new ChatIdParams("c1").toJson()]]);

    context.emit(EventName.WorkChecksChanged, payload(WorkCheckState.Done).toJson());
    context.emit(EventName.WorkChecksChanged, payload(WorkCheckState.Done, "c2").toJson());
    expect([stateOf(), stateOf("c2")]).toEqual([WorkCheckState.Done, null]);

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    expect([stateOf(), store.isOffered("c1")]).toEqual([null, false]);
  });

  it("reads again on a state change, an engine resync and the window's focus, and keeps what it was told meanwhile", async () => {
    store.watch("c1");
    await Wait.until(() => expect(stateOf()).toBe(WorkCheckState.Running));
    for (const [state, tell] of [[WorkCheckState.Done, (): void => context.emit(EventName.StateInvalidated, null)],
      [WorkCheckState.Stopped, (): void => EngineResync.request(context)],
      [WorkCheckState.Failed, (): boolean => window.dispatchEvent(new Event("focus"))]] as const) {
      context.answer(MethodName.WorkCheckList, () => payload(state).toJson());
      tell();
      await Wait.until(() => expect(stateOf()).toBe(state));
    }

    const late = new DeferredResponse();
    context.answer(MethodName.WorkCheckList, () => late.promise);
    EngineResync.request(context);
    context.emit(EventName.WorkChecksChanged, payload(WorkCheckState.Accepted).toJson());
    late.resolve(payload(WorkCheckState.Running).toJson());
    await late.promise;
    await Promise.resolve();

    expect(stateOf()).toBe(WorkCheckState.Accepted);
  });

  it.each([
    { name: "an event", tell: (): void => context.emit(EventName.WorkChecksChanged, payload(WorkCheckState.Done).toJson()) },
    { name: "an engine resync", tell: (): void => EngineResync.request(context) }
  ])("follows a chat it couldn't read, on $name", async ({ tell }) => {
    const failing = new DeferredResponse();
    context.answer(MethodName.WorkCheckList, () => failing.promise);
    store.watch("c1");
    failing.reject(new Error("The runtime is restarting."));
    await failing.promise.catch(() => undefined);
    for (let turn = 0; turn < 10; turn++)
      await Promise.resolve();
    context.answer(MethodName.WorkCheckList, () => payload(WorkCheckState.Done).toJson());
    tell();

    await Wait.until(() => expect(stateOf()).toBe(WorkCheckState.Done));
  });

  it.each([
    { how: "it is there", settle: (late: DeferredResponse): void => late.resolve(payload(WorkCheckState.Done).toJson()), state: WorkCheckState.Done },
    { how: "it can't be read", settle: (late: DeferredResponse): void => late.reject(new Error("The runtime is restarting.")), state: null },
    { how: "the wait has lasted long enough", settle: (_late: DeferredResponse, clock: FakeClock): void => clock.advance(1), state: null }
  ])("has an opening chat wait for its list until $how", async ({ settle, state }) => {
    WorkCheckStoreService.release(context);
    const [late, clock] = [new DeferredResponse(), new FakeClock(0)];
    context.answer(MethodName.WorkCheckList, () => late.promise);
    store = new WorkCheckStoreService(context, clock);
    let isOpen = false;
    const opening = store.openAsync("c1").then(() => {
      isOpen = true;
    });
    clock.advance(Resources.checksReadPatienceMilliseconds - 1);
    await Promise.resolve();
    expect(isOpen).toBe(false);

    settle(late, clock);
    await opening;

    expect([stateOf(), clock.remaining]).toEqual([state, []]);
  });

  it("holds no chat for a list it has, and reads anew once the chat was left", async () => {
    await store.openAsync("c1");
    const late = new DeferredResponse();
    context.answer(MethodName.WorkCheckList, () => late.promise);
    EngineResync.request(context);
    await store.openAsync("c1");
    expect([stateOf(), context.count(MethodName.WorkCheckList)]).toEqual([WorkCheckState.Running, 2]);

    WorkCheckStoreService.leave(context, "c1");
    expect(stateOf()).toBeNull();
    window.dispatchEvent(new Event("focus"));
    expect(context.count(MethodName.WorkCheckList)).toBe(2);
    context.answer(MethodName.WorkCheckList, () => payload(WorkCheckState.Done).toJson());
    await store.openAsync("c1");

    expect(stateOf()).toBe(WorkCheckState.Done);
  });

  it("keeps the words of a chat that was left, and drops them once they are sent or the chat is deleted", async () => {
    const [first, other] = ["c1", "c2"].map(t => new WorkCheck(t, `${t}-m`, "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp));
    const [draft, kept] = [store.draftFor(Required.of(first)), store.draftFor(Required.of(other))];
    draft.asked.set(Required.of(first));
    draft.text.set("Keep the total.");
    WorkCheckStoreService.leave(context, "c1");
    context.fail(MethodName.WorkCheckSendBack, "The chat is busy.");
    await expect(store.sendBackAsync(Required.of(first), "Keep the total.")).rejects.toThrow("The chat is busy.");
    expect([store.draftFor(Required.of(first)) === draft, draft.text()]).toEqual([true, "Keep the total."]);

    context.answer(MethodName.WorkCheckSendBack, () => null);
    await store.sendBackAsync(Required.of(first), "Keep the total.");
    expect([draft.asked(), draft.text()]).toEqual([null, ""]);

    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    expect([store.draftFor(Required.of(first)) === draft, store.draftFor(Required.of(other)) === kept]).toEqual([false, true]);
  });

  it("names how a check looks by all that its card shows, and gives a running one and one being answered no name", async () => {
    const done = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    const others = [done.with({ state: WorkCheckState.Accepted }), done.with({ at: "2026-12-29T10:00:00.000Z" })];
    const looks = [done, ...others].map(t => store.lookOf(t, "Ben", 1));
    looks.push(store.lookOf(done, "Bea", 1), store.lookOf(done, "Ben", 2), store.lookOf(done, null, 1));
    store.watch("c1");
    await Wait.until(() => expect(store.isOffered("c1")).toBe(true));
    looks.push(store.lookOf(done, "Ben", 1));
    context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", done.at, ["b.ts"], "k1").toJson());
    store.follow(done);
    await Wait.until(() => expect(store.newsOf(done)?.files).toEqual(["b.ts"]));
    looks.push(store.lookOf(done, "Ben", 1));
    const running = store.lookOf(done.with({ state: WorkCheckState.Running }), "Ben", 1);
    store.draftFor(done).asked.set(done);

    expect([new Set(looks).size, looks.includes(null)]).toEqual([8, false]);
    expect([running, store.lookOf(done, "Ben", 1)]).toEqual([null, null]);
  });

  it("answers for a folder with exactly what was shown", async () => {
    const folder = new PrivateFolder("/link", "/work/shop", ["/link"]);
    context.answer(MethodName.PrivateFolderKeep, () => null).answer(MethodName.PrivateFolderFree, () => null);
    await store.keepFolderAsync(folder);
    await store.freeFolderAsync(folder);

    expect([context.allParametersOf(MethodName.PrivateFolderKeep), context.allParametersOf(MethodName.PrivateFolderFree)])
      .toEqual([[folder.toJson()], [folder.toJson()]]);
  });

  it("asks the runtime for the choices, the start, the stop, the acceptance and the way back", async () => {
    const ben = new CheckCandidate("ben", "Ben", "Codex", false, "p1", null);
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    const options = new WorkCheckOptions("m1", null, [ben], ["npm test"], "k1", false);
    context.answer(MethodName.WorkCheckRead, () => options.toJson());
    for (const method of [MethodName.WorkCheckStart, MethodName.WorkCheckStop, MethodName.WorkCheckAccept, MethodName.WorkCheckSendBack])
      context.answer(method, () => null);

    expect(await store.readAsync("m1")).toEqual(options);
    await store.startAsync("m1", ben, true, "k1");
    await store.stopAsync("m1");
    await store.acceptAsync(work, null);
    await store.sendBackAsync(work, "Keep the total.");

    expect([MethodName.WorkCheckRead, MethodName.WorkCheckStart, MethodName.WorkCheckStop, MethodName.WorkCheckAccept, MethodName.WorkCheckSendBack]
      .map(t => context.allParametersOf(t))).toEqual([[new MessageIdParams("m1").toJson()], [new WorkCheckStartParams("m1", ben, true, "k1").toJson()],
      [new MessageIdParams("m1").toJson()], [new WorkCheckAcceptParams("m1", work.at).toJson()],
      [new WorkCheckSendBackParams("m1", work.at, "Keep the total.").toJson()]]);
  });

  it("takes no answer about an older check, asks again when a reply ends and says when the files can't be read", async () => {
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    const newer = work.with({ at: "2026-12-29T10:00:00.000Z" });
    const ended = SampleData.replyWithSpeed(null, null, null);
    const late = new DeferredResponse();
    context.answer(MethodName.WorkCheckChanges, () => late.promise);
    context.emit(EventName.MessageUpdated, ended.toJson());
    store.follow(work)();
    expect([store.newsOf(work), context.allParametersOf(MethodName.WorkCheckChanges)]).toEqual([null, [new MessageIdParams("m1").toJson()]]);

    context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", newer.at, ["b.ts"], "k2").toJson());
    store.follow(newer);
    await Wait.until(() => expect(store.newsOf(newer)?.files).toEqual(["b.ts"]));
    late.resolve(new WorkCheckChanges("m1", work.at, ["a.ts"], "k1").toJson());
    await late.promise;
    await Promise.resolve();
    expect([store.newsOf(work), store.newsOf(newer)?.files]).toEqual([null, ["b.ts"]]);

    context.fail(MethodName.WorkCheckChanges, "The folder is gone.");
    context.emit(EventName.MessageUpdated, SampleData.withStatus(ended, MessageStatus.Running).toJson());
    expect(context.count(MethodName.WorkCheckChanges)).toBe(2);
    context.emit(EventName.MessageUpdated, ended.toJson());
    await Wait.until(() => expect(store.newsOf(newer)?.isRead).toBe(false));
    expect(context.count(MethodName.WorkCheckChanges)).toBe(3);
  });

  it("asks from time to time while a card is followed and the window shows, and never while an answer is still to come", async () => {
    const clock = new FakeClock(0);
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    const late = new DeferredResponse();
    const asked = (): number => context.count(MethodName.WorkCheckChanges);
    WorkCheckStoreService.release(context);
    store = new WorkCheckStoreService(context, clock);
    context.answer(MethodName.WorkCheckChanges, () => late.promise);
    const leaves = [store.follow(work), store.follow(work.with({ messageId: "m2" }))];
    expect(clock.intervals).toEqual([Resources.checkedFilesReadIntervalMilliseconds]);
    clock.advance(Resources.checkedFilesReadIntervalMilliseconds);
    expect(asked()).toBe(2);

    late.resolve(new WorkCheckChanges("m1", work.at, [], "k1").toJson());
    await Wait.until(() => expect(store.newsOf(work)?.files).toEqual([]));
    context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", work.at, ["a.ts"], "k2").toJson());
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    clock.advance(Resources.checkedFilesReadIntervalMilliseconds);
    hidden.mockRestore();
    expect(asked()).toBe(2);
    leaves[1]?.();
    clock.advance(Resources.checkedFilesReadIntervalMilliseconds);
    await Wait.until(() => expect(store.newsOf(work)?.files).toEqual(["a.ts"]));
    expect([asked(), clock.running]).toEqual([3, 1]);

    leaves[0]?.();
    expect(clock.running).toBe(0);
  });

  it.each([
    { how: "a reply ends", tell: (): void => context.emit(EventName.MessageUpdated, SampleData.replyWithSpeed(null, null, null).toJson()) },
    { how: "the clock ticks", tell: (clock: FakeClock): void => clock.advance(Resources.checkedFilesReadIntervalMilliseconds) }
  ])("names no files as seen while they differ from those first shown, though $how and as many changed again", async ({ tell }) => {
    const clock = new FakeClock(0);
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    const change = (key: string, files: readonly string[] = ["a.ts"]): FakeWindowPartContext =>
      context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", work.at, files, key).toJson());
    const tellAsync = async (key: string, files?: readonly string[]): Promise<string | undefined> => {
      const before = store.newsOf(work);
      change(key, files);
      tell(clock);
      await Wait.until(() => expect(store.newsOf(work)).not.toBe(before));
      return store.newsOf(work)?.key;
    };
    WorkCheckStoreService.release(context);
    store = new WorkCheckStoreService(context, clock);
    await store.openAsync("c1");
    change("k1");
    const leave = store.follow(work);
    await Wait.until(() => expect(store.newsOf(work)?.key).toBe("k1"));

    const again = await tellAsync("k2");
    const other = [await tellAsync("k3", ["a.ts", "b.ts"]), await tellAsync("k4")];
    context.answer(MethodName.WorkCheckAccept, () => new WorkCheckChanges("m1", work.at, ["a.ts"], "k5").toJson());
    const refused = await store.acceptAsync(work, store.newsOf(work));
    const after = [await tellAsync("k6"), await tellAsync("k7", ["b.ts"])];
    leave();

    expect([again, other, refused?.key, after]).toEqual(["", ["k3", ""], "k5", ["", ""]]);
    expect(context.allParametersOf(MethodName.WorkCheckAccept)).toEqual([new WorkCheckAcceptParams("m1", work.at, "").toJson()]);
  });

  it.each([
    { how: "a reply ends", isRefused: false, tell: (): void => context.emit(EventName.MessageUpdated, SampleData.replyWithSpeed(null, null, null).toJson()) },
    { how: "a reply ends", isRefused: true, tell: (): void => context.emit(EventName.MessageUpdated, SampleData.replyWithSpeed(null, null, null).toJson()) },
    { how: "the clock ticks", isRefused: false, tell: (clock: FakeClock): void => clock.advance(Resources.checkedFilesReadIntervalMilliseconds) },
    { how: "the clock ticks", isRefused: true, tell: (clock: FakeClock): void => clock.advance(Resources.checkedFilesReadIntervalMilliseconds) }
  ])("sends no key when the first files are back while others are drawn, as $how, after a refusal: $isRefused", async ({ isRefused, tell }) => {
    const clock = new FakeClock(0);
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    let [file, key] = ["a.ts", "kA"];
    const changes = (): WorkCheckChanges => new WorkCheckChanges("m1", work.at, [file], key);
    context.answer(MethodName.WorkCheckChanges, () => changes().toJson());
    context.answer(MethodName.WorkCheckAccept, t => WorkCheckAcceptParams.fromJson(t).seenKey === key ? null : changes().toJson());
    WorkCheckStoreService.release(context);
    store = new WorkCheckStoreService(context, clock);
    await store.openAsync("c1");
    const leave = store.follow(work);
    if (isRefused)
      await store.acceptAsync(work, null);
    await Wait.until(() => expect(store.newsOf(work)?.key).toBe("kA"));
    [file, key] = ["b.ts", "kB"];
    tell(clock);
    await Wait.until(() => expect(store.newsOf(work)?.files).toEqual(["b.ts"]));
    [file, key] = ["a.ts", "kA"];

    const refused = await store.acceptAsync(work, store.newsOf(work));
    const accepted = await store.acceptAsync(work, store.newsOf(work));
    leave();

    expect([refused?.names, accepted]).toEqual(["a.ts", null]);
    expect(context.allParametersOf(MethodName.WorkCheckAccept).slice(-2)).toEqual(["", "kA"].map(t => new WorkCheckAcceptParams("m1", work.at, t).toJson()));
  });

  it("accepts only the files it drew or those that were checked, in every order of readings and presses", async () => {
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    const states: readonly (readonly string[])[] = [[], ["a.ts"], ["b.ts"], ["a.ts", "b.ts"]];
    const steps = states.flatMap(t => [{ files: t, isPress: false }, { files: t, isPress: true }]);
    const orders = steps.flatMap(t => steps.flatMap(u => steps.map(v => [t, u, v])));
    let now: readonly string[] = [];
    const changes = (): WorkCheckChanges => new WorkCheckChanges("m1", work.at, now, `k ${now.join()}`);
    const wrong: string[] = [];
    context.answer(MethodName.WorkCheckChanges, () => changes().toJson());
    context.answer(MethodName.WorkCheckAccept, t =>
      now.length === 0 || WorkCheckAcceptParams.fromJson(t).seenKey === changes().filesKey ? null : changes().toJson());

    for (const order of orders) {
      WorkCheckStoreService.release(context);
      store = WorkCheckStoreService.of(context);
      await store.openAsync("c1");
      for (const { files, isPress } of order) {
        now = files;
        const drawn = store.newsOf(work);
        if (!isPress) {
          store.follow(work)();
          for (let turn = 0; turn < 100 && store.newsOf(work) === drawn; turn++)
            await Promise.resolve();
          expect(store.newsOf(work)?.files).toEqual(files);
          continue;
        }
        const refused = await store.acceptAsync(work, drawn);
        const isDrawn = files.length === 0 || drawn?.files.join() === files.join();
        const isTakenNext = Object.isNull(refused) || Object.isNull(await store.acceptAsync(work, store.newsOf(work)));
        if (Object.isNull(refused) && !isDrawn || !isTakenNext)
          wrong.push(order.map(t => `${t.isPress ? "press" : "read"} ${t.files.join()}`).join(", "));
      }
    }

    expect([orders.length, wrong]).toEqual([512, []]);
  });

  it("forgets what changed once the chat was left, so its next opening claims nothing", async () => {
    const work = new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
    context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", work.at, [], "k1").toJson());
    await store.openAsync("c1");
    store.follow(work)();
    await Wait.until(() => expect(store.newsOf(work)?.files).toEqual([]));

    WorkCheckStoreService.leave(context, "c1");
    expect(store.newsOf(work)).toBeNull();
    context.answer(MethodName.WorkCheckAccept, () => new WorkCheckChanges("m1", work.at, ["a.ts"], "k2").toJson());
    expect([await store.acceptAsync(work, null), store.newsOf(work)]).toEqual([null, null]);
    store.follow(work)();

    await Wait.until(() => expect(store.newsOf(work)?.files).toEqual([]));
    expect(context.count(MethodName.WorkCheckChanges)).toBe(2);
  });

  it("listens no more once its window part has closed", () => {
    const [every, clear] = [vi.spyOn(globalThis, "setInterval"), vi.spyOn(globalThis, "clearInterval")];
    try {
      store.watch("c1");
      store.follow(new WorkCheck("c1", "m1", "ben", "Ben", "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp));
      WorkCheckStoreService.release(context);
      WorkCheckStoreService.release(context);
      window.dispatchEvent(new Event("focus"));

      expect(context.count(MethodName.WorkCheckList)).toBe(1);
      expect(clear).toHaveBeenCalledExactlyOnceWith(every.mock.results[0]?.value);
    }
    finally {
      vi.restoreAllMocks();
    }
  });
});
