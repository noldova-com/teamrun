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
  ApprovalDecideParams, ApprovalKind, ApprovalQuestion, Chat, Department, DetailKind, EventName, MessageDetail, MessageStatus, MethodName, Organization,
  OrganizationChat, OrganizationParent, PersonFlagIdParams, PlanStep,
  PlanStepStatus,
  QuestionOption,
  ReplyPlan, TeammateLastReply, TeammatePlacement, type Work, WorkClearParams, WorkList
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { MessageFocus } from "../../../../src/app/models/message-focus";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { NeedsYouService } from "../../../../src/app/services/needs-you.service";
import { PersonFlagStoreService } from "../../../../src/app/services/person-flag-store.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { HoverTooltip } from "../../../fixtures/hover-tooltip.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { TodayMove } from "../../../fixtures/today-move.fixture";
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
    today.lastReplies = [new TeammateLastReply("translator", "c4", "m9", "Done.", TodayPart.ago(26), "a2")];
    today.reply("m9", "c4", "translator", 26, [], MessageStatus.Completed);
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
      "Builder | Run npm test | Trail notes | 2 min",
      `Designer | ${unit.text} | Hut map | 14 min`,
      "Translator | Signed out of “Texts” | German texts | 26 min",
      "Writer | The release notes need your look before Friday. | Release notes | 1 h",
      "Tester, Builder | Add a distance field to each trail note | Trail notes | 11 min"]]);
    expect(today.rows().map(t => today.buttons(t))).toEqual([["Allow once", "Deny"], ["Answer"], ["Sign in"], ["Answer", "Done"], []]);
    expect(NeedsYouService.of(today.context).count()).toBe(4);
  });

  it("marks Today in the Explorer while its page is the active document, and gives the mark up once another tab hides it or it closes", async () => {
    await today.openAsync();
    const store = ChatStoreService.of(today.context);
    const marks = [store.isTodayMarked()];

    await today.concealAsync();
    marks.push(store.isTodayMarked());
    await today.revealAsync();
    marks.push(store.isTodayMarked());
    today.close();

    expect([...marks, store.isTodayMarked()]).toEqual([true, false, true, false]);
  });

  it("takes the mark back from a chat that was being opened when the person returns to Today before that chat is there", async () => {
    await today.openAsync();
    const store = ChatStoreService.of(today.context);
    const marked = (): readonly (string | boolean | null)[] => [store.isTodayMarked(), store.markedConversationId()];

    store.conversationOpening("c2");
    const marks = [marked()];
    await today.concealAsync();
    marks.push(marked());
    await today.revealAsync();

    expect([...marks, marked()]).toEqual([[false, "c2"], [false, "c2"], [true, null]]);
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
    await Wait.until(() => expect(store.focus()).toEqual(new MessageFocus("c4", "m9", 4)));
    await today.pressAsync(Required.of(today.row("Tester").querySelector<HTMLElement>(".nol-teamrun-today-open")));
    await Wait.until(() => expect(store.focus()).toEqual(new MessageFocus("c1", "w1", 4)));

    expect(opened()).toEqual(["c1", "c3", "c4", "c1"]);
  });

  it.each([["Builder", "c1", "r-a1", 4], ["Writer", "c3", "m-f1", 2], ["Translator", "c4", "m9", 4], ["Tester", "c1", "w1", 4]])(
    "opens the row of %s at its message with Ctrl+Enter and keeps the tab", async (name, chat, message, sequence) => {
      fill();
      await today.openAsync();
      const store = ChatStoreService.of(today.context);
      Required.of(today.row(name).querySelector(".nol-teamrun-today-open"))
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
      await Wait.until(() => expect(store.focus()).toEqual(new MessageFocus(chat, message, sequence)));

      expect(today.context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([[chat, false]]);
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

  it.each([400, 480, 900].flatMap(width => TodayMove.all.map(move => ({ width, move, name: move.name }))))(
    "keeps the rows in their places under the pointer when $name, at $width px", async ({ width, move }) => {
      today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []);
      move.start(today);
      await today.openAsync(`${String(width)}px`);
      await move.prepareAsync(today);
      const top = today.row("Tester").getBoundingClientRect().top;

      point("pointermove");
      await move.changeAsync(today);
      expect(today.row("Tester").getBoundingClientRect().top).toBe(top);
      point("pointerleave");
      await today.settleAsync();

      expect(today.row("Tester").getBoundingClientRect().top).not.toBe(top);
    });

  it("shows the first row under the pointer of an empty page", async () => {
    await today.openAsync();
    point("pointermove");
    SampleFlags.emitIn(today.context, "c3", today.flag("f1", "c3", "writer", "Look at this.", 0));
    await today.needsAsync(1);

    expect(today.rows()).toHaveLength(1);
  });

  it("offers nothing on a gone row, and keeps the room of its buttons below its words", async () => {
    today.flag("f1", "c3", "writer", "The release notes need your look before Friday, and the hut map needs its new names.", 65);
    await today.openAsync("400px");
    const done = today.button(today.row("Writer"), "Done");
    const words = Required.of(today.row("Writer").querySelector(".nol-teamrun-today-open"));
    const height = today.row("Writer").offsetHeight;
    expect(done.checkVisibility({ visibilityProperty: true })).toBe(true);
    expect(done.getBoundingClientRect().top).toBeGreaterThanOrEqual(words.getBoundingClientRect().bottom);
    point("pointermove");
    SampleFlags.emitIn(today.context, "c3");
    await today.needsAsync(0);

    expect([today.row("Writer").inert, today.row("Writer").offsetHeight, done.checkVisibility({ visibilityProperty: true })]).toEqual([true, height, false]);
  });

  it("takes the note away at once under the pointer when asked to read the work again", async () => {
    today.context.fail(MethodName.WorkList, "The engine is busy.");
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();
    point("pointermove");
    today.context.answer(MethodName.WorkList, () => new WorkList([], []).toJson());
    await today.pressAsync(Required.of(today.element().querySelector<HTMLElement>(".note button")));

    await Wait.until(() => expect(today.element().querySelector(".note")).toBeNull());
  });

  it("keeps a new row waiting while the only row, already gone, holds its place, also as the pointer moves on", async () => {
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();
    const top = today.row("Writer").getBoundingClientRect().top;
    point("pointermove");
    SampleFlags.emitIn(today.context, "c3");
    await today.needsAsync(0);
    point("pointermove");
    await today.arriveAsync(today.ask("a1", "c1", "builder", "npm test", 0));
    expect([today.rows().length, today.row("Writer").inert, today.row("Writer").getBoundingClientRect().top]).toEqual([1, true, top]);
    point("pointerleave");
    await today.settleAsync();

    expect(today.texts()).toEqual(["Builder | Run npm test | Trail notes | now"]);
  });

  it("opens the chat a row named when the pointer came, though the teammate's newest piece has changed", async () => {
    const pieces = [["m1", "c2", 1], ["m2", "c1", 4], ["m3", "c3", 9]] as const;
    const works = pieces.map(([id, chat, minutes]) => TodayPart.work(id, id, minutes, chat, "builder", [], [], false));
    today.works = new WorkList(works, []);
    await today.openAsync();
    point("pointermove");
    await today.changeWorksAsync(new WorkList(works.slice(1), []));
    await today.pressAsync(Required.of(today.row("Builder").querySelector<HTMLElement>(".nol-teamrun-today-open")));
    expect([today.texts()[0]?.split(" | ")[1], opened()]).toEqual(["3 pieces of work", ["c2"]]);
    point("pointerleave");
    await today.settleAsync();

    expect(today.texts()[0]?.split(" | ")[1]).toBe("2 pieces of work");
  });

  it("scrolls no row under the pointer when the last flag in view ends, and keeps the focus in view, also once the pointer leaves", async () => {
    for (let index = 0; index < 60; index++)
      today.flag(`f${String(index)}`, "c3", "writer", `Look at page ${String(index)}.`, 90 - index);
    await today.openAsync();
    const view = today.element();
    const inView = (row: Element): boolean => row.getBoundingClientRect().bottom <= view.getBoundingClientRect().bottom
      && row.getBoundingClientRect().top >= view.getBoundingClientRect().top;
    view.scrollTop = 100;
    const lowest = Required.of(today.rows().filter(t => inView(t)).at(-1)).getBoundingClientRect().bottom;
    view.scrollTop -= Math.ceil(view.getBoundingClientRect().bottom - lowest) - 1;
    const seen = today.rows().filter(t => inView(t));
    const last = Required.of(seen.at(-1));
    const tops = (): readonly number[] => seen.map(t => t.getBoundingClientRect().top);
    const [before, scrolled] = [tops(), view.scrollTop];
    expect(today.rows().indexOf(last)).toBeLessThan(59);
    point("pointermove");
    await today.pressAsync(today.button(last, "Done"));
    await Wait.until(() => expect(last.inert).toBe(true));
    await today.settleAsync();
    const focused = Required.of(document.activeElement);
    expect([tops(), view.scrollTop, seen.some(t => t !== last && t.contains(focused)), inView(focused)]).toEqual([before, scrolled, true, true]);
    point("pointerleave");
    await today.settleAsync();

    expect([document.activeElement === focused, inView(focused)]).toEqual([true, true]);
  });

  describe.each<[string, () => HTMLElement | null]>([
    ["a row's words", (): HTMLElement | null => today.row("Writer").querySelector(Resources.todayOpenSelector)],
    ["Answer", (): HTMLElement => today.button(today.row("Writer"), "Answer")],
    ["Done", (): HTMLElement => today.button(today.row("Writer"), "Done")],
    ["a button of an open card", (): HTMLElement | null => today.row("Builder").querySelector(".nol-teamrun-today-card button")]
  ])("with the focus on %s at the bottom of the view", (_, find) => {
    let control: HTMLElement;
    const below = (): number => control.getBoundingClientRect().bottom - today.element().getBoundingClientRect().bottom;

    beforeEach(async () => {
      today.ask("a0", "c1", "builder", long, 5);
      today.flag("f1", "c3", "writer", "Look at this.", 65);
      await today.openAsync();
      await today.pressAsync(today.button(today.row("Builder"), "Review"));
      control = Required.of(find());
      control.focus();
      today.element().scrollTop = 0;
      today.element().style.height = `${String(Math.ceil(below() + today.element().clientHeight) + 1)}px`;
      point("pointermove");
      for (const id of ["a1", "a2", "a3"])
        await today.arriveAsync(today.ask(id, "c2", "designer", `npm run ${id}`, 0));
      expect([below() <= 0, today.rows().length]).toEqual([true, 2]);
    });

    it("brings it back into view when the rows that waited come above it", async () => {
      point("pointerleave");
      await today.settleAsync();

      expect([today.rows().length, document.activeElement === control, below() <= 0.5]).toEqual([5, true, true]);
    });

    it("scrolls nothing once the focus went elsewhere", async () => {
      point("pointerleave");
      control.blur();
      await today.settleAsync();

      expect([today.rows().length, today.element().scrollTop]).toEqual([5, 0]);
    });
  });

  it("gives the page the focus without a scroll when no other row is in view", async () => {
    today.flag("f1", "c3", "writer", "Look at this.", 65);
    await today.openAsync();
    point("pointermove");
    await today.pressAsync(today.button(today.row("Writer"), "Done"));
    await Wait.until(() => expect(document.activeElement).toBe(today.element().querySelector(".page")));

    expect(today.row("Writer").inert).toBe(true);
  });

  it("keeps the focus on a request's buttons when its card closes and when a narrow page offers Review instead of Allow", async () => {
    today.ask("a1", "c1", "builder", long, 2);
    today.ask("a2", "c2", "designer", "node scripts/move-notes.ts --photos --into hut-map/2026", 3);
    await today.openAsync();
    await today.pressAsync(today.button(today.row("Builder"), "Review"));
    await today.pressAsync(today.button(today.row("Builder"), Resources.showLessLabel));
    expect(document.activeElement).toBe(today.button(today.row("Builder"), "Review"));

    today.button(today.row("Designer"), "Allow once").focus();
    today.element().style.width = "320px";
    await Wait.until(() => expect(today.buttons(today.row("Designer"))).toEqual(["Review", "Deny"]));
    await Wait.until(() => expect(document.activeElement).toBe(today.button(today.row("Designer"), "Review")));
  });

  it("describes the buttons of equal requests and equal flags by their chats", async () => {
    for (const [index, chat] of ["c1", "c2"].entries()) {
      today.ask(`a${chat}`, chat, "builder", "npm test", 2 + index);
      today.flag(`f${chat}`, chat, "writer", "Look at this.", 60 + index);
    }
    await today.openAsync();
    const described = today.rows().flatMap(t => [...t.querySelectorAll(".actions button")]).map(t =>
      Required.of(t.getAttribute("aria-describedby")).split(" ").map(u => document.getElementById(u)?.textContent).join(" | "));

    expect(described).toEqual([
      ...["Trail notes", "Trail notes", "Hut map", "Hut map"].map(t => `Builder | Run npm test | ${t}`),
      ...["Trail notes", "Trail notes", "Hut map", "Hut map"].map(t => `Writer | Look at this. | ${t}`)
    ]);
  });

  it("shows a Codex command without the words before it, and allows it when all of it fits", async () => {
    today.ask("a1", "c1", "builder", "Run command: npm install leaflet", 2, ApprovalKind.Command, { command: "npm install leaflet", cwd: "/w/notes" });
    await today.openAsync("480px");

    expect([today.texts()[0]?.split(" | ")[1], today.buttons(today.row("Builder"))])
      .toEqual([`Run npm install leaflet ${Resources.answerLineFolderGlyph}${Resources.formatAnsweredFolder("/w/notes")}`, ["Allow once", "Deny"]]);
  });

  it.each([
    ["another program's", "Run command: npm test", { toolCall: { rawInput: { command: "Run command: npm test" } } }, "execute", true,
      "Run command: npm test"],
    ["a long Codex one, taken from the request", `Run command: Run command: npm${Resources.ellipsis}`, { command: "Run command: npm test", cwd: "/w" },
      Resources.approvalCodexCommandKind, false, "Run command: npm test"],
    ["a Codex one in two lines that ends in an ellipsis", `Run command: Run command: npm\ntest${Resources.ellipsis}`,
      { command: `Run command: npm\ntest${Resources.ellipsis}`, cwd: "/w" }, Resources.approvalCodexCommandKind, true,
      `Run command: npm${Resources.answerLineBreakText}test${Resources.ellipsis}`],
    ["a short Codex one that ends in an ellipsis", `Run command: echo wait${Resources.ellipsis}`, { command: `echo wait${Resources.ellipsis}`, cwd: "/w" },
      Resources.approvalCodexCommandKind, true, `echo wait${Resources.ellipsis}`]
  ])("shows the command's own words, and no others: %s", async (_, summary, payload, nativeKind, isWhole, shown) => {
    today.ask("a1", "c1", "builder", summary, 2, ApprovalKind.Command, payload, [], nativeKind, isWhole);
    await today.openAsync();

    expect(today.row("Builder").querySelector(".words")?.textContent).toBe(shown);
  });

  it("names the organization of a teammate's work in each, with the whole place as the tooltip, and keeps a title the person chose", async () => {
    const chatOf = (id: string, organizationId: string): Chat => new Chat(id, null, "Organization · Builder", SampleData.timestamp, SampleData.timestamp,
      false, null, null, false, null, false, [], false, false, null, new OrganizationChat(organizationId, "builder"));
    const organizationOf = (id: string, name: string): Organization => new Organization(id, name, null, 0, SampleData.timestamp, SampleData.timestamp,
      [SampleData.departmentType], [new Department("d1", "Maps", "department", OrganizationParent.person, null, 0, SampleData.timestamp, SampleData.timestamp)],
      [new TeammatePlacement("builder", OrganizationParent.department("d1"), 0)]);
    today.organize([organizationOf("app", "Trail app"), organizationOf("site", "Trail site"), organizationOf("shop", "Trail shop")],
      [chatOf("o1", "app"), chatOf("o2", "site"), chatOf("o3", "shop").withChosenTitle("Spring sale", SampleData.timestamp)]);
    today.flag("f1", "o1", "builder", "Look at this.", 65);
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "o1", "builder"), TodayPart.work("m2", "Draw the map", 5, "o2", "builder"),
      TodayPart.work("m3", "Draw the map", 6, "c1", "builder"), TodayPart.work("m4", "Draw the map", 7, "o3", "builder")], []);
    await today.openAsync();
    await Wait.until(() => expect(today.texts().map(t => t.split(" | ")[2])).toEqual(["Trail app", "Trail app", "Trail site", "Trail notes", "Spring sale"]));
    const chat = Required.of(today.rows()[2]?.querySelector<HTMLElement>(".chat"));

    expect(await HoverTooltip.readAsync(chat)).toBe("Organization · Trail site · Maps · Builder");
  });

  it("reads and follows the work, and lets the time go on, only while the page shows", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []);
    await today.openAsync();
    expect(today.clock.intervals).toContain(Resources.minuteMilliseconds);
    today.clock.advance(Resources.minuteMilliseconds);
    await today.settleAsync();
    expect(today.texts()).toEqual(["Tester | Draw the map | Trail notes | 5 min"]);

    await today.concealAsync();
    const reads = today.context.count(MethodName.WorkList);
    today.context.emit(EventName.WorksChanged, null);
    await today.settleAsync();
    expect([today.context.count(MethodName.WorkList) - reads, today.clock.intervals.includes(Resources.minuteMilliseconds)]).toEqual([0, false]);
    await today.revealAsync();

    expect(today.context.count(MethodName.WorkList) - reads).toBe(1);
  });

  it("gives up only the mark while it stays visible beside the active tab, and takes it back once it is the active one", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []);
    await today.openAsync();
    const store = ChatStoreService.of(today.context);

    today.active.set(false);
    await today.settleAsync();
    expect(store.isTodayMarked()).toBe(false);
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester"), TodayPart.work("m2", "Fold the map", 7, "c2", "builder")], []);
    today.context.emit(EventName.WorksChanged, null);
    await Wait.until(() => expect(today.texts()).toEqual(["Tester | Draw the map | Trail notes | 4 min", "Builder | Fold the map | Hut map | 7 min"]));
    today.clock.advance(Resources.minuteMilliseconds);
    await today.settleAsync();
    expect(today.texts()).toEqual(["Tester | Draw the map | Trail notes | 5 min", "Builder | Fold the map | Hut map | 8 min"]);
    today.active.set(true);
    await today.settleAsync();

    expect(store.isTodayMarked()).toBe(true);
  });

  it("stops reading the work and its clock when it closes in view", async () => {
    today.works = new WorkList([TodayPart.work("m1", "Draw the map", 4, "c1", "tester")], []);
    await today.openAsync();
    const before = today.clock.intervals.includes(Resources.minuteMilliseconds);

    today.close();
    const reads = today.context.count(MethodName.WorkList);
    today.context.emit(EventName.WorksChanged, null);

    expect([before, today.clock.intervals.includes(Resources.minuteMilliseconds), today.context.count(MethodName.WorkList) - reads]).toEqual([true, false, 0]);
  });

  it("leaves out work that came to wait for the person while the page was closed", async () => {
    today.reply("r-a1", "c1", "builder", 2);
    today.reply("w1", "c1", "tester", 3);
    today.works = new WorkList([TodayPart.work("m1", "Two replies", 5, "c1", "builder", ["r-a1", "w1"])], []);
    await today.openAsync();
    expect(today.headings()).toEqual(["Working now 1"]);
    await today.concealAsync();
    await today.arriveAsync(today.ask("a1", "c1", "builder", "npm test", 2));
    today.endReply("w1");
    today.works = new WorkList([TodayPart.work("m1", "Two replies", 5, "c1", "builder", ["r-a1"])], []);
    await today.revealAsync();

    expect(today.headings()).toEqual(["Needs you 1"]);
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

    expect(described).toEqual(["Builder", "Run npm test", "Trail notes"]);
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
      "Builder | Failed Draw the map | Hut map | 5 min",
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

  it("keeps work that finished while the pointer held the list, which the person hasn't seen, when they clear it", async () => {
    today.works = new WorkList([], finish(2));
    await today.openAsync();
    point("pointermove");
    today.works = new WorkList([], [TodayPart.finished("n1", "Just now", 0, "c2", "tester"), ...finish(2)]);
    today.context.emit(EventName.WorksChanged, null);
    await today.settleAsync();
    const held = today.rows().length;
    await today.pressAsync(clear());
    await Wait.until(() => expect(today.texts()).toEqual(["Tester | Just now | Hut map | now"]));

    expect([held, today.context.allParametersOf(MethodName.WorkClear).map(t => WorkClearParams.fromJson(t).replyIds)]).toEqual([2, [["last-f1", "last-f2"]]]);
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

  it.each<[string, (pieces: readonly Work[]) => WorkList]>([
    ["finished", t => new WorkList([], t.map(u => TodayPart.finished(u.id, u.text, 5, u.chatId, "builder", false)))],
    ["working", t => new WorkList(t, [])]
  ])("keeps a teammate's %s row open to a click under the pointer as pieces join and leave it", async (_, listOf) => {
    const pieces = ["c1", "c2"].map((chat, index) => TodayPart.work(`n${index + 1}`, `n${index + 1}`, 5, chat, "builder", [], [], false));
    today.works = listOf(pieces.slice(0, 1));
    await today.openAsync();
    for (const [shown, next, text] of [[1, 2, "n1"], [2, 1, "2 pieces of work"]] as const) {
      point("pointermove");
      await today.changeWorksAsync(listOf(pieces.slice(0, next)));
      expect([shown, today.rows().map(t => t.inert), today.texts()[0]?.split(" | ")[1]]).toEqual([shown, [false], text]);
      point("pointerleave");
      await today.settleAsync();
    }

    expect(today.texts().map(t => t.split(" | ")[1])).toEqual(["n1"]);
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
