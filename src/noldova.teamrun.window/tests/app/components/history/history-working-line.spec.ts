/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandMoveParams, DetailKind, EventName, MessageDetail, MessageStatus, MethodName, ProviderKind } from "@noldova/teamrun.protocol";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { GroupStateCase } from "../../../fixtures/group-state-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { NewestReplyCase } from "../../../fixtures/newest-reply-case.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { StepsOpenCase } from "../../../fixtures/steps-open-case.fixture";
import { TextShownCase } from "../../../fixtures/text-shown-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { GroupActivityService } from "../../../../src/app/services/group-activity.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's line of a group of replies", () => {
  const { Completed: ended, Pending: waiting, Running: running } = MessageStatus;
  const states: ReadonlyMap<string, readonly MessageStatus[]> = new Map([
    ["one running reply", [running]], ["one ended reply", [ended]], ["two, the first running", [running, waiting]],
    ["two, the last running", [ended, running]], ["two, the first running and the later ended", [running, ended]], ["two ended", [ended, ended]],
    ["five, the first running", [running, waiting, waiting, waiting, waiting]], ["five, the last running", [ended, ended, ended, ended, running]],
    ["five, the first running and the later ended", [running, ended, ended, ended, ended]],
    ["five, the first and third running and the second ended", [running, ended, running, waiting, waiting]], ["five ended", [ended, ended, ended, ended, ended]]
  ]);
  const background: ReadonlyMap<string, readonly (readonly MessageDetail[])[]> = new Map([["no background replies", []],
    ["quiet background replies", [WorkingGroup.quiet]], ["empty background replies", [[WorkingGroup.woke]]],
    ["quiet and empty background replies", [WorkingGroup.quiet, [WorkingGroup.woke]]]]);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).own("Build it.", 0);
  });

  afterEach(() => feed.release());

  describe.each([new TextShownCase("every step folded", false), new TextShownCase("only the last text shown", true)])("with $name", ({ isLastTextOnly }) => {
    it.each([...states.keys()].flatMap(state => [...background.keys()].map(between => new GroupStateCase(state, between))))(
      "has one line for $state, with $between between, at the group's end while one runs and on the newest reply once all ended",
      async ({ state, between }) => {
        const statuses = Required.of(states.get(state));
        const group = new WorkingGroup(feed.set(Resources.showLastTextOnlySetting, isLastTextOnly), statuses, Required.of(background.get(between)));
        await group.openAsync();
        const isRunning = statuses.includes(running);
        const endedCount = statuses.filter(t => t === ended).length;
        const worked = Resources.formatDuration((endedCount + group.hiddenCount) * 1_000);
        const bottoms = group.textBottoms();
        const isAboveText = !isRunning && isLastTextOnly;
        const top = group.topOf(WorkingGroup.line);

        expect(feed.all(WorkingGroup.line).map(t => t.textContent.trim()))
          .toEqual([isRunning ? Resources.formatWorkingFor(worked) : Resources.formatWorkedFor(worked)]);
        expect(group.ownersOf(WorkingGroup.line)).toEqual([group.rows.at(-1)]);
        expect([".activity-dot", ".cancel", ".activity-step"].map(t => feed.all(t).length)).toEqual(isRunning ? [1, 1, 1] : [0, 0, 0]);
        expect(group.ownersOf(".cancel")).toEqual(isRunning ? [group.rows.at(-1)] : []);
        expect(bottoms).toHaveLength(endedCount);
        (isAboveText ? bottoms.slice(0, -1) : bottoms).forEach(t => expect(top).toBeGreaterThanOrEqual(t - 0.5));
        if (isAboveText)
          expect(top).toBeLessThan(group.topOf(".nol-markdown-view"));
      });
  });

  describe("with only the last text shown", () => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, true));

    it.each([new StepsOpenCase("closed", false), new StepsOpenCase("open", true)])(
      "keeps the line, its focus and the steps under it in place under the earlier text as the newest reply writes and ends, with the steps $name",
      async ({ isOpen }) => {
        const group = new WorkingGroup(feed, [ended, ended, ended, ended, running]);
        await group.openAsync();
        const toggle = Required.of(feed.all(".activity-toggle")[0]);
        if (isOpen)
          await feed.clickAsync(".activity-toggle");
        toggle.focus();
        const gaps = [group.topOf(WorkingGroup.line) - Required.of(group.textBottoms()[3])];
        const said = SampleData.detail(2, DetailKind.Text, "Part 4 is done.");
        for (const status of [running, ended]) {
          await feed.putAsync(5, "m1", [WorkingGroup.woke, WorkingGroup.tested, said], status, 0);
          gaps.push(group.topOf(WorkingGroup.line) - Required.of(group.textBottoms()[3]));
        }

        gaps.forEach(t => expect(Math.abs(t - Required.of(gaps[0]))).toBeLessThan(0.5));
        expect(document.activeElement).toBe(toggle);
        expect(toggle.getAttribute("aria-expanded")).toBe(String(isOpen));
        expect(group.ownersOf("nol-teamrun-activity-block")).toEqual(isOpen ? group.rows : []);
      });

    it.each([new NewestReplyCase("ended", ended), new NewestReplyCase("running", running)])(
      "opens every reply's steps from the line, the newest one's right under it, and moves the line by nothing, with the newest $name",
      async ({ status: newest }) => {
        for (let minute = 0; minute < 8; minute++)
          feed.reply("A long answer. ".repeat(60), 0).own("Go.", 0);
        const group = new WorkingGroup(feed, [ended, ended, ended, ended, newest], [], 17);
        await feed.openAsync();
        await feed.scrollToEndAsync();
        const parts = [new WatchedPart("line", () => feed.all(WorkingGroup.line).at(-1))];
        const opened = await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync(".activity-toggle"));
        const owners = new Set(group.ownersOf("nol-teamrun-activity-block, .activity-step"));
        const steps = feed.all("[data-message-id=m21] nol-teamrun-activity-block, [data-message-id=m21] .activity-step");
        const gap = Required.of(steps[0]).getBoundingClientRect().top - Required.of(feed.all(".activity-line").at(-1)).getBoundingClientRect().bottom;
        const closed = await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync(".activity-toggle"));

        expect([opened, closed]).toEqual([["line 0 px"], ["line 0 px"]]);
        expect([...owners]).toEqual(group.rows);
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(20);
        expect(feed.all("nol-teamrun-activity-block")).toEqual([]);
      });

    it.each([new StepsOpenCase("closed, at the end", false), new StepsOpenCase("open, at the end", true),
      new StepsOpenCase("closed, reading the answer", false, -200), new StepsOpenCase("open, reading the answer", true, -200)])(
      "keeps the line under the newest reply's long answer as the earlier reply ends last, with the steps $name", async ({ isOpen, distance }) => {
        const group = new WorkingGroup(feed, [running, running]);
        const answer = [WorkingGroup.woke, WorkingGroup.tested, SampleData.detail(2, DetailKind.Text, "The code is clean.\n\nNothing else to do.\n\n".repeat(16))];
        await group.openAsync();
        if (isOpen)
          await feed.clickAsync(".activity-toggle");
        await feed.putAsync(2, "m1", answer, ended, 0);
        await Wait.until(() => expect(feed.all("[data-message-id=m2] .nol-markdown-view")).toHaveLength(1), MarkdownWait.coldImport);
        await feed.scrollToEndAsync();
        if (distance < 0)
          await feed.scrollByAsync(distance);
        const gaps = [group.topOf(WorkingGroup.line) - Required.of(group.textBottoms().at(-1))];
        const parts = [new WatchedPart("line", () => feed.all(WorkingGroup.line).at(-1)),
          new WatchedPart("answer", () => feed.all("[data-message-id=m2] .nol-markdown-view")[0])];
        const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(1, "m0", WorkingGroup.answered(1), ended, 0));
        gaps.push(group.topOf(WorkingGroup.line) - Required.of(group.textBottoms().at(-1)));

        gaps.forEach(t => expect(t).toBeGreaterThanOrEqual(-0.5));
        expect(Math.abs(Required.of(gaps[1]) - Required.of(gaps[0]))).toBeLessThan(0.5);
        if (distance < 0)
          expect(shifts).toEqual(["line 0 px", "answer 0 px"]);
        expect(group.ownersOf(WorkingGroup.line)).toEqual(["m2"]);
        expect(feed.all(".activity-dot")).toEqual([]);
      });

    it("shows, opens and moves the newest command while two replies run, and closes it as a newer one takes its place", async () => {
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => feed.messageAt(2).toJson());
      feed.put(1, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 0).put(2, "m1", WorkingGroup.runningCommand("Check the style"), running, 0);
      await feed.openAsync();
      feed.context.emit(EventName.ProviderKindsChanged, null);
      await Wait.until(() => expect(feed.all(".step-move-live")).toHaveLength(1));
      const titles = feed.shownTexts(".activity-step-title");
      await feed.clickAsync(".step-move-live");
      await feed.clickAsync(".step-live-toggle");
      const cards = [feed.shownTexts(".live-step-card .nol-tool-call-title")];
      await feed.putAsync(3, "m1", WorkingGroup.runningCommand("Build the app"), running, 0);
      await Wait.until(() => expect(feed.shownTexts(".activity-step-title")).toEqual(["Build the app"]));
      cards.push(feed.shownTexts(".live-step-card .nol-tool-call-title"));

      expect(titles).toEqual(["Check the style"]);
      expect(cards).toEqual([["Check the style"], []]);
      expect(feed.context.parametersOf(MethodName.MessageCommandMove)).toEqual(new CommandMoveParams("m2", 1).toJson());
    });

    it("moves a newer reply's command while an earlier reply's move of a step with the same number is still pending", async () => {
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      const moved = new DeferredResponse();
      feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => moved.promise);
      feed.put(1, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 0).put(2, "m1", WorkingGroup.runningCommand("Check the style"), running, 0);
      await feed.openAsync();
      feed.context.emit(EventName.ProviderKindsChanged, null);
      await Wait.until(() => expect(feed.all(".step-move-live")).toHaveLength(1));
      await feed.clickAsync(".step-move-live");
      const pending = Required.of(feed.all(".step-move-live")[0]).getAttribute("aria-disabled");
      await feed.putAsync(3, "m1", WorkingGroup.runningCommand("Build the app"), running, 0);
      await Wait.until(() => expect(feed.shownTexts(".activity-step-title")).toEqual(["Build the app"]));
      const newer = Required.of(feed.all(".step-move-live")[0]).getAttribute("aria-disabled");
      await feed.clickAsync(".step-move-live");
      const moves = [feed.context.count(MethodName.MessageCommandMove), feed.context.parametersOf(MethodName.MessageCommandMove)];
      moved.resolve(feed.messageAt(2).toJson());

      expect([pending, newer]).toEqual(["true", null]);
      expect(moves).toEqual([2, new CommandMoveParams("m3", 1).toJson()]);
    });

    it("keeps no shared choice for replies on their own as they scroll by", async () => {
      const shared = vi.spyOn(GroupActivityService.prototype, "of");
      try {
        for (let minute = 0; minute < 12; minute++)
          feed.replyWithStep("A long answer. ".repeat(60), 0).own("Go.", 0);
        await feed.openAsync();
        for (let page = 0; page < 6; page++)
          await feed.scrollByAsync(-500);

        expect(shared).not.toHaveBeenCalled();
      }
      finally {
        shared.mockRestore();
      }
    });

    it("keeps the steps open, and closed again, once the chat is left and shown again, when the group's first reply has scrolled out of the list", async () => {
      const long = [WorkingGroup.woke, WorkingGroup.tested, SampleData.detail(2, DetailKind.Text, "The code is clean.\n\nNothing else to do.\n\n".repeat(60))];
      feed.put(1, "m0", long, ended, 0).put(2, "m1", long, ended, 0).put(3, "m1", WorkingGroup.answered(3), ended, 0);
      await feed.openAsync();
      const seen: string[] = [];
      for (let round = 0; round < 2; round++) {
        await feed.scrollToEndAsync();
        await Wait.until(() => expect(feed.messageIds()).not.toContain("m1"));
        await feed.clickAsync(".activity-toggle");
        await feed.reopenAsync();
        await feed.scrollToEndAsync();
        seen.push(...feed.all(".activity-toggle").map(t => `${t.getAttribute("aria-expanded")}`));
      }

      expect(seen).toEqual(["true", "false"]);
    });

    it("keeps the steps open as the next reply joins, starts and ends, with the line on it", async () => {
      const group = new WorkingGroup(feed, [ended, ended]);
      await group.openAsync();
      await feed.clickAsync(".activity-toggle");
      const seen: string[] = [];
      for (const details of [[WorkingGroup.woke], [WorkingGroup.woke, WorkingGroup.testing], WorkingGroup.answered(2)]) {
        await feed.putAsync(3, "m1", details, details.length === 3 ? ended : running, 0);
        seen.push(`${group.ownersOf(".activity-toggle").join(" ")} ${feed.all(".activity-toggle")[0]?.getAttribute("aria-expanded")}`);
      }

      expect(seen).toEqual(["m2 true", "m3 true", "m3 true"]);
      expect(group.ownersOf("nol-teamrun-activity-block")).toEqual(["m1", "m2", "m3"]);
    });

    it("opens the group's steps when search shows a later reply's folded text", async () => {
      const group = new WorkingGroup(feed, [ended]);
      const building = new MessageDetail(2, DetailKind.Command, "> npm run build\nBuilt.", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp);
      feed.put(2, "m1", [WorkingGroup.woke, SampleData.detail(1, DetailKind.Text, "The linker needs a flag."), building,
        SampleData.detail(3, DetailKind.Text, "It builds.")], ended, 0);
      await group.openAsync();
      const before = feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"));
      await feed.showAsync(2, "linker");

      await Wait.until(() => expect(feed.all("[data-message-id=m2] .step-text").map(t => t.textContent.trim())).toEqual(["The linker needs a flag."]),
        MarkdownWait.coldImport);
      expect([before, feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"))]).toEqual([["false"], ["true"]]);
    });
  });
});
