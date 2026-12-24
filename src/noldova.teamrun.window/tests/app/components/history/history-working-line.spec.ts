/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { zzRegister } from "../../../fixtures/zz-each.fixture";
import type { JsonObject } from "@noldova/context.json";
import { BackgroundTask, BackgroundTaskStatus, CommandMoveParams, DetailKind, EventName, MessageDetail, MessageStatus, MethodName, ProviderKind } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { GroupStateCase } from "../../../fixtures/group-state-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { StepsOpenCase } from "../../../fixtures/steps-open-case.fixture";
import { TextShownCase } from "../../../fixtures/text-shown-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

zzRegister();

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
      "shows the ended replies of $state, with $between between, under one working time per run or a quiet reply's line, and the rest on a working line",
      async ({ state, between: names }) => {
        const statuses = Required.of(states.get(state));
        const hidden = Required.of(background.get(names));
        const group = new WorkingGroup(feed.set(Resources.showLastTextOnlySetting, isLastTextOnly), statuses, hidden);
        await group.openAsync();
        const shown = statuses.filter(t => t !== waiting);
        const isQuiet = hidden.includes(WorkingGroup.quiet);
        const isUnderLine = shown.map((t, index) => t === ended && index > 0 && isQuiet && shown[index - 1] === ended);
        const waitingCount = statuses.filter(t => t === waiting).length;
        const between = shown.map((_, index) => index === 0 || index < statuses.length - 1 ? hidden.length : 0);
        const runs = shown.map(() => 0);
        for (let index = shown.length - 1; index >= 0; index--) {
          const isJoined = index + 1 < shown.length && isUnderLine[index + 1] === false;
          runs[index] = shown[index] !== ended || isUnderLine[index] ? 0 : 1 + (isJoined ? Required.of(runs[index + 1]) : 0);
        }
        const inRunningLine = shown.map((t, index) => t === running || shown[index + 1] === running);
        const folded = (from: number): number => shown.slice(from)
          .reduce((sum, t, index) => sum + (t === ended ? 1 : 0) + (inRunningLine[from + index] === true ? 0 : Required.of(between[from + index])), 0);
        const opens = shown.map((t, index) => t === ended && !isUnderLine[index] && shown[index - 1] !== ended);

        expect(group.endedRows.map(t => feed.shownTexts(`[data-message-id=${t}] .name-text`))).toEqual(shown.flatMap((t, index) => t === ended
          ? [opens[index] ? [Resources.formatWorkedFor(Resources.formatDuration((isLastTextOnly ? folded(index) : Required.of(runs[index])) * 1_000))] : []] : []));
        expect(group.ownersOf(".in-work-line")).toEqual(isLastTextOnly ? [] : group.rows.filter((_, index) => isUnderLine[index]));
        expect(feed.shownTexts(`${WorkingGroup.line}.in-run .sent-toggle`))
          .toEqual(isUnderLine.filter(t => t && !isLastTextOnly).map(() => Resources.formatWorkedFor(Resources.formatDuration((hidden.length + 1) * 1_000))));
        expect([".work-dot", ".work-stop"].map(t => feed.all(t).length)).toEqual([group.runningCount, group.runningCount]);
        expect(feed.shownTexts(".work-waiting")).toEqual(waitingCount > 0 ? [Resources.formatTurnsWaiting(waitingCount)] : []);
        expect(group.textBottoms()).toHaveLength(group.endedRows.length);
        expect(feed.all(`${WorkingGroup.line} .nol-markdown-view`)).toEqual([]);
      });
  });

  describe("with only the last text shown", () => {
    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, true));

    it.each([new StepsOpenCase("closed", false), new StepsOpenCase("open", true)])(
      "keeps the shown texts' spacing, the name row's toggle's focus and the steps in place as the newest reply writes and ends, with the name $name",
      async ({ isOpen }) => {
        const group = new WorkingGroup(feed, [ended, ended, ended, ended, running], []);
        await group.openAsync();
        const toggle = Required.of(feed.all("[data-message-id=m1] .activity-toggle")[0]);
        if (isOpen)
          await feed.clickAsync("[data-message-id=m1] .activity-toggle");
        await Wait.until(() => expect(group.textBottoms()).toHaveLength(4), MarkdownWait.coldImport);
        toggle.focus();
        const under = (): number[] => {
          const last = Required.of(group.textBottoms()[3]);
          const parts = ["[data-message-id=m1] .activity-toggle", ...isOpen ? ["[data-message-id=m4] .run-toggle"] : []];
          return parts.map(t => Required.of(feed.all(t)[0]).getBoundingClientRect().top - last);
        };
        const bottoms = [group.textBottoms()];
        const below = [under()];
        const said = SampleData.detail(2, DetailKind.Text, "Part 4 is done.");
        for (const status of isOpen ? [running, ended] : [running]) {
          await feed.putAsync(5, "m1", [WorkingGroup.woke, WorkingGroup.tested, said], status, 0);
          bottoms.push(group.textBottoms().slice(0, 4));
          below.push(under());
        }
        await feed.putAsync(5, "m1", [WorkingGroup.woke, WorkingGroup.tested, said], ended, 0);
        await Wait.until(() => expect(feed.all("[data-message-id=m5] .nol-markdown-view")).toHaveLength(1), MarkdownWait.coldImport);
        const distances = bottoms.map(t => t.map(u => u - Required.of(t[0])));

        distances.forEach(t => t.forEach((distance, index) => expect(Math.abs(distance - Required.of(Required.of(distances[0])[index]))).toBeLessThan(0.5)));
        below.forEach(t => t.forEach((distance, index) => expect(Math.abs(distance - Required.of(Required.of(below[0])[index]))).toBeLessThan(0.5)));
        expect(below.map(t => t.length)).toEqual(isOpen ? [2, 2, 2] : [1, 1]);
        expect(document.activeElement).toBe(toggle);
        expect(feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"))).toEqual([String(isOpen)]);
        expect(group.ownersOf(".run-toggle")).toEqual(isOpen ? group.rows : []);
      });

    it("opens every reply's steps from the name row they share, the first one's right under it, and moves the row by nothing", async () => {
      for (let minute = 0; minute < 8; minute++)
        feed.reply("A long answer. ".repeat(60), 0).own("Go.", 0);
      const group = new WorkingGroup(feed, [ended, ended, ended, ended, ended], [], 17);
      await group.openAsync();
      await feed.scrollToEndAsync();
      const parts = [new WatchedPart("row", () => feed.all("[data-message-id=m17] .activity-toggle")[0])];
      const opened = await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync("[data-message-id=m17] .activity-toggle"));
      const owners = group.ownersOf(".run-toggle");
      const gap = Required.of(feed.all("[data-message-id=m17] .run-toggle")[0]).getBoundingClientRect().top
        - Required.of(feed.all("[data-message-id=m17] .name-work")[0]).getBoundingClientRect().bottom;
      const closed = await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync("[data-message-id=m17] .activity-toggle"));

      expect([opened, closed]).toEqual([["row 0 px"], ["row 0 px"]]);
      expect(owners).toEqual(group.rows);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(20);
      expect(feed.all(".run-toggle")).toEqual([]);
    });

    it("opens the running newest reply's line right under its head, and moves the head by nothing", async () => {
      for (let minute = 0; minute < 8; minute++)
        feed.reply("A long answer. ".repeat(60), 0).own("Go.", 0);
      const group = new WorkingGroup(feed, [ended, ended, ended, ended, running], [], 17);
      await group.openAsync();
      await feed.scrollToEndAsync();
      const parts = [new WatchedPart("head", () => feed.all(`${WorkingGroup.line} .work-head`).at(-1))];
      const opened = await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync(".work-open"));
      const gap = Required.of(feed.all(".work-entries")[0]).getBoundingClientRect().top
        - Required.of(feed.all(`${WorkingGroup.line} .work-head`)[0]).getBoundingClientRect().bottom;
      const entries = feed.all(".work-entry").length;
      const closed = await PartShifts.duringAsync(feed.view, parts, () => feed.clickAsync(".work-open"));

      expect([opened, closed]).toEqual([["head 0 px"], ["head 0 px"]]);
      expect(entries).toBeGreaterThan(0);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(20);
      expect([feed.all(".work-entries"), feed.all("nol-teamrun-activity-block")]).toEqual([[], []]);
    });

    it.each([new StepsOpenCase("closed, at the end", false), new StepsOpenCase("open, at the end", true),
      new StepsOpenCase("closed, reading the answer", false, -200), new StepsOpenCase("open, reading the answer", true, -200)])(
      "keeps the newest reply's long answer in place as the earlier reply ends last and its line gives way to the group's one name row, with the line $name",
      async ({ isOpen, distance }) => {
        const group = new WorkingGroup(feed, [running, running]);
        const answer = [WorkingGroup.woke, WorkingGroup.tested,
          SampleData.detail(2, DetailKind.Text, "The code is clean.\n\nNothing else to do.\n\n".repeat(16))];
        await group.openAsync();
        await feed.putAsync(2, "m1", answer, ended, 0);
        await Wait.until(() => expect(feed.all("[data-message-id=m2] .nol-markdown-view")).toHaveLength(1), MarkdownWait.coldImport);
        if (isOpen)
          await feed.clickAsync(".work-open");
        await feed.scrollToEndAsync();
        if (distance < 0)
          await feed.scrollByAsync(distance);
        const parts = [new WatchedPart("answer", () => feed.all("[data-message-id=m2] .nol-markdown-view")[0])];
        const shifts = await PartShifts.duringAsync(feed.view, parts, () => feed.putAsync(1, "m0", WorkingGroup.answered(1), ended, 0));
        await Wait.until(() => expect(feed.all("[data-message-id=m1] .nol-markdown-view")).toHaveLength(1), MarkdownWait.coldImport);

        if (distance < 0)
          expect(shifts).toEqual(["answer 0 px"]);
        expect(group.ownersOf(".name-work")).toEqual(["m1"]);
        expect(feed.shownTexts("[data-message-id=m1] .name-text")).toEqual([Resources.formatWorkedFor(Resources.formatDuration(2_000))]);
        expect([feed.all(WorkingGroup.line), feed.all(".work-dot")]).toEqual([[], []]);
      });

    it("shows, opens and moves the newest running reply's command under the name, and leaves a newer reply's command closed", async () => {
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => feed.messageAt(2).toJson());
      feed.put(1, "m0", [WorkingGroup.testing], running, 0).put(2, "m1", [WorkingGroup.command("Check the style")], running, 0);
      await feed.openAsync();
      feed.context.emit(EventName.ProviderKindsChanged, null);
      await Wait.until(() => expect(feed.all("[data-message-id=m1] .step-move-live")).toHaveLength(1));
      await Wait.typed(() => feed.shownTexts(".activity-step-title").join(), "Check the style");
      await feed.clickAsync(".step-move-live");
      await feed.clickAsync(".step-live-toggle");
      const cards = [feed.all(".live-step-card .call-body").length];
      await feed.putAsync(3, "m1", [WorkingGroup.command("Build the app")], running, 0);
      await Wait.typed(() => feed.shownTexts(".activity-step-title").join(), "Build the app");
      cards.push(feed.all(".live-step-card .call-body").length);

      expect(cards).toEqual([1, 0]);
      expect(feed.context.parametersOf(MethodName.MessageCommandMove)).toEqual(new CommandMoveParams("m2", 1).toJson());
    });

    it("moves a newer reply's command while an earlier reply's move of a step with the same number is still pending", async () => {
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      const moved = new DeferredResponse();
      feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => moved.promise);
      feed.put(1, "m0", [WorkingGroup.testing], running, 0).put(2, "m1", [WorkingGroup.command("Check the style")], running, 0);
      await feed.openAsync();
      feed.context.emit(EventName.ProviderKindsChanged, null);
      await Wait.until(() => expect(feed.all("[data-message-id=m1] .step-move-live")).toHaveLength(1));
      await Wait.typed(() => feed.shownTexts(".activity-step-title").join(), "Check the style");
      await feed.clickAsync(".step-move-live");
      const pending = Required.of(feed.all(".step-move-live")[0]).getAttribute("aria-disabled");
      await feed.putAsync(3, "m1", [WorkingGroup.command("Build the app")], running, 0);
      await Wait.typed(() => feed.shownTexts(".activity-step-title").join(), "Build the app");
      const newer = Required.of(feed.all(".step-move-live")[0]).getAttribute("aria-disabled");
      await feed.clickAsync(".step-move-live");
      const moves = feed.context.allParametersOf(MethodName.MessageCommandMove);
      moved.resolve(feed.messageAt(2).toJson());

      expect([pending, newer]).toEqual(["true", null]);
      expect(moves).toEqual([new CommandMoveParams("m2", 1).toJson(), new CommandMoveParams("m3", 1).toJson()]);
    });

    it("moves a woken reply's running command from its row on the opened line, and gives a row with no button the button's room", async () => {
      const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
      const moved = new DeferredResponse();
      feed.view.element().style.width = "26rem";
      feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => moved.promise);
      feed.put(1, "m0", [WorkingGroup.command("Run the tests")], running, 0).put(2, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 0)
        .put(3, "m0", [WorkingGroup.woke, WorkingGroup.command("Check the style")], running, 0);
      await feed.openAsync();
      feed.context.emit(EventName.ProviderKindsChanged, null);
      await Wait.until(() => expect(feed.all(".step-move-live")).toHaveLength(1));
      const opened = Required.of(feed.all(".work-open")[0]).getAttribute("aria-expanded");
      await feed.clickAsync(".work-open");
      await Wait.until(() => expect(feed.all(".work-move")).toHaveLength(1));
      const entries = feed.all(".work-entry");
      const plain = Required.of(entries.find(t => Object.isNull(t.querySelector(".work-move"))));
      const movable = Required.of(entries.find(t => !Object.isNull(t.querySelector(".work-move"))));
      const said = (entry: HTMLElement): DOMRect => Required.of(entry.querySelector(".work-said")).getBoundingClientRect();
      const button = Required.of(movable.querySelector(".work-move")).getBoundingClientRect();
      await feed.clickAsync(".work-move");
      const pending = Required.of(feed.all(".work-move")[0]).getAttribute("aria-disabled");
      moved.resolve(feed.messageAt(3).toJson());

      expect(opened).toBe("false");
      expect([entries.length, feed.shownTexts(".work-move"), movable.textContent?.includes("Check the style")]).toEqual([2, [Resources.moveToBackgroundLabel], true]);
      expect(Math.abs(said(plain).right - plain.getBoundingClientRect().right)).toBeLessThan(0.5);
      expect(Math.abs(said(movable).right - button.left)).toBeLessThan(0.5);
      expect([pending, feed.context.allParametersOf(MethodName.MessageCommandMove)]).toEqual(["true", [new CommandMoveParams("m3", 1).toJson()]]);
    });

    it("puts the arrow of a closed line right after its words when its time has no room beside the running step", async () => {
      feed.view.element().style.width = "20rem";
      feed.put(1, "m0", [WorkingGroup.command("Run the tests")], running, 0).put(2, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 0)
        .put(3, "m0", [WorkingGroup.woke, WorkingGroup.command("Check the style")], running, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".work-head .sent-chevron")).toHaveLength(1));
      const words = Required.of(feed.all(".work-head .sent-toggle")[0]).getBoundingClientRect();
      const time = Required.of(feed.all(".work-head .work-time")[0]).getBoundingClientRect();
      const chevron = Required.of(feed.all(".work-head .sent-chevron")[0]);
      const arrowGap = chevron.getBoundingClientRect().left - words.right - Number.parseFloat(getComputedStyle(chevron).marginInlineStart);

      expect([feed.all(".work-live").length, time.top > words.top, Math.abs(arrowGap) < 0.5]).toEqual([1, true, true]);
    });

    it.each([{ name: "newer", isNewerMovable: true }, { name: "older", isNewerMovable: false }])("offers Move on a woken reply's opened line only for the running command its row names, when the $name command can move",
      async ({ isNewerMovable }) => {
        const codex = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
        const moved = new DeferredResponse();
        const command = (sequence: number, title: string, isMovable: boolean): MessageDetail => new MessageDetail(sequence, DetailKind.Command, `> ${title}`,
          { tool: "Bash", toolUseId: title, title, ...isMovable ? { movable: true } : {} }, SampleData.timestamp);
        feed.context.answer(MethodName.ProviderKindList, () => [codex.toJson()]).answer(MethodName.MessageCommandMove, () => moved.promise);
        feed.put(1, "m0", [WorkingGroup.command("Run the tests")], running, 0)
          .put(2, "m0", [WorkingGroup.woke, command(1, "Serve the app", !isNewerMovable), command(2, "Check the style", isNewerMovable)], running, 0);
        await feed.openAsync();
        feed.context.emit(EventName.ProviderKindsChanged, null);
        await Wait.until(() => expect(feed.all(".step-move-live")).toHaveLength(1));
        await feed.clickAsync(".work-open");
        await Wait.until(() => expect(feed.all(".work-entry").some(t => t.textContent.includes("Check the style"))).toBe(true));
        const offered = feed.all(".work-move").length;
        if (offered > 0)
          await feed.clickAsync(".work-move");
        const moves = feed.context.allParametersOf(MethodName.MessageCommandMove);
        moved.resolve(feed.messageAt(2).toJson());

        expect([offered, moves]).toEqual(isNewerMovable ? [1, [new CommandMoveParams("m2", 2).toJson()]] : [0, []]);
      });

    it("says on the line's entries why no reply came back and when a reply didn't complete, never with an ID", async () => {
      const replied = (name: string, status: MessageStatus, text: string | null): JsonObject => ({ wakeReplies: [{ name, status, ...Object.isNull(text) ? {} : { text } }] });
      feed.woken(["Bob"], 1, [], { wakeReplies: [], wakeEnd: "lost" }).woken(["Bob"], 1, [], { wakeChatId: "gone-chat", wakeReplies: [], wakeEnd: "chatDeleted" })
        .woken(["Dave"], 1, [], replied("Dave", MessageStatus.Interrupted, "Half of the tests ran.")).woken(["Carol"], 1, [], replied("Carol", MessageStatus.Failed, null))
        .woken(["Erin"], 1, [], replied("Erin", MessageStatus.Completed, "Done."));
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      await Wait.until(() => expect(feed.all(".work-entry")).toHaveLength(5));
      await feed.clickAsync(".work-entry:nth-child(3) .work-row");

      expect(feed.shownTexts(".work-text")).toEqual([`From Bob · ${Resources.wakeLostText}`, `From Bob · ${Resources.wakeChatDeletedText}`,
        "Dave · Interrupted", "Carol · Failed", "From Erin · Done."]);
      await Wait.until(() => expect(feed.shownTexts(".work-entry:nth-child(3) .work-body")).toEqual(["Half of the tests ran."]), MarkdownWait.coldImport);
      expect(feed.view.element().textContent).not.toMatch(/gone-chat|\(c2\)|wake-1/);
    });

    it("counts an ended task beside a reminder separately", async () => {
      await feed.taskEnded("command", 1, "m0", []).reminded(2, 2, "Check the links.", []).openAsync();

      expect(feed.shownTexts(".work-open .work-count .work-fixed")).toEqual(["1 task finished · 1 reminder"]);
    });

    it("calls a lone foreground step without output a command", async () => {
      await feed.put(1, "m0", [WorkingGroup.woke, WorkingGroup.testing], running, 1).openAsync();

      expect(feed.shownTexts(".work-open .work-fixed")).toContain("1 command");
    });

    it("counts a provider sub-agent apart from the provider task on a work line", async () => {
      const task = new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake", taskId: "t1", command: "Build" }, OtherChatsFeed.at(1));
      const agent = new MessageDetail(0, DetailKind.Note, "Woken.", { source: "wake", taskId: "t2", command: "Search", kind: "subAgent" }, OtherChatsFeed.at(2));
      await feed.put(1, "m0", [task], running, 1).put(2, "m0", [agent], running, 2).openAsync();

      expect(feed.shownTexts(".work-open .work-fixed")).toContain("1 task finished · 1 sub-agent");
    });

    it("does not count a lone foreground step without output as another finished task", async () => {
      await feed.taskEnded("command", 1, "m0", [WorkingGroup.testing], running).openAsync();

      expect(feed.shownTexts(".work-open .work-fixed")).toContain("1 task finished");
    });

    it("calls a running task a task when none has ended", async () => {
      const task = new BackgroundTask("b1", "c1", "m1", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "");
      feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
      await feed.put(1, "m0", [WorkingGroup.woke], running, 1).openAsync();

      expect(feed.shownTexts(".work-open .work-fixed")).toContain("1 task running");
    });

    it("counts a line's sub-agents, commands and both as tasks, and opens a lost one to why it ended", async () => {
      const task = (kind: string, name: string, isLost: boolean): JsonObject => ({ wakeTask: { kind, name }, ...isLost ? { wakeEnd: "lost" } : {} });
      feed.woken(["Bob"], 1, [], task("subAgent", "Search", false));
      await feed.openAsync();
      const counts = [feed.shownTexts(".work-open .work-fixed")[0]];
      await feed.woken(["Bob"], 1, [], task("subAgent", "Plan", true)).receiveAsync();
      counts.push(feed.shownTexts(".work-open .work-fixed")[0]);
      await feed.woken(["Bob"], 1, [], task("command", "Build", true)).receiveAsync();
      counts.push(feed.shownTexts(".work-open .work-fixed")[0]);
      await feed.clickAsync(".work-open");
      await feed.clickAsync(".work-entry:nth-child(2) .work-row");
      await feed.clickAsync(".work-entry:nth-child(3) .work-row");

      expect(counts).toEqual(["1 sub-agent", "2 sub-agents", "1 task finished · 2 sub-agents"]);
      await Wait.until(() => expect(feed.shownTexts(".work-body")).toEqual([Resources.wakeTaskLostText, Resources.wakeCommandLostText]), MarkdownWait.coldImport);
    });

    it.each([["how many failed", [0, 1, 2], " · 2 failed"], ["nothing of failures when none failed", [0, 0], ""]])(
      "says before the time of a line that starts with the messages it holds, of the background tasks in it, %s", async (_, codes, failed) => {
        const tasks = codes.map((code, index) => ({ kind: "command", name: `Step ${index}`, ending: `exited with code ${code}`, text: "It ended." }));
        await feed.from("Bob", "The notes are in.", 1).tasksEnded(tasks, 1, "m0", []).openAsync();

        expect(feed.lines()[0]).toMatch(/^1 message from Bob.* · 12:01 PM$/u);
        expect(/(?: · \d+ failed)?(?= · 12:01 PM$)/u.exec(feed.lines()[0] ?? "")?.[0]).toBe(failed);
      });

    it.each([["has no check when one of its tasks failed", 1, 0], ["has its check when none failed", 0, 1]])("%s, closed and opened", async (_, code, checks) => {
      const tasks = [0, code].map((exit, index) => ({ kind: "command", name: `Step ${index}`, ending: `exited with code ${exit}`, text: "It ended." }));
      await feed.tasksEnded(tasks, 1, "m0", []).openAsync();
      const shown = (): readonly number[] => [feed.all("nol-teamrun-work-line .empty-reply").length, feed.all(".work-head.has-check").length];
      const closed = shown();
      await feed.clickAsync(".work-open");

      expect([closed, shown()]).toEqual([[checks, checks], [checks, checks]]);
      expect(feed.shownTexts(".work-text")).toEqual(["Step 0", code === 0 ? "Step 1" : "Step 1 · Failed (exit code 1)"]);
    });

    it.each([
      ["commands", ["command 0", "command 0"], ["Step 0", "Step 1"], "2 tasks finished"],
      ["sub-agents", ["subAgent", "subAgent"], ["Step 0", "Step 1"], "2 sub-agents"],
      ["a failure first", ["command 1", "subAgent", "command 0"], ["Step 0 · Failed (exit code 1)", "Step 1", "Step 2"], "2 tasks finished · 1 sub-agent · 1 failed"],
      ["a failure later", ["subAgent", "command 0", "command 2"], ["Step 0", "Step 1", "Step 2 · Failed (exit code 2)"], "2 tasks finished · 1 sub-agent · 1 failed"]
    ])("lists every task of a waiting turn of %s in order with one remove action for the whole turn, then its line once it starts", async (_, kinds, rows, group) => {
      const tasks = kinds.map((kind, index) => ({ kind: kind.split(" ")[0] ?? kind, name: `Step ${index}`,
        ending: kind.startsWith("command") ? `exited with code ${kind.slice(-1)}` : "ended as completed", text: "It ended." }));
      await feed.tasksEnded(tasks, 1, "m0", [], MessageStatus.Pending).openAsync();
      await feed.clickAsync(":is(.work-waiting, .line-waiting)");
      const waiting = [feed.shownTexts(".work-text"), feed.all(".work-remove").map(t => t.getAttribute("aria-description"))];
      await feed.putAsync(2, "m1", feed.messageAt(2).details, MessageStatus.Running, 1);

      expect(waiting).toEqual([rows.map(t => t.replace(/^Step \d/u, "$& · waiting")), [`${group}, 12:01 PM`]]);
      expect([feed.all(":is(.work-waiting, .line-waiting)").length, feed.all(".work-remove").length]).toEqual([0, 0]);
    });

    it("shows the tasks that came in one turn as one line, with a row for each in their order once opened, each opening on its own", async () => {
      await feed.tasksEnded([{ kind: "command", name: "Run the tests", ending: "exited with code 0", text: "3 passed" },
        { kind: "subAgent", name: "Search", ending: "ended as completed", text: "Nothing is old." },
        { kind: "command", name: "Build", ending: "exited with code 1", text: "No entry." }], 1, "m0", []).openAsync();
      const closed = [feed.lines()[0], feed.all(".work-entry").length];
      await feed.clickAsync(".work-open");
      const rows = feed.shownTexts(".work-text");
      await feed.clickAsync(".work-entry:nth-child(2) .work-row");

      expect(closed).toEqual(["2 tasks finished · 1 sub-agent · 1 failed · 12:01 PM", 0]);
      expect(rows).toEqual(["Run the tests", "Search", "Build · Failed (exit code 1)"]);
      await Wait.until(() => expect(feed.shownTexts(".work-body")).toEqual(["Nothing is old."]), MarkdownWait.coldImport);
    });

    it.each([
      ["while its first reply with the toggle has scrolled out of the list", true], ["when the person leaves before the click is drawn", false]
    ])("keeps a run's steps open, and closed again, across leaving and showing the chat, %s", async (_, scrollsOn) => {
      const long = [WorkingGroup.woke, WorkingGroup.tested,
        SampleData.detail(2, DetailKind.Text, "The code is clean.\n\nNothing else to do.\n\n".repeat(7))];
      feed.tallRows().put(1, "m0", long, ended, 0).put(2, "m1", long, ended, 0).put(3, "m1", [...WorkingGroup.answered(3).slice(0, 2), ...long.slice(2)], ended, 0);
      await feed.openAsync();
      const seen: string[] = [];
      for (let round = 0; round < 2; round++) {
        for (let page = 0; page < 40 && !feed.messageIds().includes("m1"); page++)
          await feed.scrollByAsync(-1_500);
        await feed.readAsync("[data-message-id=m1] .activity-toggle", 0, -100);
        if (scrollsOn) {
          await feed.clickAsync("[data-message-id=m1] .activity-toggle");
          await feed.scrollToEndAsync();
          await Wait.until(() => expect(feed.messageIds()).not.toContain("m1"));
        }
        else
          Required.of(feed.all("[data-message-id=m1] .activity-toggle")[0]).click();
        await feed.reopenAsync();
        await feed.scrollToEndAsync();
        await Wait.until(() => expect(feed.messageIds()).toContain("m3"));
        const last = feed.all("[data-message-id=m3] .run-toggle").length;
        for (let page = 0; page < 40 && !feed.messageIds().includes(round === 0 ? "m2" : "m1"); page++)
          await feed.scrollByAsync(-1_500);
        seen.push(`${feed.messageIds().includes("m2") ? "m2 shows" : "m2 is folded"}, m3 ${last}`);
      }

      expect(seen).toEqual(["m2 shows, m3 1", "m2 shows, m3 0"]);
    });

    it("keeps a run's steps open as the next reply joins, starts and ends, and opens the new reply's steps with them", async () => {
      const group = new WorkingGroup(feed, [ended, ended], []);
      await group.openAsync();
      await feed.clickAsync(".activity-toggle");
      const seen: string[] = [];
      for (const details of [[WorkingGroup.woke], [WorkingGroup.woke, WorkingGroup.testing], WorkingGroup.answered(2)]) {
        await feed.putAsync(3, "m1", details, details.length === 3 ? ended : running, 0);
        seen.push(`${group.ownersOf(".activity-toggle").join(" ")} ${feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded")).join(" ")}`);
      }

      expect(seen).toEqual(["m1 true", "m1 true", "m1 true"]);
      expect(group.ownersOf(".run-toggle")).toEqual(["m1", "m2", "m3"]);
    });

    it("opens the run's steps when search shows a later reply's folded text", async () => {
      const group = new WorkingGroup(feed, [ended]);
      const building = new MessageDetail(2, DetailKind.Command, "> npm run build\nBuilt.", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp);
      feed.put(2, "m1", [WorkingGroup.woke, SampleData.detail(1, DetailKind.Text, "The linker needs a flag."), building,
        SampleData.detail(3, DetailKind.Text, "It builds.")], ended, 0);
      await group.openAsync();
      const before = feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"));
      await feed.showAsync(2, "linker");

      await Wait.until(() => expect(feed.shownTexts("[data-message-id=m2] .nol-markdown-view")).toEqual(["The linker needs a flag.", "It builds."]),
        MarkdownWait.coldImport);
      expect([before, feed.all(".activity-toggle").map(t => t.getAttribute("aria-expanded"))]).toEqual([["false"], ["true"]]);
    });
  });

  it("keeps the check after a line's time for a message's empty reply, closed or opened, and shows no row under the line", async () => {
    await feed.from("Bob", "Any news?", 9).reply(".", 9).openAsync();
    const before = feed.messageIds();
    const check = (): HTMLElement => Required.of(feed.all(".empty-reply")[0]);
    const seen = (): readonly (string | number | null)[] => [feed.all("nol-teamrun-work-line").length, feed.all(".work-head .empty-reply").length,
      check().getAttribute("aria-expanded"), feed.messageIds().length - before.length];

    const closed = seen();
    await feed.clickAsync(".empty-reply");
    await Wait.until(() => expect(check().getAttribute("aria-expanded")).toBe("true"));
    const shown = seen();
    await feed.clickAsync(".empty-reply");
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-open")[0]?.getAttribute("aria-expanded")).toBe("true"));

    expect([closed, shown, seen()]).toEqual([[1, 1, "false", 0], [1, 1, "true", 0], [1, 1, "true", 0]]);
  });

  it("keeps the check of twenty empty replies inside the line at 26rem, closed and opened, and opens and closes the group by keyboard", async () => {
    feed.view.element().style.width = "26rem";
    for (let index = 0; index < 20; index++)
      feed.from("Bob", `Ping ${String(index)}?`, index).reply(".", index);
    await feed.openAsync();
    const line = Required.of(feed.all("nol-teamrun-work-line")[0]);
    const inside = (): boolean => [...line.querySelectorAll("*")].every(t => t.getBoundingClientRect().right <= feed.view.element().getBoundingClientRect().right + 0.5);
    const check = (): HTMLElement => Required.of(feed.all(".work-head .empty-reply")[0]);
    const closed = [feed.all(".empty-reply").length, inside()];
    check().focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(feed.all(".work-entry")).toHaveLength(20));
    const opened = [check().getAttribute("aria-expanded"), feed.all(".empty-reply").length, inside(), document.activeElement === check()];
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(feed.all(".work-entry")).toHaveLength(0));

    expect([closed, opened, check().getAttribute("aria-expanded")]).toEqual([[1, true], ["true", 1, true, true], "false"]);
  });

  it("shows no check while a reply waits for its turn, and only Remove on that reply's row, with both lists open", async () => {
    for (let index = 0; index < 5; index++)
      feed.from("Bob", `Ping ${String(index)}?`, index).reply(".", index);
    feed.put(11, "m9", [], MessageStatus.Pending, 5);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.all(".work-remove")).toHaveLength(1));
    const queued = Required.of(feed.all(".work-remove")[0]?.closest(".work-entry"));

    expect([feed.all(".empty-reply").length, feed.all(".work-head .empty-reply").length, queued.querySelectorAll(".empty-reply").length]).toEqual([0, 0, 0]);
  });
});
