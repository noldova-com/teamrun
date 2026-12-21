/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { LastTextCase } from "../../../fixtures/last-text-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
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
});
