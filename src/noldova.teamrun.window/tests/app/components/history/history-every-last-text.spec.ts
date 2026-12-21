/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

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
  const groups: Readonly<Record<string, (feed: OtherChatsFeed) => OtherChatsFeed>> = {
    "one reply": t => t.own("Plan the trip.", 0),
    "replies the person started": t => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0).own("And the bus?", 1),
    "replies other chats' messages woke": t => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .from("Bob", "The ridge is closed.", 1).put(3, "m2", worked(3, 1), MessageStatus.Completed, 1).from("Carol", "Parking is free.", 2),
    "mixed replies": t => t.own("Plan the trip.", 0).put(1, "m0", worked(1, 0), MessageStatus.Completed, 0)
      .woken(["Bob"], 1).put(3, "m2", worked(3, 1), MessageStatus.Completed, 1).from("Carol", "Parking is free.", 2)
  };
  const shown = (): readonly string[] => feed.all("nol-teamrun-history-message:not(.from-person) .nol-markdown-view")
    .filter(t => t.checkVisibility()).map(t => t.textContent.trim());

  const cases = Object.keys(groups).flatMap((t, index) => [true, false].map<[string, number, boolean]>(u => [t, [1, 3, 5, 5][index] ?? 0, u]));

  it.each(cases)("keeps the last text of each of %s in view once the group ends, and every last text shown while it ran (%i messages before the last reply), with only the last text shown %s",
    async (kind, last, isLastTextOnly) => {
      feed = Required.of(groups[kind])(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly));
      await feed.openAsync();
      await feed.putAsync(last, `m${last - 1}`, worked(last, 3), MessageStatus.Running, 3);
      await Wait.until(() => expect(feed.all(".nol-markdown-view").some(t => t.checkVisibility())).toBe(true), MarkdownWait.coldImport);
      await feed.view.settleAsync();
      const running = shown();
      await feed.putAsync(last, `m${last - 1}`, worked(last, 3), MessageStatus.Completed, 3);

      const replies = [1, 3, 5].filter(t => t <= last);
      const expected = replies.flatMap(t => isLastTextOnly ? [`Last ${t}.`] : [`Early ${t}.`, `Last ${t}.`]);
      await Wait.until(() => expect(shown()).toEqual(expected), MarkdownWait.coldImport);
      expect(running.filter(t => !shown().includes(t))).toEqual([]);
    });
});
