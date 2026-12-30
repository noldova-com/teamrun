/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { onTestFinished } from "vitest";

import "@noldova/context.core";
import {
  ApprovalDecideParams, ApprovalKind, ApprovalQuestion, DetailKind, EventName, MessageDetail, MessageStatus, MethodName, PersonFlagIdParams, PlanStep,
  PlanStepStatus, QuestionOption,
  ReplyPlan, TeammateLastReply, type Work, WorkClearParams, WorkList
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { MessageFocus } from "../../../../src/app/models/message-focus";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { NeedsYouService } from "../../../../src/app/services/needs-you.service";
import { PersonFlagStoreService } from "../../../../src/app/services/person-flag-store.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { TodayPart } from "../../../fixtures/today-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("TodayViewComponent", () => {
  const long = `node scripts/move-notes.ts ${"--keep-photos ".repeat(30)}--last`;
  const unit = new ApprovalQuestion("unit", "Distance", "Which units should the trail length use?",
    [new QuestionOption("Kilometers", "As the maps show it"), new QuestionOption("Miles", "As readers asked")], false, true, false);
  let today: TodayPart;

  const fill = (): void => {
    today.ask("a1", "c1", "builder", "npm test", 2);
    today.ask("a2", "c2", "designer", unit.text, 14, ApprovalKind.Question, null, [unit]);
    today.lastReplies = [new TeammateLastReply("translator", "c4", "m9", "Done.", TodayPart.ago(26))];
    today.flag("f1", "c3", "writer", "The release notes need your look before Friday.", 65);
    today.reply("w1", "c1", "tester", 11);
    today.works = new WorkList([TodayPart.work("m1", "Add a distance field to each trail note", 11, "c1", "tester", ["w1"], ["builder"])], []);
  };
  const decided = (): readonly string[] => today.context.allParametersOf(MethodName.ApprovalDecide).map(t => ApprovalDecideParams.fromJson(t).optionId);
  const opened = (): readonly string[] => today.context.openedDocuments.map(t => t.instance);
  const point = (type: string): boolean => today.element().dispatchEvent(new PointerEvent(type, { bubbles: true }));

  beforeEach(() => {
    today = new TodayPart();
  });

  afterEach(() => {
    today.release();
    AppearanceFixture.reset();
  });

  it("lists what needs the person, requests first, then accounts and flags, and who works on what", async () => {
    fill();
    await today.openAsync();

    expect([today.headings(), today.texts()]).toEqual([["Needs you 4", "Working now 1"], [
      "Builder | Runnpm test | Trail notes | 2 min",
      `Designer | ${unit.text} | Hut map | 14 min`,
      "Translator | Signed out of “Texts” | German texts | 26 min",
      "Writer | The release notes need your look before Friday. | Release notes | 1 h",
      "Tester, Builder | Add a distance field to each trail note | Trail notes | 11 min"]]);
    expect(today.rows().map(t => today.buttons(t))).toEqual([["Allow once", "Deny"], ["Answer"], ["Sign in"], ["Answer", "Done"], []]);
    expect(NeedsYouService.of(today.context).count()).toBe(4);
  });

  it("shows no heading without rows, and says that nothing needs the person", async () => {
    await today.openAsync();

    expect([today.headings(), today.element().textContent.trim()]).toEqual([[], Resources.todayEmpty]);
  });

  it("allows and denies from the row, and moves the focus to the next row", async () => {
    today.ask("a1", "c1", "builder", "npm test", 2);
    today.ask("a2", "c2", "designer", "npm run build", 3);
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();

    await today.pressAsync(today.button(today.row("Builder"), "Allow once"));
    await Wait.until(() => expect(today.rows()).toHaveLength(2));
    expect(today.row("Designer").contains(document.activeElement)).toBe(true);
    today.clock.advance(Resources.answerLineGuardMilliseconds + 1);
    await today.pressAsync(today.button(today.row("Designer"), "Deny"));
    await Wait.until(() => expect(today.rows()).toHaveLength(1));

    expect(decided()).toEqual(["yes", "no"]);
    expect(today.row("Writer").contains(document.activeElement)).toBe(true);
  });

  it("gives the page the focus when the last row goes", async () => {
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();

    await today.pressAsync(today.button(today.row("Writer"), "Done"));
    await Wait.until(() => expect(today.rows()).toHaveLength(0));

    expect(document.activeElement).toBe(today.element().querySelector(".page"));
  });

  it("offers Review instead of Allow when the row can't show the whole request, and answers it from its card", async () => {
    today.ask("a1", "c1", "builder", long, 2);
    await today.openAsync();
    expect(today.buttons(today.row("Builder"))).toEqual(["Review", "Deny"]);

    await today.pressAsync(today.button(today.row("Builder"), "Review"));
    const card = Required.of(today.row("Builder").querySelector<HTMLElement>("nol-teamrun-request-card"));
    expect([card.contains(document.activeElement), today.buttons(today.row("Builder"))]).toEqual([true, [Resources.showLessLabel]]);
    today.clock.advance(Resources.answerLineGuardMilliseconds + 1);
    await today.pressAsync(today.button(card, "Allow once"));

    expect(decided()).toEqual(["yes"]);
  });

  it("closes an open request again", async () => {
    today.ask("a1", "c1", "builder", long, 2);
    await today.openAsync();
    await today.pressAsync(today.button(today.row("Builder"), "Review"));
    await today.pressAsync(today.button(today.row("Builder"), Resources.showLessLabel));

    expect([today.element().querySelector("nol-teamrun-request-card"), today.buttons(today.row("Builder"))]).toEqual([null, ["Review", "Deny"]]);
  });

  it("answers and skips a question from its card", async () => {
    today.ask("a1", "c2", "designer", unit.text, 2, ApprovalKind.Question, null, [unit]);
    await today.openAsync();
    await today.pressAsync(today.button(today.row("Designer"), "Answer"));
    today.clock.advance(Resources.answerLineGuardMilliseconds + 1);
    await today.pressAsync(today.button(today.row("Designer"), "Skip"));

    expect(decided()).toEqual([Resources.skipOptionId]);
  });

  it("takes no answer in the first moment after a request came", async () => {
    today.ask("a1", "c1", "builder", "npm test", 2);
    await today.openAsync();
    const next = today.ask("a2", "c2", "designer", "npm run build", 0);
    today.context.emit(EventName.MessageUpdated, Required.of(today.replies.get("r-a2")).toJson());
    today.context.emit(EventName.ApprovalCreated, next.toJson());
    await Wait.until(() => expect(today.rows()).toHaveLength(2));
    await today.settleAsync();
    await today.pressAsync(today.button(today.row("Builder"), "Allow once"));

    expect(decided()).toEqual([]);
  });

  it("opens the chat of each row at its message", async () => {
    fill();
    await today.openAsync();
    const store = ChatStoreService.of(today.context);

    await today.pressAsync(today.row("Builder"));
    await Wait.until(() => expect(store.focus()).toEqual(new MessageFocus("c1", "r-a1", 4)));
    await today.pressAsync(Required.of(today.row("Writer").querySelector<HTMLElement>(".nol-teamrun-today-open")));
    await Wait.until(() => expect(store.focus()).toEqual(new MessageFocus("c3", "m-f1", 2)));
    await today.pressAsync(Required.of(today.row("Translator").querySelector<HTMLElement>(".chat")));
    await today.pressAsync(Required.of(today.row("Tester").querySelector<HTMLElement>(".nol-teamrun-today-open")));
    await Wait.until(() => expect(store.focus()).toEqual(new MessageFocus("c1", "w1", 4)));

    expect(opened()).toEqual(["c1", "c3", "c4", "c1"]);
  });

  it("keeps the tab of a row opened with Ctrl+Enter", async () => {
    fill();
    await today.openAsync();
    for (const name of ["Builder", "Writer", "Translator", "Tester"]) {
      Required.of(today.row(name).querySelector(".nol-teamrun-today-open"))
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
      await today.settleAsync();
    }

    expect(today.context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([["c1", false], ["c3", false], ["c4", false], ["c1", false]]);
  });

  it("opens a flag's chat with the flag to answer, and ends a flag", async () => {
    const flag = today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();

    await today.pressAsync(today.button(today.row("Writer"), "Answer"));
    expect([opened(), PersonFlagStoreService.of(today.context).asked()]).toEqual([["c3"], flag]);
    await today.pressAsync(today.button(today.row("Writer"), "Done"));

    expect(today.context.allParametersOf(MethodName.PersonFlagDone).map(t => PersonFlagIdParams.fromJson(t).flagId)).toEqual(["f1"]);
  });

  it("says when a flag couldn't end, and keeps it", async () => {
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();
    today.context.fail(MethodName.PersonFlagDone, "The engine is busy.");
    const report = vi.spyOn(ChatStoreService.of(today.context), "reportFailure").mockReturnValue();
    await today.pressAsync(today.button(today.row("Writer"), "Done"));

    expect([report.mock.calls.map(t => t[2]), today.rows().length]).toEqual([[Resources.flagNotEnded], 1]);
  });

  it("signs in to the account that is signed out", async () => {
    fill();
    await today.openAsync();
    const signIn = vi.spyOn(ChatStoreService.of(today.context), "signInProvider").mockResolvedValue();
    await today.pressAsync(today.button(today.row("Translator"), "Sign in"));

    expect(signIn.mock.calls).toEqual([["a2"]]);
  });

  it("holds the rows in their places under the pointer, shows a gone one as gone, and takes the changes once the pointer leaves", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester"), TodayPart.work("m2", "Read the tracks", 6, "c2", "builder")], []);
    await today.openAsync();
    const top = today.row("Builder").getBoundingClientRect().top;

    point("pointermove");
    await today.changeWorksAsync(new WorkList([TodayPart.work("m3", "Write the page", 1, "c3", "writer"),
      TodayPart.work("m2", "Read the tracks", 6, "c2", "builder")], []));
    expect([today.rows().map(t => [t.querySelector(".name")?.textContent, t.inert]), today.row("Builder").getBoundingClientRect().top, today.headings()])
      .toEqual([[["Tester", true], ["Builder", false]], top, ["Working now 2"]]);
    point("pointerleave");
    await today.settleAsync();

    expect(today.rows().map(t => t.querySelector(".name")?.textContent)).toEqual(["Writer", "Builder"]);
  });

  it("takes the changes under a pointer that rests", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []);
    await today.openAsync();
    point("pointermove");
    await today.changeWorksAsync(new WorkList([TodayPart.work("m3", "Write the page", 1, "c3", "writer")], []));
    today.clock.advance(Resources.todayHoldMilliseconds);
    await today.settleAsync();

    expect(today.rows().map(t => t.querySelector(".name")?.textContent)).toEqual(["Writer"]);
  });

  it("reads and follows the work, and lets the time go on, only while the page shows", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []);
    await today.openAsync();
    expect(today.clock.intervals).toContain(Resources.minuteMilliseconds);
    today.clock.advance(Resources.minuteMilliseconds);
    await today.settleAsync();
    expect(today.texts()).toEqual(["Tester | Draw the map | Trail notes | 5 min"]);

    today.shown.set(false);
    await today.settleAsync();
    const reads = today.context.count(MethodName.WorkList);
    today.context.emit(EventName.WorksChanged, null);
    await today.settleAsync();
    expect([today.context.count(MethodName.WorkList) - reads, today.clock.intervals.includes(Resources.minuteMilliseconds)]).toEqual([0, false]);
    today.shown.set(true);
    await today.settleAsync();

    expect(today.context.count(MethodName.WorkList) - reads).toBe(1);
  });

  it("says when the work couldn't be read, and reads it again when asked", async () => {
    today.context.fail(MethodName.WorkList, "The engine is busy.");
    await today.openAsync();
    const note = Required.of(today.element().querySelector<HTMLElement>(".note"));
    expect(note.textContent).toContain(Resources.todayNotRead);
    today.context.answer(MethodName.WorkList, () => new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []).toJson());
    await today.pressAsync(Required.of(note.querySelector("button")));
    await Wait.until(() => expect(today.rows()).toHaveLength(1));

    expect(today.element().querySelector(".note")).toBeNull();
  });

  it("shows the plan's step a teammate is at", async () => {
    today.reply("w1", "c1", "tester", 4, [new MessageDetail(0, DetailKind.Plan, "",
      new ReplyPlan([new PlanStep("Read it", PlanStepStatus.InProgress, "Reading it")], null).toJson(), SampleData.timestamp)]);
    today.works = new WorkList([TodayPart.work("m1", "Check the map", 4, "c1", "tester", ["w1"])], []);
    await today.openAsync();

    expect(today.texts()).toEqual(["Tester | Reading it | Trail notes | 4 min"]);
  });

  it.each(["900px", "400px"])("keeps every row's edges, times and buttons in place at %s wide, whatever the numbers and names", async width => {
    AppearanceFixture.apply();
    fill();
    today.ask("a3", "c1", "tester", long, 700);
    await today.openAsync(width);
    const page = Required.of(today.element().querySelector<HTMLElement>(".page"));
    const heading = Required.of(today.element().querySelector("h2")).getBoundingClientRect().left;
    const ends = today.rows().map(t => Math.round(Required.of(t.querySelector(".time")).getBoundingClientRect().right));
    const starts = today.rows().map(t => Required.of(t.querySelector("nol-avatar")).getBoundingClientRect().left);

    expect([new Set(ends).size, page.scrollWidth <= page.clientWidth]).toEqual([1, true]);
    for (const start of starts)
      AppearanceFixture.expectPixels(start, heading);
    for (const row of today.rows())
      expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
    const before = today.rows().map(t => Required.of(t.querySelector(".work")).getBoundingClientRect().width);
    today.clock.advance(100 * 60 * Resources.minuteMilliseconds);
    await today.settleAsync();
    for (const [index, row] of today.rows().entries())
      AppearanceFixture.expectPixels(Required.of(row.querySelector(".work")).getBoundingClientRect().width, Required.of(before[index]));
  });

  it.each(["900px", "400px"])("opens a request's card below its row without moving the row's words, at %s wide", async width => {
    AppearanceFixture.apply();
    fill();
    await today.openAsync(width);
    const row = today.row("Designer");
    const topOf = (part: string): number => Required.of(row.querySelector(part)).getBoundingClientRect().top;
    const parts = ["nol-avatar", ".name", ".nol-teamrun-today-open", ".chat", ".time"];
    const before = parts.map(t => topOf(t));

    await today.pressAsync(today.button(row, "Answer"));
    await today.settleAsync();

    expect(topOf("nol-teamrun-request-card")).toBeGreaterThan(Math.max(...before));
    for (const [index, part] of parts.entries())
      AppearanceFixture.expectPixels(topOf(part), Required.of(before[index]));
  });

  it("works by keyboard, in high contrast and for a screen reader, and names each button's request", async () => {
    fill();
    await today.openAsync();
    const allow = today.button(today.row("Builder"), "Allow once");
    const described = Required.of(allow.getAttribute("aria-describedby")).split(" ").map(t => document.getElementById(t)?.textContent);

    expect(described).toEqual(["Builder", "Runnpm test"]);
    expect(AccessibilityFixture.expectNamed(today.element())).toBeGreaterThan(0);
    expect([AccessibilityFixture.roleless(today.element()), AccessibilityFixture.unresolved(today.element()),
      AccessibilityFixture.stateless(today.element())]).toEqual([[], [], []]);
    expect(await AccessibilityFixture.expectKeyboardAsync(today.element())).toBeGreaterThan(0);
    expect(await AccessibilityFixture.expectVisibleForcedAsync(today.element())).toBeGreaterThan(0);
  });

  it("follows flags that come", async () => {
    await today.openAsync();
    SampleFlags.emitIn(today.context, "c3", today.flag("f1", "c3", "writer", "Look at this.", 0));
    await today.settleAsync();

    expect(today.texts()).toEqual(["Writer | Look at this. | Release notes | now"]);
  });

  const finish = (count: number): readonly Work[] => Array.from({ length: count }, (_, index) =>
    TodayPart.finished(`f${index + 1}`, `Piece ${index + 1}`, index + 1, "c1", "builder"));
  const clear = (): HTMLButtonElement => PartReads.buttonOf(today.element().querySelector(".nol-teamrun-today-clear"));
  const more = (): HTMLButtonElement | null => today.element().querySelector<HTMLButtonElement>(".nol-teamrun-today-more");

  it("lists finished work, the newest first, with who worked on it and how it ended, and folds what teammates started among themselves", async () => {
    today.works = new WorkList([], [TodayPart.finished("m1", "Add a distance field", 3, "c1", "tester", true, ["builder"]),
      TodayPart.finished("m2", "Read the tracks", 4, "c2", "builder", false),
      TodayPart.finished("m3", "Draw the map", 5, "c2", "builder", true, [], MessageStatus.Failed),
      TodayPart.finished("m4", "Turn the photos", 6, "c3", "builder", false), TodayPart.finished("m5", "Check the page", 7, "c4", "writer", false)]);
    await today.openAsync();

    expect([today.headings(), today.texts()]).toEqual([["Finished 4"], [
      "Tester, Builder | Add a distance field | Trail notes | 3 min",
      "Builder | 2 pieces of work | 2 chats | 4 min",
      "Builder | FailedDraw the map | Hut map | 5 min",
      "Writer | Check the page | German texts | 7 min"]]);
  });

  it("shows when finished work began while its end isn't known", async () => {
    today.works = new WorkList([], [TodayPart.work("m1", "Add a distance field", 11, "c1", "tester")]);
    await today.openAsync();

    expect(today.texts()).toEqual(["Tester | Add a distance field | Trail notes | 11 min"]);
  });

  it("opens the last answer of finished work, and keeps its tab with Ctrl+Enter", async () => {
    today.works = new WorkList([], finish(1));
    today.reply("last-f1", "c1", "builder", 1);
    await today.openAsync();
    const opener = Required.of(today.element().querySelector<HTMLElement>("nol-teamrun-today-finished .nol-teamrun-today-open"));
    await today.pressAsync(opener);
    opener.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
    await today.settleAsync();

    expect(today.context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([["c1", true], ["c1", false]]);
  });

  it.each([[8, null, 8], [17, "Show 9 more", 17]])("shows the newest 8 of %i, then all with the focus on the next", async (count, label, all) => {
    today.works = new WorkList([], finish(count));
    await today.openAsync();
    point("pointermove");
    expect([today.rows().length, today.headings(), more()?.textContent.trim() ?? null]).toEqual([8, [`Finished ${count}`], label]);

    const button = more();
    if (!Object.isNull(button)) {
      await today.pressAsync(button);
      expect(today.rows().at(8)?.contains(document.activeElement)).toBe(true);
    }

    expect([today.rows().length, more()]).toEqual([all, null]);
  });

  it("clears every finished piece at once under the pointer, also those it doesn't show, and gives the page the focus", async () => {
    today.works = new WorkList([], [...finish(10), TodayPart.finished("o1", "One", 20, "c2", "tester", false),
      TodayPart.finished("o2", "Two", 21, "c2", "tester", false)]);
    await today.openAsync();
    point("pointermove");
    await today.pressAsync(clear());
    await Wait.until(() => expect(today.rows()).toHaveLength(0));

    expect(today.context.allParametersOf(MethodName.WorkClear).map(t => WorkClearParams.fromJson(t).replyIds.length)).toEqual([12]);
    expect([today.headings(), today.element().textContent.trim(), document.activeElement]).toEqual([[], Resources.todayEmpty,
      today.element().querySelector(".page")]);
  });

  it("leaves the focus where the person put it while finished work was cleared", async () => {
    today.works = new WorkList([], finish(2));
    await today.openAsync();
    const elsewhere = document.createElement("button");
    today.element().after(elsewhere);
    onTestFinished(() => elsewhere.remove());
    clear().click();
    elsewhere.focus();
    await today.settleAsync();
    await Wait.until(() => expect(today.rows()).toHaveLength(0));

    expect(document.activeElement).toBe(elsewhere);
  });

  it("says when the finished work couldn't be cleared, and keeps it", async () => {
    today.works = new WorkList([], finish(2));
    await today.openAsync();
    today.context.fail(MethodName.WorkClear, "The engine is busy.");
    const report = vi.spyOn(ChatStoreService.of(today.context), "reportFailure").mockReturnValue();
    await today.pressAsync(clear());

    expect([report.mock.calls.map(t => t[2]), today.rows().length]).toEqual([[Resources.todayNotCleared], 2]);
  });

  it("holds a finished row that goes in its place under the pointer", async () => {
    today.works = new WorkList([], finish(3));
    await today.openAsync();
    const top = Required.of(today.rows()[2]).getBoundingClientRect().top;
    point("pointermove");
    await today.changeWorksAsync(new WorkList([], finish(3).slice(1)));
    expect([today.rows().map(t => t.inert), Required.of(today.rows()[2]).getBoundingClientRect().top, today.headings()])
      .toEqual([[true, false, false], top, ["Finished 2"]]);
    point("pointerleave");
    await today.settleAsync();

    expect(today.rows()).toHaveLength(2);
  });

  it.each(["900px", "400px"])("lines Clear up with the times and Show more with the names, at %s wide", async width => {
    AppearanceFixture.apply();
    today.works = new WorkList([], finish(12));
    await today.openAsync(width);
    const edgesOf = (button: Element): DOMRect => Required.of(button.querySelector(".nol-button-label")).getBoundingClientRect();
    const row = Required.of(today.rows()[0]);

    AppearanceFixture.expectPixels(edgesOf(clear()).right, Required.of(row.querySelector(".time")).getBoundingClientRect().right);
    AppearanceFixture.expectPixels(edgesOf(Required.of(more())).left, Required.of(row.querySelector(".name")).getBoundingClientRect().left);
  });

  it("works by keyboard, in high contrast and for a screen reader with finished work", async () => {
    today.works = new WorkList([], finish(12));
    await today.openAsync();

    expect(AccessibilityFixture.expectNamed(today.element())).toBeGreaterThan(0);
    expect([AccessibilityFixture.roleless(today.element()), AccessibilityFixture.unresolved(today.element()),
      AccessibilityFixture.stateless(today.element())]).toEqual([[], [], []]);
    expect(await AccessibilityFixture.expectKeyboardAsync(today.element())).toBeGreaterThan(0);
    expect(await AccessibilityFixture.expectVisibleForcedAsync(today.element())).toBeGreaterThan(0);
  });

  it("counts the chats of a teammate at work in several", async () => {
    today.works = new WorkList([TodayPart.work("m1", "One", 4, "c1", "builder", [], [], false),
      TodayPart.work("m2", "Two", 6, "c2", "builder", [], [], false)], []);
    await today.openAsync();

    expect(today.texts()).toEqual([`Builder | 2 pieces of work | ${Resources.formatChatCount(2)} | 4 min`]);
  });

  it("keeps the tab of a flag's chat opened with a double-click", async () => {
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();
    await today.pressAsync(Required.of(today.row("Writer").querySelector<HTMLElement>(".nol-teamrun-today-open")));
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 }));
    await today.settleAsync();

    expect(today.context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([["c3", true], ["c3", false]]);
  });

  it("shows a request of a teammate that is gone, and opens its chat from the row's words", async () => {
    today.ask("a1", "c1", "gone", "npm test", 2);
    await today.openAsync();
    const row = today.row(Resources.wakeTeammateName);
    Required.of(row.querySelector(".chat")?.firstChild).dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await today.settleAsync();

    expect([today.buttons(row), opened()]).toEqual([["Allow once", "Deny"], ["c1"]]);
  });
});
