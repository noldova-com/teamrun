/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, MessageDetail, MessageStatus, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a row for one step in an opened line", () => {
  const thought = (text: string, sequence: number = 0): MessageDetail => new MessageDetail(sequence, DetailKind.Reasoning, text, null, OtherChatsFeed.at(3));
  const looked = (sequence: number, minute: number): readonly MessageDetail[] => [new MessageDetail(sequence, DetailKind.Note, "ToolSearch (query)",
    { tool: "ToolSearch", input: { query: "select:Read" }, toolUseId: "t1" }, OtherChatsFeed.at(minute)),
    new MessageDetail(sequence + 1, DetailKind.Note, "", { toolUseId: "t1", isError: false }, OtherChatsFeed.at(minute))];
  const used = (tool: string, title: string): MessageDetail =>
    new MessageDetail(0, DetailKind.Note, `${tool}: list`, { tool, title, toolUseId: "b0" }, OtherChatsFeed.at(3));
  const edited = (input: JsonValue): MessageDetail =>
    new MessageDetail(0, DetailKind.FileChange, "Edit: a.ts", { tool: "Edit", title: "Edited a.ts", toolUseId: "b0", input }, OtherChatsFeed.at(3));
  const ended = (text: string = ""): MessageDetail => new MessageDetail(1, DetailKind.Note, text, { toolUseId: "b0", isError: false }, OtherChatsFeed.at(3));
  const short = "The merge waits for main.";
  const long = "The merge waits for main. Once main is green, I'll merge it and run the tests again.";
  let feed: OtherChatsFeed;
  const rows = (): readonly HTMLElement[] => feed.all(".work-entry").slice(1);
  const openAsync = async (steps: readonly MessageDetail[], status: MessageStatus = MessageStatus.Running): Promise<void> => {
    feed = new OtherChatsFeed().from("Bob", "Is it merged?", 3).awaits("m1").put(1, "m0", steps, status, 3);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(rows().length).toBeGreaterThan(0), MarkdownWait.coldImport);
  };
  const shown = (): readonly unknown[] => {
    const row = Required.of(rows()[0]);
    return [PartReads.text(row, ".work-text > span"), row.querySelectorAll("button.work-row").length, row.querySelectorAll(".work-arrow").length];
  };

  afterEach(() => feed.release());

  it.each([MessageStatus.Running, MessageStatus.Completed])("shows a thought of one sentence as the row itself, with nothing to open, in a %s reply",
    async status => {
    await openAsync([thought(`**${short}**`)], status);

    expect(shown()).toEqual([short, 0, 0]);
  });

  it("opens a thought of one sentence only while the row cuts it", async () => {
    const wide = `The merge waits for ${"the next green run of main and ".repeat(8)}its tests.`;
    await openAsync([thought(wide)]);
    await Wait.until(() => expect(shown()).toEqual([wide, 1, 1]));
    await feed.clickAsync("button.work-row", 0);

    expect(PartReads.text(Required.of(rows()[0]), ".work-body")).toBe(wide);
  });

  it("shows a longer thought's first sentence, opens it to the whole thought in the sentence's place and closes it again", async () => {
    await openAsync([thought(long)]);
    const closed = shown();
    const top = Required.of(rows()[0]).getBoundingClientRect().top;
    await feed.clickAsync("button.work-row", 0);
    const row = Required.of(rows()[0]);
    await Wait.until(() => expect(PartReads.text(row, ".work-body")).toBe(long), MarkdownWait.coldImport);
    const said = PartReads.one(row, ".work-text");

    expect(closed).toEqual([short, 1, 1]);
    expect([row.getBoundingClientRect().top, getComputedStyle(said).visibility, row.querySelectorAll("nol-teamrun-activity-block").length])
      .toEqual([top, "hidden", 0]);
    await feed.clickAsync("button.work-row", 0);
    expect(shown()).toEqual(closed);
  });

  it.each([
    ["a command with its output", [...OrderedSteps.ran(0, "Merge it once green", 3)], MessageStatus.Completed, "Merge it once green", 1],
    ["a running command", [...OrderedSteps.runs(0, "Merge it once green", 3)], MessageStatus.Running, "Merge it once green", 1],
    ["a command without output", [...OrderedSteps.ran(0, "Merge it once green", 3).slice(0, 1), ended()], MessageStatus.Completed, "Merge it once green", 1],
    ["a read with its text", [used("Read", "Read the list"), ended("- main")], MessageStatus.Completed, "Read the list", 1],
    ["a read with no text", [used("Read", "Read the list"), ended()], MessageStatus.Completed, "Read the list", 0],
    ["a running read", [used("Read", "Read the list")], MessageStatus.Running, "Read the list", 0],
    ["an edit with its change", [edited({ file_path: "a.ts", old_string: "a", new_string: "b" }), ended()], MessageStatus.Completed, "Edited a.ts", 1],
    ["an edit with no change to show", [edited(null), ended()], MessageStatus.Completed, "Edited a.ts", 0],
    ["a running edit", [edited(null)], MessageStatus.Running, "Edited a.ts", 0],
    ["another tool with its answer", [used("WebSearch", "Search the web"), ended("One page.")], MessageStatus.Completed, "Search the web", 1],
    ["a running tool with nothing to show", looked(0, 3).slice(0, 1), MessageStatus.Running, "Used ToolSearch", 0],
    ["a tool with nothing to show", looked(0, 3), MessageStatus.Completed, "Used ToolSearch", 0]
  ] as const)("shows %s by its own title, with an arrow only when it opens to something", async (_, steps, status, title, arrows) => {
    await openAsync(steps, status);

    expect(shown()).toEqual([title, arrows, arrows]);
  });

  it("keeps a thought open as the next step joins its row", async () => {
    await openAsync([thought(long)]);
    await feed.clickAsync("button.work-row", 0);
    await feed.putAsync(1, "m0", [thought(long), ...OrderedSteps.ran(1, "Merge it once green", 3)], MessageStatus.Running, 3);
    await Wait.until(() => expect(shown()[0]).toBe("Ran 1 command, thought once"));
    const row = Required.of(rows()[0]);

    expect([...row.querySelectorAll(".call-row")].map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
    expect(PartReads.text(row, ".call-thought")).toBe(long);
  });

  it("opens every row that has an arrow to something to read, in the line and in its steps", async () => {
    const steps = [thought(long), OrderedSteps.said(1, "I'll merge it.\n\nThen I'll run the tests.", 3), ...OrderedSteps.ran(2, "Merge it once green", 4),
      OrderedSteps.said(4, "Done.", 5), ...looked(5, 5), thought(short, 7), OrderedSteps.said(8, "Next.", 6), thought(long, 9),
        ...OrderedSteps.ran(10, "Run the tests", 6),
      new MessageDetail(12, DetailKind.SubAgent, "Read the list", new SubAgent("s1", "Explore", "Read the list", null,
        SubAgentStatus.Completed, false, 1, 10, 1_000,
        "It's right.").toJson(), OtherChatsFeed.at(6))];
    await openAsync(steps, MessageStatus.Completed);
    const seen = new Set<HTMLElement>();
    const closed = (): HTMLElement | undefined => feed.all(".work-entries :is(button.work-row, button.call-row, .nol-tool-call-toggle)[aria-expanded=false]")
      .find(t => !seen.has(t));
    for (let row = closed(); !Object.isUndefined(row); row = closed()) {
      const title = row.textContent;
      seen.add(row);
      const holder = Required.of(row.parentElement);
      const before = holder.textContent.length;
      row.click();
      await feed.view.settleAsync();
      await Wait.until(() => {
        const body = Required.of(holder.querySelector<HTMLElement>(":scope > :is(.work-body, .call-body, .nol-tool-call-body)"));
        expect([title, body.getBoundingClientRect().height > 8, body.textContent.trim().length > 0]).toEqual([title, true, true]);
      }, MarkdownWait.coldImport);
      expect(holder.textContent.length, title).toBeGreaterThan(before);
    }

    expect(seen.size).toBeGreaterThanOrEqual(6);
  });
});
