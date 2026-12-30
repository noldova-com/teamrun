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
  DetailKind, EventName, MessageDetail, MessageStatus, MethodName, PlanStep, PlanStepStatus, ReplyPlan, WorkClearParams, Work, WorkList
} from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { WorkStoreService } from "../../../src/app/services/work-store.service";
import { Resources } from "../../../src/resources";
import { HeldAnswer } from "../../fixtures/held-answer.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { TodayPart } from "../../fixtures/today-part.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("WorkStoreService", () => {
  let today: TodayPart;
  let work: WorkStoreService;

  const createAsync = async (): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: today.context },
      { provide: ClockService, useValue: today.clock },
      { provide: WindowPartTokens.shown, useValue: today.shown.asReadonly() }, ChatStoreService.provider, WorkStoreService] });
    const store = ChatStoreService.of(today.context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    work = TestBed.inject(WorkStoreService);
    TestBed.tick();
    await Wait.until(() => expect(work.isRead()).toBe(true));
  };
  const rows = (): readonly (readonly [string, string, number])[] => work.working().map(t => [t.id, t.text, t.chatCount]);

  beforeEach(() => {
    today = new TodayPart();
  });

  afterEach(() => today.release());

  it("leaves out work whose every open reply waits for the person, and keeps work with another reply or none", async () => {
    today.ask("a1", "c1", "builder", "npm test", 2);
    today.reply("w1", "c1", "tester", 3);
    today.reply("w2", "c1", "writer", 3, [], MessageStatus.AwaitingApproval);
    today.works = new WorkList([TodayPart.work("m1", "Waits", 5, "c1", "builder", ["r-a1"]), TodayPart.work("m2", "Asks", 6, "c1", "writer", ["w2"]),
      TodayPart.work("m3", "Goes on", 7, "c1", "tester", ["r-a1", "w1"]), TodayPart.work("m4", "Between two", 8, "c1", "designer")], []);
    await createAsync();

    expect(rows().map(t => t[0])).toEqual(["m3", "m4"]);
  });

  it.each([true, false])("leaves out work without another read once one reply waits and the other has ended, asked first: %s", async isAskedFirst => {
    today.reply("r-a1", "c1", "builder", 2);
    today.reply("w1", "c1", "tester", 3);
    today.works = new WorkList([TodayPart.work("m1", "Two replies", 5, "c1", "builder", ["r-a1", "w1"])], []);
    await createAsync();
    const reads = today.context.count(MethodName.WorkList);
    const end = (): void => today.endReply("w1");
    const ask = (): Promise<void> => today.arriveAsync(today.ask("a1", "c1", "builder", "npm test", 2));
    if (isAskedFirst)
      await ask();
    else
      end();
    expect(rows().map(t => t[0])).toEqual(["m1"]);
    if (isAskedFirst)
      end();
    else
      await ask();

    expect([rows(), today.context.count(MethodName.WorkList)]).toEqual([[], reads]);
    const decided = Required.of(today.approvals.get("a1")).withDecision("yes", SampleData.timestamp);
    today.context.emit(EventName.ApprovalUpdated, decided.toJson());
    today.context.emit(EventName.MessageUpdated, today.reply("r-a1", "c1", "builder", 2).toJson());

    expect([rows().map(t => t[0]), today.context.count(MethodName.WorkList)]).toEqual([["m1"], reads]);
  });

  it.each<[string, boolean, string, readonly (readonly [string, string | null, string, string, number])[]]>([
    ["of the other, which the person asked for", true, "writer", [["m1", "tester", "c1", "w1", 1],
      [Resources.formatSeveralWorksId("writer"), "writer", "c3", "r9", 1]]],
    ["of the one whose reply ended", false, "writer", [[Resources.formatSeveralWorksId("tester"), "tester", "c1", "w1", 1],
      [Resources.formatSeveralWorksId("writer"), "writer", "c3", "r9", 1]]],
    ["of the one who works on", false, "tester", [[Resources.formatSeveralWorksId("tester"), "tester", "c1", "w1", 2]]]
  ])("names and opens the reply that still runs, not the newer one that has ended, beside a piece %s", async (_, isFromPerson, teammate, expected) => {
    today.reply("w1", "c1", "tester", 5);
    today.reply("w2", "c2", "writer", 3, [], MessageStatus.Completed);
    today.works = new WorkList([
      new Work("m1", "Two replies", isFromPerson, TodayPart.ago(4), null, "c2", "w2", MessageStatus.Completed, "writer", ["tester", "writer"], ["w1"]),
      new Work("m2", "Another", false, TodayPart.ago(9), null, "c3", "r9", MessageStatus.Running, teammate, [], [])], []);
    await createAsync();

    expect(work.working().map(t => [t.id, t.teammateId, t.chatId, t.replyId, t.chatCount])).toEqual(expected);
  });

  it("keeps work whose last reply has ended until the engine says that it is finished", async () => {
    today.reply("w1", "c1", "tester", 3);
    today.works = new WorkList([TodayPart.work("m1", "One reply", 5, "c1", "tester", ["w1"])], []);
    await createAsync();
    today.endReply("w1");

    expect(rows().map(t => t[0])).toEqual(["m1"]);
  });

  it("puts what teammates started among themselves in one row for each teammate", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Mine", 5, "c1", "builder"), TodayPart.work("m2", "", 6, "c1", "builder", [], [], false),
      TodayPart.work("m3", "Two", 7, "c2", "builder", [], [], false), TodayPart.work("m4", "Alone", 8, "c2", "tester", [], [], false)], []);
    await createAsync();

    expect(rows()).toEqual([["m1", "Mine", 1], [Resources.formatSeveralWorksId("builder"), "2 pieces of work", 2],
      [Resources.formatSeveralWorksId("tester"), "Alone", 1]]);
  });

  it("names work without a text, and work of no teammate", async () => {
    today.works = new WorkList([TodayPart.work("m1", " ", 5, "c1", null), TodayPart.work("m2", "One", 6, "c1", null, [], [], false),
      TodayPart.work("m3", "Two", 7, "c1", null, [], [], false)], []);
    await createAsync();

    expect(rows()).toEqual([["m1", Resources.todayFilesLabel, 1], [Resources.formatSeveralWorksId(null), "2 pieces of work", 1]]);
  });

  it("shows a running reply the list doesn't name, but not one that has just begun", async () => {
    today.reply("old", "c1", "tester", 3);
    today.reply("new", "c2", "builder", 0);
    await createAsync();

    expect(rows()).toEqual([["old", Resources.workingLabel, 1]]);
  });

  it("shows a reply the list doesn't name once its first moment is over, without another read", async () => {
    today.reply("new", "c2", "builder", 0);
    await createAsync();
    const reads = today.context.count(MethodName.WorkList);
    today.clock.advance(Resources.unlistedReplyMilliseconds);
    TestBed.tick();
    expect(rows()).toEqual([]);
    today.clock.advance(1);
    TestBed.tick();

    expect([rows(), today.clock.remaining, today.context.count(MethodName.WorkList)]).toEqual([[["new", Resources.workingLabel, 1]], [], reads]);
  });

  it("leaves out work in a chat it doesn't know", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Gone", 5, "c99", "builder")],
      [TodayPart.work("m2", "Gone too", 5, "c99", "builder"), TodayPart.work("m3", "Kept", 5, "c1", "builder")]);
    await createAsync();

    expect([rows(), work.finished().map(t => t.id)]).toEqual([[], ["m3"]]);
  });

  it("clears finished work and reads the lists again", async () => {
    await createAsync();
    today.context.answer(MethodName.WorkClear, () => null);
    const reads = today.context.count(MethodName.WorkList);
    await work.clearAsync(["r1", "r2"]);

    expect([today.context.allParametersOf(MethodName.WorkClear).map(t => WorkClearParams.fromJson(t).replyIds),
      today.context.count(MethodName.WorkList) - reads])
      .toEqual([[["r1", "r2"]], 1]);
  });

  it("clears finished work without reading the lists while its page isn't shown, and reads them once it is", async () => {
    await createAsync();
    today.shown.set(false);
    TestBed.tick();
    const reads = today.context.count(MethodName.WorkList);
    await work.clearAsync(["r1"]);
    const hidden = today.context.count(MethodName.WorkList) - reads;
    today.shown.set(true);
    TestBed.tick();

    expect([today.context.count(MethodName.WorkClear), hidden, today.context.count(MethodName.WorkList) - reads]).toEqual([1, 0, 1]);
  });

  it("throws what isn't the engine's answer", async () => {
    await createAsync();
    const failure = new RangeError("broken");
    today.context.answer(MethodName.WorkList, () => {
      throw failure;
    });
    const read = vi.spyOn(today.context, "requestAsync");
    const failed = new Promise<unknown>(resolve => window.addEventListener("unhandledrejection", t => {
      t.preventDefault();
      t.stopImmediatePropagation();
      resolve(t.reason);
    }, { once: true, capture: true }));
    work.read();

    expect([await failed, read.mock.calls.length]).toEqual([failure, 1]);
  });

  it("knows no finished work before the first answer, and reads once more for changes that came during a read", async () => {
    const first = new HeldAnswer();
    today.context.answer(MethodName.WorkList, () => first.promise);
    const created = createAsync();
    await Wait.until(() => expect(today.context.count(MethodName.WorkList)).toBe(1));
    const before = [work.isRead(), work.finished()];

    today.context.answer(MethodName.WorkList, () => new WorkList([], [TodayPart.work("m1", "Done", 5, "c1", "builder")]).toJson());
    work.read();
    work.read();
    const during = today.context.count(MethodName.WorkList);
    first.resolve(new WorkList([], []).toJson());
    await created;
    await Wait.until(() => expect(work.finished().map(t => t.id)).toEqual(["m1"]));

    expect([before, during, today.context.count(MethodName.WorkList)]).toEqual([[false, []], 1, 2]);
  });

  it("reads the lists again when the window reads everything again", async () => {
    await createAsync();
    today.works = new WorkList([TodayPart.work("m1", "Missed", 5, "c1", "builder")], []);
    today.context.emit(EventName.StateResyncRequested, null);

    await Wait.until(() => expect(rows()).toEqual([["m1", "Missed", 1]]));
  });

  it("names a step by its text when it has no words for its work, and times a reply that hasn't started from when it was made", async () => {
    today.reply("w1", "c1", "tester", 3, [new MessageDetail(0, DetailKind.Plan, "",
      new ReplyPlan([new PlanStep("Read it", PlanStepStatus.InProgress, null)], null).toJson(), SampleData.timestamp)]);
    today.reply("w2", "c2", "builder", 4, [], MessageStatus.Pending);
    await createAsync();

    expect(work.working().map(t => [t.id, t.text, t.startedAt]))
      .toEqual([["w1", "Read it", TodayPart.ago(3)], ["w2", Resources.workingLabel, TodayPart.ago(4)]]);
  });
});
