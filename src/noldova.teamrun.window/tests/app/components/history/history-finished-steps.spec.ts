/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { Announcer } from "@noldova/ui.components.angular";

import { DrawnFrames } from "../../../fixtures/drawn-frames.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with the finished steps of a running reply", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const row = ".run-toggle .run-text";
  const live = ".activity-step-title";
  const names = ["Ana", "Bob", "Cleo"];
  const sent = names.flatMap((t, index) => SendSteps.sent(index * 2, t));
  let feed: OtherChatsFeed;

  const titles = (): readonly string[] => feed.all(".call-row .call-title").map(t => t.getAttribute("title") ?? t.textContent.trim());
  const rows = (): readonly (readonly (string | null)[])[] => feed.all(".run-toggle").map(t => [Required.of(t.querySelector(".run-text")).textContent.trim(),
    t.getAttribute("aria-expanded")]);
  const openAsync = async (steps: readonly MessageDetail[], isLastTextOnly: boolean = false): Promise<void> => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Go.", 0).put(1, "m0", steps, running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(live)).toHaveLength(1), MarkdownWait.coldImport);
  };

  afterEach(() => feed.release());

  it("shows the messages its name row counts in the opened reply while a command runs, and only the live step in the closed one", async () => {
    await openAsync([...sent, ...OrderedSteps.runs(6, "Run the tests", 0)], true);
    const closed = [feed.all(".run-toggle").length, feed.shownTexts(live)];
    const named = feed.shownTexts(".activity-toggle .name-text").join();
    await feed.clickAsync(".activity-toggle");
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
    const summary = feed.shownTexts(row);
    await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(titles()).toHaveLength(3));

    expect(closed).toEqual([0, ["Run the tests"]]);
    expect(named).toContain("3 messages to Ana, Bob");
    expect(summary).toEqual(["Sent 3 messages to Ana, Bob, Cleo"]);
    expect(titles()).toEqual(names.map(t => `To ${t} · Please check it, ${t}.`));
    expect(feed.shownTexts(live)).toEqual(["Run the tests"]);
  });

  it.each([true, false])("grows the row above the live step in its place, with nothing missing or twice in a painted frame, opened: %s", async isOpened => {
    const first = OrderedSteps.ran(0, "Check the list", 0);
    const second = OrderedSteps.ran(2, "Open the page", 0);
    const third = OrderedSteps.ran(4, "Try the links", 0);
    await openAsync([...first, ...second, ...OrderedSteps.runs(4, "Try the links", 0)]);
    if (isOpened)
      await feed.clickAsync(".run-toggle");
    await feed.view.settleAsync();
    const top = (): number => Math.round(feed.view.insideOf(feed.all(".run-toggle")[0]));
    const place = top();
    const frames = await DrawnFrames.duringAsync(() => [feed.shownTexts(row).join(), titles(), feed.all(live).length, top()],
      () => feed.putAsync(1, "m0", [...first, ...second, ...third, ...OrderedSteps.runs(6, "Write the notes", 0)], running, 0));

    const listed = isOpened ? ["Check the list", "Open the page", "Try the links"] : [];
    const seen = [...new Set(frames.map(t => JSON.stringify(t)))];
    expect([JSON.stringify(["Ran 2 commands", listed.slice(0, 2), 1, place]), JSON.stringify(["Ran 3 commands", listed, 1, place])])
      .toEqual(expect.arrayContaining(seen));
    expect(seen.at(-1)).toBe(JSON.stringify(["Ran 3 commands", listed, 1, place]));
    expect(rows()).toEqual([["Ran 3 commands", String(isOpened)]]);
  });

  it.each([true, false])("keeps the opened reply's height in each painted frame when a text follows its live step, run opened: %s", async isOpened => {
    const first = [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.ran(2, "Open the page", 0)];
    await openAsync([...first, ...OrderedSteps.runs(4, "Try the links", 0)]);
    if (isOpened)
      await feed.clickAsync(".run-toggle");
    await feed.view.settleAsync();
    const height = (): number => Required.of(feed.all("nol-teamrun-history-message").at(-1)).getBoundingClientRect().height;
    const heights = [height(), ...await DrawnFrames.duringAsync(height, async () => {
      await feed.putAsync(1, "m0", [...first, ...OrderedSteps.ran(4, "Try the links", 0), OrderedSteps.said(6, "All links work.", 0)], running, 0);
      await Wait.until(() => expect(feed.shownTexts(".nol-markdown-paragraph").join()).toContain("All links work."));
      await feed.view.settleAsync();
    })];

    expect(feed.all(live)).toHaveLength(0);
    expect(heights.filter((t, index) => index > 0 && t < Required.of(heights[index - 1]) - 0.5)).toEqual([]);
  });

  it("lists a thought that stood on the live line whole from its first painted frame in the open list", async () => {
    const first = [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.ran(2, "Open the page", 0)];
    const thought = SampleData.detail(4, DetailKind.Reasoning, "The page needs a new link.");
    await openAsync(first);
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(1, "m0", [...first, thought], running, 0);
    await Wait.typed(() => feed.shownTexts(live).join(), thought.text);
    const frames = await DrawnFrames.duringAsync(() => feed.shownTexts(".call-row .call-title").slice(2), async () => {
      await feed.putAsync(1, "m0", [...first, thought, ...OrderedSteps.runs(6, "Try the links", 0)], running, 0);
      await Wait.typed(() => feed.shownTexts(live).join(), "Try the links");
    });

    expect(new Set(frames.flat())).toEqual(new Set([thought.text]));
  });

  it("shows one finished step alone as a single step, and its run as after the reply once it ends", async () => {
    const steps = [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.runs(2, "Open the page", 0)];
    await openAsync(steps);
    const seen = [rows()];
    await feed.putAsync(1, "m0", [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.ran(2, "Open the page", 0),
      SampleData.detail(4, DetailKind.Text, "Done.")],
      ended, 0);
    await Wait.until(() => expect(feed.all(live)).toHaveLength(0));
    seen.push(rows());

    expect(seen).toEqual([[["Check the list", "false"]], [["Ran 2 commands", "false"]]]);
  });

  it("shows an older step that still runs above a newer one, with its dot, and the newer one in the row once it has ended first", async () => {
    await openAsync([...OrderedSteps.runs(0, "Build the app", 0), ...OrderedSteps.runs(1, "Run the tests", 0)]);
    const both = [rows(), feed.shownTexts(live), feed.all(".run-toggle .running-dot").length];
    await feed.putAsync(1, "m0", [...OrderedSteps.runs(0, "Build the app", 0), ...OrderedSteps.ran(1, "Run the tests", 0)], running, 0);
    await Wait.typed(() => feed.shownTexts(live).join(), "Build the app");

    expect(both).toEqual([[["Build the app", "false"]], ["Run the tests"], 1]);
    expect(rows()).toEqual([["Run the tests", "false"]]);
  });

  it("names a failed step once, in the open list, until the next step starts", async () => {
    const failed = [...OrderedSteps.runs(2, "Run the tests", 0),
      new MessageDetail(3, DetailKind.Note, "Two failed.", { toolUseId: "b2", isError: true }, OtherChatsFeed.at(0))];
    await openAsync([...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.runs(2, "Run the tests", 0)]);
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(1, "m0", [...OrderedSteps.ran(0, "Check the list", 0), ...failed], running, 0);
    await Wait.until(() => expect(titles()).toEqual(["Check the list", "Run the tests"]));
    const seen = [feed.all(live).length];
    await feed.putAsync(1, "m0", [...OrderedSteps.ran(0, "Check the list", 0), ...failed, ...OrderedSteps.runs(4, "Read the log", 0)], running, 0);
    await Wait.typed(() => feed.shownTexts(live).join(), "Read the log");
    seen.push(feed.all(live).length);

    expect(seen).toEqual([0, 1]);
    expect(titles()).toEqual(["Check the list", "Run the tests"]);
  });

  it("leaves the list closed at the next step once the person closed the step they had opened on the live line, and the list", async () => {
    const first = [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.ran(2, "Open the page", 0)];
    const failed = [...first, ...OrderedSteps.runs(4, "Run the tests", 0),
      new MessageDetail(5, DetailKind.Note, "Two failed.", { toolUseId: "b4", isError: true }, OtherChatsFeed.at(0))];
    await openAsync([...first, ...OrderedSteps.runs(4, "Run the tests", 0)]);
    await feed.clickAsync(".run-toggle");
    await feed.clickAsync(".step-live-toggle");
    await feed.putAsync(1, "m0", failed, running, 0);
    await Wait.until(() => expect(titles()).toHaveLength(3));
    const seen = [feed.all(".call-body").length];
    await feed.clickAsync(".call-row", 2);
    seen.push(feed.all(".call-body").length);
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(1, "m0", [...failed, ...OrderedSteps.runs(6, "Read the log", 0)], running, 0);
    await Wait.typed(() => feed.shownTexts(live).join(), "Read the log");

    expect(seen).toEqual([1, 0]);
    expect(rows().map(t => t[1])).toEqual(["false"]);
    expect(titles()).toEqual([]);
  });

  it.each([0, 1])("keeps an older running step the person opened open and in place once a newer one ended first, with %s finished before it", async count => {
    const before = [...Array(count).keys()].flatMap(t => OrderedSteps.ran(t * 2, `Read part ${t}`, 0));
    const older = OrderedSteps.runs(count * 2, "Build the app", 0);
    const sequence = count * 2 + 1;
    const both = [...before, ...older, ...OrderedSteps.ran(sequence, "Run the tests", 0)];
    await openAsync([...before, ...older, ...OrderedSteps.runs(sequence, "Run the tests", 0)]);
    await feed.clickAsync(".run-toggle");
    if (count > 0)
      await feed.clickAsync(".call-row", count);
    const rowBox = (): DOMRect => Required.of(feed.all("nol-teamrun-history-message").at(-1)).getBoundingClientRect();
    const place = (): number => Math.round(Required.of(feed.all(".call-body")[0]).getBoundingClientRect().top - rowBox().top);
    const opened = place();
    const height = rowBox().height;
    await feed.putAsync(1, "m0", both, running, 0);
    await Wait.until(() => expect(titles()).toHaveLength(count + 2));
    const seen = [feed.all(".call-body").length, feed.all(live).length];
    const listed = titles();
    const moved = count === 0 ? 0 : place() - opened;
    const lost = height - rowBox().height;
    await feed.putAsync(1, "m0", [...both, ...OrderedSteps.runs(sequence + 2, "Try the links", 0)], running, 0);
    await Wait.typed(() => feed.shownTexts(live).join(), "Try the links");

    expect(seen).toEqual([1, 0]);
    expect(listed).toEqual([...[...Array(count).keys()].map(t => `Read part ${t}`), "Build the app", "Run the tests"]);
    expect(moved).toBe(0);
    expect(lost).toBeLessThanOrEqual(0);
    expect([titles(), feed.all(".call-body").length]).toEqual([listed, 1]);
  });

  it("names an older running step on the live line again once the person closed the list", async () => {
    const older = OrderedSteps.runs(0, "Build the app", 0);
    await openAsync([...older, ...OrderedSteps.runs(1, "Run the tests", 0)]);
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(1, "m0", [...older, ...OrderedSteps.ran(1, "Run the tests", 0)], running, 0);
    const listed = titles();
    await feed.clickAsync(".run-toggle");
    await Wait.typed(() => feed.shownTexts(live).join(), "Build the app");

    expect(listed).toEqual(["Build the app", "Run the tests"]);
    expect(rows()).toEqual([["Run the tests", "false"]]);
  });

  it.each([false, true])("says once how the step on the live line ended while the list above it is open, failed: %s", async isFailed => {
    const first = [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.ran(2, "Open the page", 0)];
    const third = [...OrderedSteps.runs(4, "Try the links", 0),
      new MessageDetail(5, DetailKind.Note, "Done", { toolUseId: "b4", isError: isFailed }, OtherChatsFeed.at(0))];
    await openAsync([...first, ...OrderedSteps.runs(4, "Try the links", 0)]);
    const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
    const said = (): readonly string[] => announce.mock.calls.map(t => t[0]).filter(t => t.startsWith("Try the links"));
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(1, "m0", [...first, ...third], running, 0);
    const ending = said();
    await feed.putAsync(1, "m0", [...first, ...third, ...OrderedSteps.runs(6, "Write the notes", 0)], running, 0);
    await Wait.until(() => expect(titles()).toHaveLength(3));

    expect(ending).toHaveLength(1);
    expect(said()).toEqual(ending);
  });

  it("gives the live line's place back once the person opens the run of a reply that ended without a text", async () => {
    const steps = [...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.ran(2, "Open the page", 0)];
    const lines = ".activity-step";
    await openAsync([...OrderedSteps.ran(0, "Check the list", 0), ...OrderedSteps.runs(2, "Open the page", 0)]);
    await feed.putAsync(1, "m0", steps, ended, 0);
    const seen = [feed.shownTexts(lines)];
    await feed.clickAsync(".run-toggle");
    seen.push(feed.shownTexts(lines));
    await feed.clickAsync(".run-toggle");
    seen.push(feed.shownTexts(lines));

    expect(seen).toEqual([[""], [], []]);
  });
});
