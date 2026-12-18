/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { ContentClip, DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";

export class LineActions {
  public static readonly paragraphs: readonly string[] = Array.from({ length: 40 }, (_, index) => `Paragraph ${String(index)} of the answer.`);
  public static readonly whole: string = LineActions.paragraphs.join("\n\n");
  public static readonly shown: string = LineActions.paragraphs.slice(0, 3).join("\n\n");

  public static cut(sequence: number): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Text, LineActions.shown, null, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["text"]), LineActions.whole.length)]);
  }

  public static clipboard(): ClipboardWriterFixture {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    return writer;
  }

  public static linesOf(feed: OtherChatsFeed): readonly string[] {
    return feed.all("nol-teamrun-work-line .work-words").map(t => [...t.children].map(part => part.textContent).join(" "));
  }

  public static queue(feed: OtherChatsFeed): void {
    for (let index = 0; index < 3; index++)
      feed.from("Bob", `Ping ${String(index)}?`, index).reply(".", index);
    feed.put(7, "m5", [], MessageStatus.Pending, 3);
  }

  public static gapBetween(feed: OtherChatsFeed, selector: string): number {
    const [first, second] = feed.all(selector).map(t => t.getBoundingClientRect());
    return Required.of(second).top - Required.of(first).bottom;
  }
}
