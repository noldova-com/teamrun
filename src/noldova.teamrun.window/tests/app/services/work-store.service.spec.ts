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
import { HostAccount, HostItemList, HostSignIn, ReferenceState } from "@noldova/git.hosting.protocol";
import {
  DetailKind, EventName, MessageDetail, MessageStatus, MethodName, PlanStep, PlanStepStatus, ReplyPlan, TeammateIssue, TeammateIssueList, Work,
  WorkClearParams, WorkingReply, WorkList, WorkOutcome, WorkResult
} from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { WorkStoreService } from "../../../src/app/services/work-store.service";
import { Resources } from "../../../src/resources";
import { HeldAnswer } from "../../fixtures/held-answer.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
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
  const rows = (): readonly (readonly [string, string])[] => work.working().map(t => [t.id, t.text]);

  beforeEach(() => {
    today = new TodayPart();
  });

  afterEach(() => today.release());

  it("gives each running reply its row, the newest first, and leaves out one that waits for the person", async () => {
    today.works = new WorkList([today.work("w1", "Draw the whole map", 9, "c1", "tester"), today.work("w2", "Write the first page", 3, "c2", "tester"),
      today.work("w3", "Ask about the names", 4, "c1", "writer"), today.work("r-a1", "Test the new map", 5, "c1", "builder")], []);
    today.reply("w3", "c1", "writer", 4, [], MessageStatus.AwaitingApproval);
    today.ask("a1", "c1", "builder", "npm test", 2);
    await createAsync();

    expect(work.working().map(t => [t.id, t.teammateId, t.chatId, t.startedAt, t.text])).toEqual([
      ["w2", "tester", "c2", TodayPart.ago(3), "Write the first page"], ["w1", "tester", "c1", TodayPart.ago(9), "Draw the whole map"]]);
  });

  it("takes a reply out as it ends or asks, and puts it back once it goes on, without another read", async () => {
    today.works = new WorkList([today.work("r-a1", "Test the new map", 2, "c1", "builder"), today.work("w1", "Draw the whole map", 3, "c1", "tester")], []);
    await createAsync();
    const reads = today.context.count(MethodName.WorkList);
    today.endReply("w1");
    expect(rows().map(t => t[0])).toEqual(["r-a1"]);
    await today.arriveAsync(today.ask("a1", "c1", "builder", "npm test", 2));
    expect(rows()).toEqual([]);
    const decided = Required.of(today.approvals.get("a1")).withDecision("yes", SampleData.timestamp);
    today.context.emit(EventName.ApprovalUpdated, decided.toJson());
    today.context.emit(EventName.MessageUpdated, today.reply("r-a1", "c1", "builder", 2).toJson());

    expect([rows(), today.context.count(MethodName.WorkList)]).toEqual([[["r-a1", "Test the new map"]], reads]);
  });

  it.each([
    ["Please draw the whole map", "It's drawn.", "", "Please draw the whole map"],
    ["> **Shall I go on?**\n\nyes", "Next: **the names** of the huts.\n\nThen the rest.", "", "Next: the names of the huts."],
    ["continue", "", "Please draw the whole map", "Please draw the whole map"],
    ["yes", "", "yes", Resources.workingLabel],
    ["", "It's drawn.", "", "It's drawn."],
    [" ", "", "", Resources.workingLabel]
  ])("says what a reply asked %j after %j, in work begun with %j, is about", async (asked, said, startedWith, expected) => {
    today.reply("w1", "c1", "tester", 3);
    today.works = new WorkList([new WorkingReply("w1", asked, said, startedWith)], []);
    await createAsync();

    expect(rows()).toEqual([["w1", expected]]);
  });

  it("names the open issue the teammate last worked on, before the plan's step, only while the page shows", async () => {
    const [teammateId, repository] = ["tester", "noldova-com/app"];
    const issueOf = (number: number, newestAt: string): TeammateIssue =>
      new TeammateIssue(teammateId, "github.com", repository, number, "2026-12-26T08:00:00.000Z", newestAt);
    const items = [PullRequestSamples.issue("app", 1), PullRequestSamples.issue("app", 2), PullRequestSamples.issue("app", 3, ReferenceState.ClosedDone)];
    today.context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([issueOf(1, "2026-12-26T08:00:00.000Z"),
      issueOf(2, "2026-12-26T09:00:00.000Z"), issueOf(3, "2026-12-26T10:00:00.000Z")]).toJson())
      .answer(MethodName.IssuesSettle, () => null)
      .answerModule("git-github.readSignIn", () => HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson())
      .answerModule("git-github.readReferences", () => new HostItemList(items).toJson());
    today.context.changeDependency("git", true);
    today.context.changeDependency("git-github", true);
    today.reply("w1", "c1", teammateId, 3, [new MessageDetail(0, DetailKind.Plan, "",
      new ReplyPlan([new PlanStep("Read it", PlanStepStatus.InProgress, null)], null).toJson(), SampleData.timestamp)]);
    today.reply("w2", "c1", "builder", 4);
    today.works = new WorkList([new WorkingReply("w1", "Draw the whole map", "", ""), new WorkingReply("w2", "Write the first page", "", "")], []);
    await createAsync();
    await Wait.until(() => expect(rows()).toEqual([["w1", Required.of(items[1]).title], ["w2", "Write the first page"]]));
    today.shown.set(false);
    TestBed.tick();
    const reads = today.context.count(MethodName.TeammateIssueList);
    today.context.emit(EventName.TeammateIssuesChanged, null);

    expect(today.context.count(MethodName.TeammateIssueList)).toBe(reads);
  });

  it("shows a running reply the list doesn't name, but not one that has just begun", async () => {
    today.reply("old", "c1", "tester", 3);
    today.reply("new", "c2", "builder", 0);
    await createAsync();

    expect(rows()).toEqual([["old", Resources.workingLabel]]);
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

    expect([rows(), today.clock.remaining, today.context.count(MethodName.WorkList)]).toEqual([[["new", Resources.workingLabel]], [], reads]);
  });

  it("leaves out work in a chat it doesn't know", async () => {
    today.works = new WorkList([today.work("m1", "Gone", 5, "c99", "builder")],
      [TodayPart.finished("m2", "Gone too", 5, "c99", "builder"), TodayPart.finished("m3", "Kept", 5, "c1", "builder")]);
    await createAsync();

    expect([rows(), work.finished().map(t => t.id)]).toEqual([[], ["last-m3"]]);
  });

  it.each([
    ["**Done:** the map is drawn.\n\nMore below.", "Draw the map", "Done: the map is drawn."],
    ["", "> Look\n\nDraw the *map*", "Draw the map"],
    ["", " ", Resources.todayFilesLabel]
  ])("says of finished work what its answer %j to %j says first", async (answer, asked, expected) => {
    today.works = new WorkList([], [new Work("m1", asked, answer, true, TodayPart.ago(9), TodayPart.ago(4), "c1", "r1", MessageStatus.Completed, "builder",
      ["builder"])]);
    await createAsync();

    expect(work.finished().map(t => t.text)).toEqual([expected]);
  });

  it("lists merged pull requests and ended checks with the finished work by the time each ended, but none of a chat it doesn't know", async () => {
    const page = "https://github.com/noldova-com/app/pull/7";
    today.works = new WorkList([], [TodayPart.finished("m1", "Done", 5, "c1", "builder"), TodayPart.finished("m2", "Older", 9, "c2", "tester")], [
      new WorkResult("r1 x", WorkOutcome.Checked, 0, "The map is drawn.", "c1", "r1", "tester", TodayPart.ago(2)),
      new WorkResult(page, WorkOutcome.Merged, 0, "Draw *the* map", "c1", null, "builder", TodayPart.ago(7)),
      new WorkResult("r2 x", WorkOutcome.CheckFailed, 0, "", "c2", "r2", "tester", TodayPart.ago(11)),
      new WorkResult("r9 x", WorkOutcome.Checked, 0, "Gone", "c99", "r9", "tester", TodayPart.ago(1))
    ]);
    await createAsync();

    expect(work.finished().map(t => [t.id, t.status, t.text, t.chatId, t.messageId, t.isFailed])).toEqual([
      ["r1", "Checked", "The map is drawn.", "c1", "r1", false], ["last-m1", null, "Done", "c1", "last-m1", false],
      [page, "Merged", "Draw the map", "c1", null, false], ["last-m2", null, "Older", "c2", "last-m2", false],
      ["r2", "Check failed", Resources.todayFilesLabel, "c2", "r2", true]
    ]);
  });

  it.each([
    [WorkOutcome.Checked, 2, "Checked, 2 points open", false], [WorkOutcome.CheckFailed, 0, "Check failed", true]
  ])("gives a finished reply and its check one row, with the reply's place, words and teammate, which clears both: %s", async (
    outcome, points, status, isFailed
  ) => {
    const works = [TodayPart.finished("m1", "Newest", 3, "c1", "builder"), TodayPart.finished("m2", "The page is online", 5, "c2", "writer")];
    today.works = new WorkList([], works);
    await createAsync();
    const rowsOf = (): readonly (readonly (string | boolean | null)[])[] =>
      work.finished().map(t => [t.id, t.status, t.text, t.teammateId, t.endedAt, t.isFailed]);
    const before = rowsOf();
    today.works = new WorkList([], works, [new WorkResult("last-m2 x", outcome, points, "The page is there.", "c2", "last-m2", "tester", TodayPart.ago(1))]);
    today.context.emit(EventName.WorksChanged, null);
    await Wait.until(() => expect(rowsOf()).toEqual([before[0], ["last-m2", status, "The page is online", "writer", TodayPart.ago(5), isFailed]]));
    await work.clearAsync(work.finished());

    expect(before[1]).toEqual(["last-m2", null, "The page is online", "writer", TodayPart.ago(5), false]);
    expect(today.context.allParametersOf(MethodName.WorkClear).map(t => WorkClearParams.fromJson(t)).map(t => [t.replyIds, t.resultIds]))
      .toEqual([[["last-m1", "last-m2"], ["last-m2 x"]]]);
  });

  it.each([
    [0, false, "Checked"], [1, false, "Checked, 1 point open"], [3, false, "Checked, 3 points open"],
    [0, true, "Checked, a command failed"], [2, true, "Checked, a command failed"]
  ])("says of a check that left %d points open, with a failed command %s: %s", (points, isCommandFailed, expected) => {
    expect(Resources.formatWorkOutcome(new WorkResult("r1 x", WorkOutcome.Checked, points, "", "c1", "r1", null, TodayPart.ago(1), isCommandFailed)))
      .toBe(expected);
  });

  it("names a merged pull request without a title as one", async () => {
    today.works = new WorkList([], [], [new WorkResult("page", WorkOutcome.Merged, 0, "", "c1", null, null, TodayPart.ago(7))]);
    await createAsync();

    expect(work.finished().map(t => t.text)).toEqual([Resources.todayPullRequestLabel]);
  });

  it("clears finished work with its replies and results and reads the lists again", async () => {
    today.works = new WorkList([], [TodayPart.finished("m1", "Done", 5, "c1", "builder")],
      [new WorkResult("r1 x", WorkOutcome.Checked, 0, "", "c1", "r1", null, TodayPart.ago(2))]);
    await createAsync();
    const reads = today.context.count(MethodName.WorkList);
    await work.clearAsync(work.finished());

    expect([today.context.allParametersOf(MethodName.WorkClear).map(t => WorkClearParams.fromJson(t)).map(t => [t.replyIds, t.resultIds]),
      today.context.count(MethodName.WorkList) - reads, work.finished()]).toEqual([[[["last-m1"], ["r1 x"]]], 1, []]);
  });

  it("clears finished work without reading the lists while its page isn't shown, and reads them once it is", async () => {
    await createAsync();
    today.shown.set(false);
    TestBed.tick();
    const reads = today.context.count(MethodName.WorkList);
    await work.clearAsync([]);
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

    today.context.answer(MethodName.WorkList, () => new WorkList([], [TodayPart.finished("m1", "Done", 5, "c1", "builder")]).toJson());
    work.read();
    work.read();
    const during = today.context.count(MethodName.WorkList);
    first.resolve(new WorkList([], []).toJson());
    await created;
    await Wait.until(() => expect(work.finished().map(t => t.id)).toEqual(["last-m1"]));

    expect([before, during, today.context.count(MethodName.WorkList)]).toEqual([[false, []], 1, 2]);
  });

  it("reads the lists again when the window reads everything again", async () => {
    await createAsync();
    today.works = new WorkList([], [TodayPart.finished("m1", "Missed", 5, "c1", "builder")]);
    today.context.emit(EventName.StateResyncRequested, null);

    await Wait.until(() => expect(work.finished().map(t => t.text)).toEqual(["Missed"]));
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
