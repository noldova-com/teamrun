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
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with the empty replies of a line", () => {
  const check = "nol-teamrun-work-line .empty-reply";
  let feed: OtherChatsFeed;
  const listed = (): readonly string[] => feed.shownTexts(".work-entry .work-text");
  const state = (): readonly (string | null)[] => feed.all(`${check}, .work-open`).map(t => t.getAttribute("aria-expanded"));
  const stepped = (minute: number): readonly MessageDetail[] => [...LineSteps.timed(LineSteps.ran, minute), SampleData.detail(9, DetailKind.Text, ".")];

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).set(Resources.emptyRepliesSetting, ["."]);
  });

  afterEach(() => feed.release());

  it.each([1, 2, 4, 20])("shows one check for %s messages whose replies were all empty, which opens and closes the group with no row for them", async count => {
    for (let index = 0; index < count; index++)
      feed.from("Bob", `Ping ${String(index)}?`, index).reply(index % 2 === 0 ? "." : "", index);
    await feed.openAsync();
    const closed = [feed.all(check).length, feed.all(check)[0]?.getAttribute("aria-label"), state(), feed.messageIds().length];
    const shifts = await PartShifts.inWindowAsync([new WatchedPart("check", () => feed.all(check)[0]),
      new WatchedPart("line", () => feed.all(".work-open")[0])], () => feed.clickAsync(check));
    const opened = [listed(), state(), feed.messageIds().length];
    await feed.clickAsync(check);

    expect(closed).toEqual([1, count === 1 ? "1 empty reply" : `${String(count)} empty replies`, ["false", "false"], 0]);
    expect(opened).toEqual([Array.from({ length: count }, (_, index) => `From Bob · Ping ${String(index)}?`),
      ["true", "true"], 0]);
    expect([listed(), state()]).toEqual([[], ["false", "false"]]);
    expect(shifts.filter(t => !t.endsWith(" 0 px"))).toEqual([]);
  });

  it.each(["Open", "Folded"].flatMap(setting => [1, 2, 3].flatMap(heads => [check, ".work-open"].map(control => [setting, heads, control] as const))))(
    "closes and opens a line, %s by default, that joined from %s lines, also after a split and a rejoin, by %s", async (setting, heads, control) => {
      const isOpen = setting === "Open";
      feed.set(Resources.emptyRepliesSetting, []).set(Resources.otherChatMessagesSetting, setting);
      for (const [index, name] of ["Bob", "Alice", "Carol"].slice(0, heads).entries())
        feed.from(name, "Any news?", index).reply(".", index);
      await feed.openAsync();
      const statesAsync = async (): Promise<readonly string[]> => {
        await feed.changeAsync(Resources.emptyRepliesSetting, ["."]);
        const states = [state().join()];
        for (let click = 0; click < 3; click++) {
          await feed.clickAsync(control);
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

      const both = (shown: boolean): string => `${String(shown)},${String(shown)}`;
      const each = (shown: boolean): readonly string[] => Array.from({ length: heads }, () => String(shown));
      expect([before, split, state()]).toEqual([each(isOpen), each(!isOpen), each(isOpen)]);
      const turns = (first: boolean): readonly string[] => [first, !first, first, !first].map(both);
      expect([joined, rejoined]).toEqual([turns(isOpen), turns(!isOpen)]);
    });

  it("lists in its tooltip every empty reply, who answered, when and for how long, also one that ran steps", async () => {
    feed.from("Bob", "One?", 1).reply(".", 2).from("Alice", "Two?", 3).replyWith(LineSteps.timed(LineSteps.ran, 3), 3).from("Carol", "Three?", 4).reply("", 5);
    await feed.openAsync();
    const shown = feed.all(check);
    await userEvent.hover(Required.of(shown[0]));
    const tooltip = (): string | undefined => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim();
    await Wait.until(() => expect(tooltip()).toContain("Lead · 12:02 PM · 1s"));

    expect([shown.length, tooltip()]).toEqual([1, ["12:02", "12:03", "12:05"].map(t => `Lead · ${t} PM · 1s`).join(Resources.teammateDocumentSeparator)]);
  });

  it("lists the thought and the steps of an empty reply in the opened group, and no row for its missing text", async () => {
    feed.from("Bob", "One?", 1).thought(".", 1).from("Alice", "Two?", 2).replyWith(stepped(2), 2).from("Carol", "Three?", 3).reply(".", 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const rows = listed();

    expect(rows.map(t => t.startsWith("From "))).toEqual([true, false, true, false, true]);
    expect(rows).not.toContain("Lead · Empty reply");
    expect(rows.filter(t => t === "." || t.endsWith("· ."))).toEqual([]);
    expect([feed.all(check).length, feed.messageIds()]).toEqual([1, []]);
  });

  it.each([
    ["messages", [], ["From Bob · One?", "From Alice · Two?"]],
    ["messages and steps", LineSteps.ran.slice(1), ["From Bob · One?", "From Alice · Two?", "Ran 1 command"]]
  ] as const)("has no empty row in a list with %s while the reply runs and after it ended empty, and moves nothing as it ends", async (_, steps, rows) => {
    const timed = LineSteps.timed(steps, 2);
    feed.from("Bob", "One?", 1).from("Alice", "Two?", 2).replyWith(timed, 2, MessageStatus.Running);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const running = listed();
    const count = running.length;
    const shifts = await PartShifts.inWindowAsync([new WatchedPart("line", () => feed.all(".work-open")[0]),
      ...Array.from({ length: count }, (__, index) => new WatchedPart(`row ${String(index)}`, () => feed.all(".work-entry")[index]))],
    () => feed.putAsync(2, "m1", [...timed, SampleData.detail(9, DetailKind.Text, ".")], MessageStatus.Completed, 2));

    expect(running.slice(0, 2)).toEqual(rows.slice(0, 2));
    expect([listed().length, listed().slice(0, 2), feed.all(check).length]).toEqual([rows.length, rows.slice(0, 2), 1]);
    expect(listed()).not.toContain("Lead · Empty reply");
    expect(shifts.filter(t => !t.endsWith(" 0 px"))).toEqual([]);
  });

  it("has no empty row in the list of a background command's reply, which has only steps", async () => {
    feed.own("Run the tests.", 0).reply("They run.", 0).taskEnded(ProtocolResources.wakeCommandTask, 3, "m1", stepped(3));
    await feed.openAsync();
    await feed.clickAsync(check);

    expect([listed().length > 1, listed().some(t => t.startsWith("From ")), listed().includes("Lead · Empty reply")]).toEqual([true, false, false]);
  });

  it("keeps a stopped reply's row, which says that it was cancelled, in an opened list beside an empty reply", async () => {
    feed.from("Bob", "One?", 1).reply(".", 1).from("Alice", "Two?", 2)
      .replyWith(LineSteps.timed([SampleData.detail(0, DetailKind.Note, "The reply was cancelled.")], 2), 2, MessageStatus.Cancelled);
    await feed.openAsync();
    await feed.clickAsync(".work-open");

    expect(listed()).toEqual(["From Bob · One?", "From Alice · Two?", "The reply was cancelled."]);
  });

  it("keeps a failed reply without a text in a row of its own beside an opened list", async () => {
    feed.from("Bob", "One?", 1).reply(".", 1).from("Alice", "Two?", 2).replyWith([], 2, MessageStatus.Failed);
    await feed.openAsync();
    const closed = feed.messageIds();
    await feed.clickAsync(".work-open");

    expect([closed, feed.messageIds()]).toEqual([["m3"], ["m3"]]);
    expect(listed()).toEqual(["From Bob · One?", "From Alice · Two?"]);
  });

  describe.each(["no text", "a text of the setting"])("for replies with %s", text => {
    const said = (sequence: number): readonly MessageDetail[] => text === "no text" ? [] : [SampleData.detail(sequence, DetailKind.Text, ".")];
    const before: ReadonlyMap<string, readonly MessageDetail[]> = new Map([["nothing", []], ["a thought", [LineSteps.thought]],
      ["steps", LineSteps.ran.slice(1)], ["a thought and steps", LineSteps.ran], ["a thought, steps and a sent message", LineSteps.all]]);
    const detailsOf = (kind: string, minute: number): readonly MessageDetail[] => [...LineSteps.timed(Required.of(before.get(kind)), minute), ...said(9)];
    const opened = async (): Promise<readonly (string | number | boolean)[]> => {
      const label = feed.all(check).map(t => t.getAttribute("aria-label")).join();
      await feed.clickAsync(check);
      return [label, listed().filter(t => t === "Lead · Empty reply").length, listed().length > 0, feed.messageIds().length];
    };

    it.each([...before.keys()].flatMap(kind => [true, false].map(isLastTextOnly => [kind, isLastTextOnly] as const)))(
      "counts one after %s, alone on its line and beside others, with only the last text shown: %s", async (kind, isLastTextOnly) => {
        feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).from("Bob", "One?", 1).replyWith(detailsOf(kind, 1), 1);
        await feed.openAsync();
        const closed = feed.messageIds().length;
        const alone = await opened();
        await feed.from("Alice", "Two?", 2).receiveAsync();
        await feed.putAsync(3, "m2", detailsOf("nothing", 2), MessageStatus.Completed, 2);
        await feed.from("Carol", "Three?", 3).receiveAsync();
        const mixed = [feed.all(check).map(t => t.getAttribute("aria-label")), listed().filter(t => t === "Lead · Empty reply").length];

        expect([closed, alone]).toEqual([0, ["1 empty reply", 0, true, 0]]);
        expect(mixed).toEqual([["2 empty replies"], 0]);
        expect(listed().filter(t => t === "." || t.endsWith("· ."))).toEqual([]);
      });

    it.each([ProtocolResources.wakeCommandTask, ProtocolResources.wakeSubAgentTask].flatMap(task => [...before.keys()].map(kind => [task, kind] as const)))(
      "counts one on the line of a finished %s, after %s", async (task, kind) => {
        feed.own("Run the tests.", 0).reply("They run.", 0).taskEnded(task, 3, "m1", detailsOf(kind, 3));
        await feed.openAsync();

        expect(await opened()).toEqual(["1 empty reply", 0, true, 2]);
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
        const pointAsync = async (places: string): Promise<void> => {
          for (const [index, place] of feed.all(places).entries()) {
            place.dataset["testid"] = `pointed-${String(index)}`;
            await userEvent.hover(place);
            await feed.view.settleAsync();
            found.push(...seen(), ...loose());
            await userEvent.unhover(place);
          }
        };
        const replies: ReadonlyMap<string, readonly MessageDetail[]> = new Map([["a text of the setting", [SampleData.detail(0, DetailKind.Text, ".")]],
          ["steps and no text", LineSteps.timed(LineSteps.all, 1)], ["steps and a text of the setting", stepped(1)]]);
        if (isUnderReply)
          feed.own("Go.", 0).reply("I'll look.", 0).measured(9_000, 800);
        for (const details of kind === "all of them" ? replies.values() : [Required.of(replies.get(kind))])
          feed.from("Bob", "Any news?", 1).replyWith(details, 1).measured(12_000, 3_400);
        await feed.openAsync();
        await pointAsync(`.work-open, ${check}`);
        await feed.clickAsync(".work-open");
        const rows = feed.all(".work-entry").length;
        await pointAsync(`.work-open, ${check}, .work-entry`);

        expect([found, rows >= (kind === "all of them" ? 6 : kind === "a text of the setting" ? 1 : 2)]).toEqual([[], true]);
        if (!isUnderReply)
          return;
        await userEvent.hover(Required.of(feed.all("[data-message-id=m1]")[0]));
        await Wait.until(() => expect(seen().length).toBeGreaterThan(0));
      });
  });

  it.each([MessageStatus.Failed, MessageStatus.Cancelled, MessageStatus.Interrupted, MessageStatus.Running])(
    "doesn't count a reply without a text that is %s", async status => {
      feed.from("Bob", "One?", 1).replyWith(LineSteps.timed(LineSteps.ran, 1), 1, status);
      await feed.openAsync();

      expect(feed.all(check)).toEqual([]);
    });

  it("doesn't count a reply whose last text says something, or whose earlier steps aren't read yet", async () => {
    feed.from("Bob", "One?", 1).replyWith([SampleData.detail(0, DetailKind.Text, "Done."), SampleData.detail(1, DetailKind.Reasoning, "That's all.")], 1)
      .from("Alice", "Two?", 2).replyWith(LineSteps.timed(LineSteps.ran, 2), 2).leaveOutSteps();
    await feed.openAsync();

    expect(feed.all(check)).toEqual([]);
  });

  it("shows an empty reply to a message with a note once a jump goes to it, and keeps it hidden until then", async () => {
    feed.fromWithNote("Bob", "Ready?", "Bob's message was cut.", 1).reply(".", 1).own("And now?", 2).reply("Yes.", 2);
    await feed.openAsync();
    const closed = feed.messageIds();
    await feed.showAsync(1, ".");

    expect([closed, feed.messageIds()]).toEqual([["m2", "m3"], ["m1", "m2", "m3"]]);
  });

  it("shows the check on the line of a background command whose reply says nothing", async () => {
    feed.own("Run the tests.", 0).reply("They run.", 0).taskWake(".", 3);
    await feed.openAsync();
    const closed = feed.all(check).length;
    await feed.clickAsync(check);

    expect([closed, state(), listed()]).toEqual([1, ["true", "true"], ["Run the tests"]]);
  });
});
