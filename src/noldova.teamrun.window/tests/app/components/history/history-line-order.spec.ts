/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { BackgroundTask, BackgroundTaskStatus, ChatSearchHit, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a reply's rows in the order they happened", () => {
  const { worked } = OrderedSteps;
  const before = ["12:03 PM | From Bob · Are the links right?", "12:03 PM | Check the list", "12:03 PM | The list is right.", "12:04 PM | Ran 2 commands",
    "12:10 PM | One link is old."];
  let feed: OtherChatsFeed;
  const entries = (): readonly string[] => feed.lines().slice(1);
  const openAsync = async (): Promise<void> => {
    await feed.openAsync();
    await feed.clickAsync(".work-open");
  };
  const marked = (): readonly string[] => feed.all(".work-entry").filter(t => !Object.isNull(t.querySelector(".work-mark.running")))
    .map(t => Required.of(t.querySelector(".work-text > span:first-child")).textContent.trim());

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).from("Bob", "Are the links right?", 3);
  });

  afterEach(() => feed.release());

  it("puts the steps before, between and after two texts in rows of their own, and the running one last", async () => {
    feed.put(1, "m0", [...worked, ...OrderedSteps.runs(8, "Mend the link", 10)], MessageStatus.Running, 3);
    await openAsync();

    expect(entries().slice(0, -1)).toEqual(before);
    expect([entries().at(-1)?.startsWith("12:10 PM | Mend the link"), marked()]).toEqual([true, ["Mend the link"]]);
  });

  it("puts a step that starts right after a text in the last row, and keeps it there as the next steps join it", async () => {
    feed.put(1, "m0", worked, MessageStatus.Running, 3);
    await openAsync();
    const shown = [entries()];
    await feed.putAsync(1, "m0", [...worked, ...OrderedSteps.runs(8, "Mend the link", 11)], MessageStatus.Running, 3);
    shown.push(entries().slice(0, -1));
    const running = marked();
    await feed.putAsync(1, "m0", [...worked, ...OrderedSteps.ran(8, "Mend the link", 11), ...OrderedSteps.runs(10, "Try it again", 12)],
      MessageStatus.Running, 3);

    expect(shown).toEqual([before, before]);
    expect([running, marked(), entries().length]).toEqual([["Mend the link"], ["Try it again"], before.length + 1]);
  });

  it("puts the steps around a note and a sent message in rows of their own", async () => {
    feed.put(1, "m0", [...OrderedSteps.ran(0, "Check the list", 3), new MessageDetail(2, DetailKind.Note, "The session was reset.", null, OtherChatsFeed.at(4)),
      ...OrderedSteps.ran(3, "Open the page", 5), ...SendSteps.sent(5, "Dan", OtherChatsFeed.at(6)), ...OrderedSteps.ran(7, "Try the links", 7),
      OrderedSteps.said(9, ".", 8)], MessageStatus.Completed, 3);
    await openAsync();

    expect(entries().map(t => t.split(" | ")[0])).toEqual(["12:03 PM", "12:03 PM", "12:04 PM", "12:05 PM", "12:06 PM", "12:07 PM"]);
    expect([1, 3, 5].map(t => entries()[t]?.split(" | ")[1])).toEqual(["Check the list", "Open the page", "Try the links"]);
  });

  it("keeps one row for a reply that wrote nothing between its steps", async () => {
    feed.put(1, "m0", [...OrderedSteps.ran(0, "Check the list", 3), ...OrderedSteps.ran(2, "Open the page", 4), ...OrderedSteps.ran(4, "Try the links", 9),
      OrderedSteps.said(6, ".", 10)], MessageStatus.Completed, 3);
    await openAsync();

    expect(entries()).toEqual(["12:03 PM | From Bob · Are the links right?", "12:03 PM | Ran 3 commands"]);
  });

  it("puts what runs now last among each reply's rows, for two replies that work in one line", async () => {
    feed.put(1, "m0", [...worked, ...OrderedSteps.runs(8, "Mend the link", 11)], MessageStatus.Running, 3).from("Alice", "And the pictures?", 4)
      .put(3, "m2", [...OrderedSteps.ran(0, "List the pictures", 5), OrderedSteps.said(2, "Two are missing.", 12), ...OrderedSteps.runs(3, "Find them", 13)],
        MessageStatus.Running, 4);
    await openAsync();

    expect(marked()).toEqual(["Mend the link", "Find them"]);
    expect(entries().slice(-3).map(t => t.split(" | ")[0])).toEqual(["12:11 PM", "12:12 PM", "12:13 PM"]);
  });

  it("keeps a running background command at the time it started, and the running step last, both with their dot", async () => {
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([new BackgroundTask("b1", "c1", "m1", "claude", "npm run build",
      BackgroundTaskStatus.Running, null, OtherChatsFeed.at(4), null, "")]));
    feed.put(1, "m0", [...worked, ...OrderedSteps.runs(8, "Mend the link", 10)], MessageStatus.Running, 3);
    await openAsync();
    await Wait.until(() => expect(marked()).toEqual(["npm run build", "Mend the link"]));

    expect(entries().map(t => t.split(" | ")[0])).toEqual(["12:03 PM", "12:03 PM", "12:03 PM", "12:04 PM", "12:04 PM", "12:10 PM", "12:10 PM"]);
  });

  it("keeps an opened row open, and its words in place, as a step joins it and as a text closes it", async () => {
    const steps = [...worked, ...OrderedSteps.ran(8, "Mend the link", 10), ...OrderedSteps.runs(10, "Try it again", 11)];
    feed.put(1, "m0", steps, MessageStatus.Running, 3);
    await openAsync();
    await feed.clickAsync("button.work-row", feed.all("button.work-row").length - 1);
    const opened = (): readonly (string | null | number)[] => [Required.of(feed.all(".work-row").at(6)).getAttribute("aria-expanded"),
      Required.of(feed.all(".work-body")[0]).getBoundingClientRect().top];
    const shown = [opened()];
    const joined = [...worked, ...OrderedSteps.ran(8, "Mend the link", 10), ...OrderedSteps.ran(10, "Try it again", 11)];
    await feed.putAsync(1, "m0", joined, MessageStatus.Running, 3);
    shown.push(opened());
    await feed.putAsync(1, "m0", [...joined, OrderedSteps.said(12, "It works now.", 12), ...OrderedSteps.runs(13, "Save the page", 12)],
      MessageStatus.Running, 3);
    shown.push(opened());

    expect(shown[0]?.[0]).toBe("true");
    expect(shown).toEqual([shown[0], shown[0], shown[0]]);
    expect(marked()).toEqual(["Save the page"]);
  });

  it.each([true, false])("opens the row that holds a step another place names, with only the last text shown %s", async isLastTextOnly => {
    const steps = [...worked, ...OrderedSteps.ran(8, "Mend the link", 10), OrderedSteps.said(10, ".", 11)];
    feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).put(1, "m0", steps, MessageStatus.Completed, 3);
    await feed.openAsync();
    for (const [step, title] of [[5, "Ran 2 commands"], [8, "Mend the link"], [0, "Check the list"]] as const) {
      feed.view.store().showMessage(new ChatSearchHit("c1", "p1", "Chat", "m1", title, feed.messageAt(1).createdAt, step), null);
      await Wait.until(() => expect(feed.all(".work-entry-flashed .work-text").map(t => t.textContent.trim())).toEqual([title]), MarkdownWait.coldImport);
    }

    expect(feed.all(".work-open").map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
  });

  it.each([[true, ["12:03 PM | Check the list", "12:03 PM | The list is right.", "12:04 PM | Ran 2 commands"]], [false, []]] as const)(
    "lists the steps of a reply that stands under the line in their places with only its last text shown: %s", async (isLastTextOnly, steps) => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).put(1, "m0", worked, MessageStatus.Completed, 3);
      await openAsync();
      await Wait.until(() => expect(feed.rows()).toHaveLength(2), MarkdownWait.coldImport);

      expect(entries()).toEqual([before[0], ...steps]);
    });

  it("counts a reply's steps once in its line, wherever they stand", async () => {
    feed.release();
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["."]).own("Run the tests.", 0).reply("They run.", 0)
      .taskWake(".", 3, "m0", [...OrderedSteps.ran(1, "Check the list", 3), OrderedSteps.said(3, "The list is right.", 3),
        ...OrderedSteps.ran(4, "Open the page", 4)]);
    await openAsync();

    expect(feed.lines()[0]?.startsWith("Worked for 1s")).toBe(true);
    expect(entries().map(t => t.split(" | ")[1]?.split(" · ")[0])).toEqual(["Run the tests", "Check the list", "The list is right.", "Lead", "Open the page"]);
  });
});
