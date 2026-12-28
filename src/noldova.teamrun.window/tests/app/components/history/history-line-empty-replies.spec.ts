/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { DetailKind, type MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the empty replies of a line", () => {
  const line = ".work-open";
  let feed: OtherChatsFeed;
  const listed = (): readonly string[] => feed.shownTexts(".work-entry .work-text");
  const state = (): readonly (string | null)[] => feed.all(line).map(t => t.getAttribute("aria-expanded"));
  const stepped = (minute: number): readonly MessageDetail[] => [...LineSteps.timed(LineSteps.ran, minute), SampleData.detail(9, DetailKind.Text, ".")];

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]);
  });

  afterEach(() => feed.release());

  it.each([1, 2, 4, 20])("opens and closes a group of %s messages whose replies were all empty, with no row for them", async count => {
    for (let index = 0; index < count; index++)
      feed.from("Bob", `Ping ${String(index)}?`, index).reply(index % 2 === 0 ? "." : "", index);
    await feed.openAsync();
    const closed = [state(), feed.messageIds().length];
    const shifts = await PartShifts.inWindowAsync([new WatchedPart("line", () => feed.all(line)[0])], () => feed.clickAsync(line));
    const opened = [listed(), state(), feed.messageIds().length];
    await feed.clickAsync(line);

    expect(closed).toEqual([["false"], 0]);
    expect(opened).toEqual([Array.from({ length: count }, (_, index) => `From Bob · Ping ${String(index)}?`), ["true"], 0]);
    expect([listed(), state()]).toEqual([[], ["false"]]);
    expect(shifts.filter(t => !t.endsWith(" 0 px"))).toEqual([]);
  });

  it.each(["Open", "Folded"].flatMap(setting => [1, 2, 3].map((heads): [string, number] => [setting, heads])))(
    "closes and opens a line, %s by default, that joined from %s lines, also after a split and a rejoin", async (setting, heads) => {
      const isOpen = setting === "Open";
      feed.set(Resources.emptyRepliesSetting, []).set(Resources.otherChatMessagesSetting, setting);
      for (const [index, name] of ["Bob", "Alice", "Carol"].slice(0, heads).entries())
        feed.from(name, "Any news?", index).reply(".", index);
      await feed.openAsync();
      const statesAsync = async (): Promise<readonly string[]> => {
        await feed.changeAsync(Resources.emptyRepliesSetting, ["."]);
        const states = [state().join()];
        for (let click = 0; click < 3; click++) {
          await feed.clickAsync(line);
          states.push(state().join());
        }
        return states;
      };
      const before = state();
      const joined = await statesAsync();
      await feed.changeAsync(Resources.emptyRepliesSetting, []);
      const split = state();
      const rejoined = await statesAsync();
      await feed.changeAsync(Resources.emptyRepliesSetting, []);

      const each = (shown: boolean): readonly string[] => Array.from({ length: heads }, () => String(shown));
      expect([before, split, state()]).toEqual([each(isOpen), each(!isOpen), each(isOpen)]);
      const turns = (first: boolean): readonly string[] => [first, !first, first, !first].map(String);
      expect([joined, rejoined]).toEqual([turns(isOpen), turns(!isOpen)]);
    });

  it("lists the thought and the steps of an empty reply in the opened group, and no row for its missing text", async () => {
    feed.from("Bob", "One?", 1).thought(".", 1).from("Alice", "Two?", 2).replyWith(stepped(2), 2).from("Carol", "Three?", 3).reply(".", 3);
    await feed.openAsync();
    await feed.clickAsync(line);
    const rows = listed();

    expect(rows.map(t => t.startsWith("From "))).toEqual([true, false, true, false, true]);
    expect(rows).not.toContain("Lead · Empty reply");
    expect(rows.filter(t => t === "." || t.endsWith("· ."))).toEqual([]);
    expect(feed.messageIds()).toEqual([]);
  });

  it.each([
    ["messages", [], ["From Bob · One?", "From Alice · Two?"]],
    ["messages and steps", LineSteps.ran.slice(1), ["From Bob · One?", "From Alice · Two?", "Ran a command"]]
  ] as const)("has no empty row in a list with %s while the reply runs and after it ended empty, and moves nothing as it ends", async (_, steps, rows) => {
    const timed = LineSteps.timed(steps, 2);
    feed.from("Bob", "One?", 1).from("Alice", "Two?", 2).replyWith(timed, 2, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync(line);
    const running = listed();
    const shifts = await PartShifts.inWindowAsync([new WatchedPart("line", () => feed.all(line)[0]),
      ...rows.map((row, index) => new WatchedPart(row, () => feed.all(".work-entry")[index])),
      new WatchedPart("the list's end", () => feed.all(".work-entries")[0], true)],
    () => feed.putAsync(2, "m1", [...timed, SampleData.detail(9, DetailKind.Text, ".")], MessageStatus.Completed, 2));

    expect([running, listed()]).toEqual([rows, rows]);
    expect(shifts.filter(t => !t.endsWith(" 0 px"))).toEqual([]);
  });

  it("has no empty row in the list of a background command's reply, which has only steps", async () => {
    feed.own("Run the tests.", 0).reply("They run.", 0).taskEnded(ProtocolResources.wakeCommandTask, 3, "m1", stepped(3));
    await feed.openAsync();
    await feed.clickAsync(line);

    expect([listed().length > 1, listed().some(t => t.startsWith("From ")), listed().includes("Lead · Empty reply")]).toEqual([true, false, false]);
  });

  it("keeps a stopped reply's row, which says that it was cancelled, in an opened list beside an empty reply", async () => {
    feed.from("Bob", "One?", 1).reply(".", 1).from("Alice", "Two?", 2)
      .replyWith(LineSteps.timed([SampleData.detail(0, DetailKind.Note, "The reply was cancelled.")], 2), 2, MessageStatus.Cancelled);
    await feed.openAsync();
    await feed.clickAsync(line);

    expect(listed()).toEqual(["From Bob · One?", "From Alice · Two?", "The reply was cancelled."]);
  });

  it("keeps a failed reply without a text in a row of its own beside an opened list", async () => {
    feed.from("Bob", "One?", 1).reply(".", 1).from("Alice", "Two?", 2).replyWith([], 2, MessageStatus.Failed);
    await feed.openAsync();
    const closed = feed.messageIds();
    await feed.clickAsync(line);

    expect([closed, feed.messageIds()]).toEqual([["m3"], ["m3"]]);
    expect(listed()).toEqual(["From Bob · One?", "From Alice · Two?"]);
  });

  describe.each(["no text", "a text of the setting"])("for replies with %s", text => {
    const said = (sequence: number): readonly MessageDetail[] => text === "no text" ? [] : [SampleData.detail(sequence, DetailKind.Text, ".")];
    const before: ReadonlyMap<string, readonly MessageDetail[]> = new Map([["nothing", []], ["a thought", [LineSteps.thought]],
      ["steps", LineSteps.ran.slice(1)], ["a thought and steps", LineSteps.ran], ["a thought, steps and a sent message", LineSteps.all]]);
    const detailsOf = (kind: string, minute: number): readonly MessageDetail[] => [...LineSteps.timed(Required.of(before.get(kind)), minute), ...said(9)];
    const opened = async (): Promise<readonly (number | boolean)[]> => {
      await feed.clickAsync(line);
      return [listed().filter(t => t === "Lead · Empty reply").length, listed().length > 0, feed.messageIds().length];
    };

    it.each([...before.keys()].flatMap(kind => [true, false].map(isLastTextOnly => [kind, isLastTextOnly] as const)))(
      "has no row for one after %s, alone on its line and beside others, with only the last text shown: %s", async (kind, isLastTextOnly) => {
        feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).from("Bob", "One?", 1).replyWith(detailsOf(kind, 1), 1);
        await feed.openAsync();
        const closed = feed.messageIds().length;
        const alone = await opened();
        await feed.from("Alice", "Two?", 2).receiveAsync();
        await feed.putAsync(3, "m2", detailsOf("nothing", 2), MessageStatus.Completed, 2);
        await feed.from("Carol", "Three?", 3).receiveAsync();
        const mixed = [listed().includes("Lead · Empty reply"), listed().includes("From Alice · Two?")];

        expect([closed, alone]).toEqual([0, [0, true, 0]]);
        expect(mixed).toEqual([false, true]);
        expect(listed().filter(t => t === "." || t.endsWith("· ."))).toEqual([]);
      });

    it.each([ProtocolResources.wakeCommandTask, ProtocolResources.wakeSubAgentTask].flatMap(task => [...before.keys()].map(kind => [task, kind] as const)))(
      "has no row for one on the line of a finished %s, after %s", async (task, kind) => {
        feed.own("Run the tests.", 0).reply("They run.", 0).taskEnded(task, 3, "m1", detailsOf(kind, 3));
        await feed.openAsync();

        expect(await opened()).toEqual([0, true, 2]);
      });
  });

  describe.each([false, true])("under a reply of the same teammate: %s", isUnderReply => {
    it.each(["a text of the setting", "steps and no text", "steps and a text of the setting", "all of them"])(
      "shows no Copy, no stats and no loose \".\" at any place the pointer goes, closed and opened, after %s", async kind => {
        const tools = ":is(.work-copy, .work-stats, .nol-message-copy, .stats-button)";
        const seen = (): readonly string[] => feed.all(tools)
          .filter(t => t.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(t => t.className);
        const loose = (): readonly string[] => feed.all("*").filter(t => t.childElementCount === 0 && t.textContent.trim() === ".").map(t => t.className);
        const found: string[] = [];
        const missed: string[] = [];
        const pointAsync = async (places: string): Promise<void> => {
          for (const [index, place] of feed.all(places).entries()) {
            place.dataset["testid"] = `pointed-${String(index)}`;
            await userEvent.hover(place, { force: true });
            await feed.view.settleAsync();
            missed.push(...place.matches(":hover") ? [] : [place.className]);
            found.push(...seen(), ...loose());
          }
        };
        const replies: ReadonlyMap<string, readonly MessageDetail[]> = new Map([["a text of the setting", [SampleData.detail(0, DetailKind.Text, ".")]],
          ["steps and no text", LineSteps.timed(LineSteps.all, 1)], ["steps and a text of the setting", stepped(1)]]);
        if (isUnderReply)
          feed.own("Go.", 0).reply("I'll look.", 0).measured(9_000, 800);
        for (const details of kind === "all of them" ? replies.values() : [Required.of(replies.get(kind))])
          feed.from("Bob", "Any news?", 1).replyWith(details, 1).measured(12_000, 3_400);
        await feed.openAsync();
        await pointAsync(line);
        await feed.clickAsync(line);
        const rows = feed.all(".work-entry").length;
        await pointAsync(`${line}, .work-entry`);

        expect([found, missed, rows >= (kind === "all of them" ? 6 : kind === "a text of the setting" ? 1 : 2)]).toEqual([[], [], true]);
        if (!isUnderReply)
          return;
        await userEvent.hover(Required.of(feed.all("[data-message-id=m1]")[0]));
        await Wait.until(() => expect(seen().length).toBeGreaterThan(0));
      });
  });

  it("keeps the last text of a reply that thought after it, beside a reply whose earlier steps aren't read yet", async () => {
    feed.from("Bob", "One?", 1).replyWith([SampleData.detail(0, DetailKind.Text, "Done."), SampleData.detail(1, DetailKind.Reasoning, "That's all.")], 1)
      .from("Alice", "Two?", 2).replyWith(LineSteps.timed(LineSteps.ran, 2), 2).leaveOutSteps();
    await feed.openAsync();

    await Wait.until(() => expect(feed.shownTexts("nol-teamrun-history-message .nol-markdown-view")).toContain("Done."), MarkdownWait.coldImport);
  });

  it("shows an empty reply to a message with a note once a jump goes to it, and keeps it hidden until then", async () => {
    feed.fromWithNote("Bob", "Ready?", "Bob's message was cut.", 1).reply(".", 1).own("And now?", 2).reply("Yes.", 2);
    await feed.openAsync();
    const closed = feed.messageIds();
    await feed.showAsync(1, ".");

    expect([closed, feed.messageIds()]).toEqual([["m2", "m3"], ["m1", "m2", "m3"]]);
  });

  it("opens the line of a background command whose reply says nothing, with only the command in it", async () => {
    feed.own("Run the tests.", 0).reply("They run.", 0).taskWake(".", 3);
    await feed.openAsync();
    const closed = state();
    await feed.clickAsync(line);

    expect([closed, state(), listed()]).toEqual([["false"], ["true"], ["Run the tests"]]);
  });
});
