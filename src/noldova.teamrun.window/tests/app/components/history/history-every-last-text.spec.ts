/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { FoldContent } from "../../../fixtures/fold-content.fixture";
import { FoldGroup } from "../../../fixtures/fold-group.fixture";
import { LastTextCase } from "../../../fixtures/last-text-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { MarkerCase } from "../../../fixtures/marker-case.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with every reply's last text", () => {
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  const worked = (sequence: number, minute: number): readonly MessageDetail[] => [SampleData.detail(0, DetailKind.Text, `Early ${sequence}.`),
    new MessageDetail(1, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `b${sequence}` }, OtherChatsFeed.at(minute)),
    SampleData.detail(2, DetailKind.Text, `Last ${sequence}.`)];
  const groups = [
    new LastTextCase("one reply", t => t.own("Plan the trip.", 0), 1, false),
    new LastTextCase("replies the person started", t => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0).own("And the bus?", 1), 3, false),
    new LastTextCase("replies other chats' messages woke", t => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .from("Bob", "The ridge is closed.", 1).put(3, "m2", worked(3, 1), MessageStatus.Completed, 1).from("Carol", "Parking is free.", 2), 5, true),
    new LastTextCase("mixed replies", t => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .woken(["Bob"], 1).put(3, "m2", worked(3, 1), MessageStatus.Completed, 1).from("Carol", "Parking is free.", 2), 5, true)
  ];
  const textsOf = (selector: string): readonly string[] => feed.all(`${selector} .nol-markdown-view`).filter(t => t.checkVisibility()).map(t => t.textContent.trim());
  const shown = (): readonly string[] => textsOf("nol-teamrun-history-message:not(.from-person)");
  const lastOf = (sequence: number, isLastTextOnly: boolean): readonly string[] => isLastTextOnly ? [`Last ${sequence}.`] : [`Early ${sequence}.`, `Last ${sequence}.`];

  it.each(groups.flatMap(group => [true, false].map(isLastTextOnly => ({ group, isLastTextOnly }))))(
    "keeps the last text of each of $group.name in view while the last one runs and once it ends, with only the last text shown $isLastTextOnly",
    async ({ group, isLastTextOnly }) => {
      const { last } = group;
      feed = group.build(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly));
      await feed.openAsync();
      await feed.putAsync(last, `m${last - 1}`, worked(last, 3), MessageStatus.Running, 3);
      await Wait.until(() => expect(feed.all(".running-dot").some(t => t.checkVisibility())).toBe(true), MarkdownWait.coldImport);
      await feed.view.settleAsync();
      const finished = [1, 3].filter(t => t < last);
      const active = Required.of(feed.all(group.isOnLine ? "nol-teamrun-line-work .work-words" : `[data-message-id=m${last}]`)[0]).innerText;
      const running = [textsOf(`nol-teamrun-history-message:not(.from-person):not([data-message-id=m${last}])`),
        [`Early ${last}.`, `Last ${last}.`].filter(t => active.includes(t))];
      await feed.putAsync(last, `m${last - 1}`, worked(last, 3), MessageStatus.Completed, 3);

      expect(running).toEqual([finished.flatMap(t => lastOf(t, isLastTextOnly)), group.isOnLine ? [`Last ${last}.`] : lastOf(last, isLastTextOnly)]);
      await Wait.until(() => expect(shown()).toEqual([...finished, last].flatMap(t => lastOf(t, isLastTextOnly))), MarkdownWait.coldImport);
    });

  it.each([new LastTextCase("other chats' messages", t => t.from("Bob", "The ridge is closed.", 1), 34, true),
    new LastTextCase("other chats' answers", t => t.woken(["Bob"], 1), 34, true)])(
    "shows every last text of a group that $name woke once the reader comes back, when its replies ended while they were scrolled up", async group => {
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true);
      for (let index = 0; index <= 30; index++)
        feed.own(`Message ${index}.\n\n${"A line of the message. ".repeat(12)}`, 0);
      group.build(feed.put(31, "m30", worked(31, 0), MessageStatus.Completed, 0)).put(33, "m32", worked(33, 1), MessageStatus.Running, 1);
      await feed.openAsync();
      await feed.scrollByAsync(-300);
      const viewport = Required.of(feed.view.viewport());
      const fromEnd = (): number => viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      const away = [fromEnd()];
      await feed.putAsync(33, "m32", worked(33, 1), MessageStatus.Completed, 1);
      await feed.putAsync(34, "m32", worked(34, 2), MessageStatus.Running, 2);
      await feed.putAsync(34, "m32", worked(34, 2), MessageStatus.Completed, 2);
      away.push(fromEnd());
      await feed.scrollToEndAsync();

      expect(Math.min(...away)).toBeGreaterThan(120);
      await Wait.until(() => expect(shown()).toEqual(["Last 31.", "Last 33.", "Last 34."]), MarkdownWait.coldImport);
    });

  it.each([{ kind: "an earlier text", earlier: ["The bridge is closed."], expected: ["Last 1.", "The bridge is closed.", "Merged."] },
    { kind: "no other text", earlier: [], expected: ["Last 1.", "Merged."] }])(
    "shows a woken reply that ends with a text listed as empty by its last useful text when it has $kind", async ({ earlier, expected }) => {
      const details = [...earlier.map(t => SampleData.detail(0, DetailKind.Text, t)),
        new MessageDetail(1, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "b3" }, OtherChatsFeed.at(1)), SampleData.detail(2, DetailKind.Text, ".")];
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]).own("Plan the trip.", 0)
        .put(1, "m0", worked(1, 0), MessageStatus.Completed, 0).from("Bob", "The ridge is closed.", 1).put(3, "m2", details, MessageStatus.Completed, 1)
        .from("Carol", "Parking is free.", 2).put(5, "m4", [SampleData.detail(0, DetailKind.Text, "Merged.")], MessageStatus.Completed, 2);
      await feed.openAsync();

      await Wait.until(() => expect(shown()).toEqual(expected), MarkdownWait.coldImport);
    });

  const said = ["The bridge is closed."];
  const markers = [
    new MarkerCase("a direct reply", (t, marked) => t.own("Plan the trip.", 0).put(1, "m0", marked, MessageStatus.Completed, 1), said, said),
    new MarkerCase("a direct reply with nothing else to say", (t, marked) => t.own("Plan the trip.", 0).put(1, "m0", marked, MessageStatus.Completed, 1), [], []),
    new MarkerCase("a joined reply", (t, marked) => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .put(2, "m0", marked, MessageStatus.Completed, 1), said, ["Last 1.", ...said]),
    new MarkerCase("a woken reply", (t, marked) => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .from("Bob", "The ridge is closed.", 1).put(3, "m2", marked, MessageStatus.Completed, 1).from("Carol", "Parking is free.", 2)
      .put(5, "m4", [SampleData.detail(0, DetailKind.Text, "Merged.")], MessageStatus.Completed, 2), said, ["Last 1.", ...said, "Merged."]),
    new MarkerCase("a reply in a mixed group", (t, marked) => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .woken(["Bob"], 1).put(3, "m2", marked, MessageStatus.Completed, 1).own("And the bus?", 2)
      .put(5, "m4", [SampleData.detail(0, DetailKind.Text, "Merged.")], MessageStatus.Completed, 2), said, ["Last 1.", ...said, "Merged."])
  ];

  it.each(markers.flatMap(group => [1, 2].map(count => ({ group, count }))))(
    "shows $group.name that ends with $count texts listed as empty by its last text that isn't listed, with only the last text shown", async ({ group, count }) => {
      const step = (sequence: number): MessageDetail =>
        new MessageDetail(sequence, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `c${sequence}` }, OtherChatsFeed.at(1));
      const ends = Array.from({ length: count }, (_, index) => [step(2 * index + 1), SampleData.detail(2 * index + 2, DetailKind.Text, ".")]).flat();
      const marked = [...group.earlier.map(t => SampleData.detail(0, DetailKind.Text, t)), ...ends];
      feed = group.build(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]), marked);
      await feed.openAsync();

      await Wait.until(() => expect(shown()).toEqual(group.shown), MarkdownWait.coldImport);
      expect(feed.all(".nol-markdown-view").filter(t => t.checkVisibility()).map(t => t.textContent.trim())).not.toContain(".");
    });

  const sure = [SampleData.detail(0, DetailKind.Text, "Sure.")];
  const foldGroups = [
    new FoldGroup("a direct reply", (t, details) => t.own("Plan the trip.", 0).put(1, "m0", details, MessageStatus.Completed, 1)),
    new FoldGroup("a joined reply", (t, details) => t.own("Plan the trip.", 0).put(1, "m0", sure, MessageStatus.Completed, 0)
      .put(2, "m0", details, MessageStatus.Completed, 1)),
    new FoldGroup("a woken reply", (t, details) => t.own("Plan the trip.", 0).put(1, "m0", sure, MessageStatus.Completed, 0)
      .from("Bob", "The ridge is closed.", 1).put(3, "m2", details, MessageStatus.Completed, 1), true),
    new FoldGroup("a reply in a mixed group", (t, details) => t.own("Plan the trip.", 0).put(1, "m0", sure, MessageStatus.Completed, 0)
      .woken(["Bob"], 1).put(3, "m2", details, MessageStatus.Completed, 1).own("And the bus?", 2)
      .put(5, "m4", sure, MessageStatus.Completed, 2), true)
  ];
  const ran = new MessageDetail(1, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "f1" }, OtherChatsFeed.at(1));
  const contents = [
    new FoldContent("texts only", [SampleData.detail(0, DetailKind.Text, "Early."), SampleData.detail(2, DetailKind.Text, "Last.")], ["Early."]),
    new FoldContent("steps only", [ran], ["Ran a command"], ["npm test"]),
    new FoldContent("texts and steps", [SampleData.detail(0, DetailKind.Text, "Early."), ran, SampleData.detail(2, DetailKind.Text, "Last.")], ["Early.", "Ran a command"])
  ];
  const readable = (): string => feed.all("nol-teamrun-history-message, nol-teamrun-work-line").map(t => t.innerText).join("\n");

  it.each(foldGroups.flatMap(group => contents.map(content => ({ group, content }))))(
    "lets the reader open what $group.name with $content.name folds, with only the last text shown", async ({ group, content }) => {
      feed = group.build(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true), content.details);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".name-work .activity-toggle, .work-open").some(t => t.checkVisibility())).toBe(true), MarkdownWait.coldImport);
      const before = readable();
      for (let depth = 0; depth < 3; depth++) {
        for (const toggle of feed.all(".name-work .activity-toggle[aria-expanded=false], .work-open[aria-expanded=false], .work-row[aria-expanded=false]")
          .filter(t => t.checkVisibility()))
          toggle.click();
        await feed.view.settleAsync();
      }

      expect(before).not.toContain("Early.");
      const folded = group.isLined ? content.lined : content.folded;
      await Wait.until(() => expect(folded.filter(t => readable().includes(t))).toEqual(folded), MarkdownWait.coldImport);
    });
});
