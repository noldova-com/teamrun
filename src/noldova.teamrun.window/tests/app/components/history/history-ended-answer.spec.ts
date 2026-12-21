/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

class EndedAnswer {
  public static readonly ask: number = 30;
  public static readonly answer: string = "It reads well. Round the elevation to whole metres.";
  public static readonly first: string = "The field is in.";

  public static text(sequence: number, text: string): MessageDetail {
    return SampleData.detail(sequence, DetailKind.Text, text);
  }

  public static step(sequence: number): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Command, "> npm test\npassed", { tool: "Bash", toolUseId: `t${sequence}` }, SampleData.timestamp);
  }

  public static ownRows(feed: OtherChatsFeed): OtherChatsFeed {
    for (let index = 0; index <= EndedAnswer.ask; index++)
      feed.own(`Message ${index}.\n\n${"A line of the message. ".repeat(12)}`, 0);
    return feed;
  }

  public static fromEnd(feed: OtherChatsFeed): number {
    const viewport = Required.of(feed.view.viewport());
    return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
  }

  public static shown(feed: OtherChatsFeed, sequence: number): readonly string[] {
    return [...feed.view.slotOf(sequence)?.querySelectorAll(".nol-markdown-view") ?? []]
      .filter(t => Object.isNull(t.closest("nol-teamrun-activity-block"))).map(t => t.textContent.trim());
  }
}

describe("HistoryComponent showing a reply's answer as it ends while the reader is scrolled up, with only a reply's last text shown", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = EndedAnswer.ownRows(new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true));
  });

  afterEach(() => feed.release());

  it("shows the answer of a reply with no step that ends while the reader is away from the end, the text it wrote as it ran", async () => {
    const sequence = EndedAnswer.ask + 1;
    feed.put(sequence, `m${EndedAnswer.ask}`, [EndedAnswer.text(0, EndedAnswer.answer)], MessageStatus.Running, 1);
    await feed.openAsync();
    await feed.scrollByAsync(-300);
    expect(EndedAnswer.fromEnd(feed)).toBeGreaterThan(120);

    await feed.putAsync(sequence, `m${EndedAnswer.ask}`, [EndedAnswer.text(0, EndedAnswer.answer)], MessageStatus.Completed, 1);

    await Wait.until(() => expect(EndedAnswer.shown(feed, sequence)).toEqual([EndedAnswer.answer]), MarkdownWait.coldImport);
    expect(EndedAnswer.fromEnd(feed)).toBeGreaterThan(120);
  });

  it("shows the answer of a reply with steps that ends while the reader is away from the end, and keeps its earlier text folded", async () => {
    const sequence = EndedAnswer.ask + 1;
    const running = [EndedAnswer.text(0, "Running the tests."), EndedAnswer.step(1), EndedAnswer.text(2, EndedAnswer.answer)];
    feed.put(sequence, `m${EndedAnswer.ask}`, running, MessageStatus.Running, 1);
    await feed.openAsync();
    await feed.scrollByAsync(-300);
    expect(EndedAnswer.fromEnd(feed)).toBeGreaterThan(120);

    await feed.putAsync(sequence, `m${EndedAnswer.ask}`, running, MessageStatus.Completed, 1);

    await Wait.until(() => expect(EndedAnswer.shown(feed, sequence)).toEqual([EndedAnswer.answer]), MarkdownWait.coldImport);
  });

  it("shows the answer of a reply inside a group under one name that ends while the reader is away from the end", async () => {
    const first = EndedAnswer.ask + 1;
    const second = first + 1;
    feed.put(first, `m${EndedAnswer.ask}`, [EndedAnswer.text(0, EndedAnswer.first)], MessageStatus.Completed, 1);
    feed.put(second, `m${EndedAnswer.ask}`, [EndedAnswer.text(0, EndedAnswer.answer)], MessageStatus.Running, 1);
    await feed.openAsync();
    await feed.scrollByAsync(-300);
    expect(EndedAnswer.fromEnd(feed)).toBeGreaterThan(120);

    await feed.putAsync(second, `m${EndedAnswer.ask}`, [EndedAnswer.text(0, EndedAnswer.answer)], MessageStatus.Completed, 1);

    await Wait.until(() => expect(feed.view.slotOf(second)?.textContent).toContain(EndedAnswer.answer), MarkdownWait.coldImport);
  });
});
