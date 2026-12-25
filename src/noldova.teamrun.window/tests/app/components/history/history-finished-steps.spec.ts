/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { HistoryView } from "../../../fixtures/history-view.fixture";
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
    const frames: (readonly unknown[])[] = [];
    let isOver = false;
    const watchAsync = async (): Promise<void> => {
      while (!isOver) {
        await HistoryView.renderedFrameAsync();
        frames.push([feed.shownTexts(row).join(), titles(), feed.all(live).length, top()]);
      }
    };
    const watching = watchAsync();
    await feed.putAsync(1, "m0", [...first, ...second, ...third, ...OrderedSteps.runs(6, "Write the notes", 0)], running, 0);
    isOver = true;
    await watching;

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
    const heights = [height()];
    let isOver = false;
    const watchAsync = async (): Promise<void> => {
      while (!isOver) {
        await HistoryView.renderedFrameAsync();
        heights.push(height());
      }
    };
    const watching = watchAsync();
    await feed.putAsync(1, "m0", [...first, ...OrderedSteps.ran(4, "Try the links", 0), SampleData.detail(6, DetailKind.Text, "All links work.")], running, 0);
    await Wait.until(() => expect(feed.shownTexts(".nol-markdown-paragraph").join()).toContain("All links work."));
    await feed.view.settleAsync();
    isOver = true;
    await watching;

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
    const frames: string[] = [];
    let isOver = false;
    const watchAsync = async (): Promise<void> => {
      while (!isOver) {
        await HistoryView.renderedFrameAsync();
        frames.push(...feed.shownTexts(".call-row .call-title").slice(2));
      }
    };
    const watching = watchAsync();
    await feed.putAsync(1, "m0", [...first, thought, ...OrderedSteps.runs(6, "Try the links", 0)], running, 0);
    await Wait.typed(() => feed.shownTexts(live).join(), "Try the links");
    isOver = true;
    await watching;

    expect(new Set(frames)).toEqual(new Set([thought.text]));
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
});
