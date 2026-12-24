/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageStatus } from "@noldova/teamrun.protocol";

import { ReadingPosition } from "../../../../src/app/models/reading-position";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OpeningFrames } from "../../../fixtures/opening-frames.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a very long last reply", () => {
  const count = 600;
  const long = Array.from({ length: count }, (_, index) => `Paragraph ${index}. ${"A line of the reply. ".repeat(4)}`).join("\n\n");
  let feed: OtherChatsFeed;

  beforeEach(() => feed = new OtherChatsFeed().own("Plan the trip.", 0));

  afterEach(() => feed.release());

  const wholeAsync = (frames: OpeningFrames): Promise<void> =>
    Wait.until(() => expect(frames.frame().map(t => t.paragraphs)).toEqual([count]), MarkdownWait.coldImport);

  it("shows the reply's end first and fills in the rest above it, with the end in its place, when the chat opens for the first time and again", async () => {
    feed.reply(long, 0);
    const reply = new OpeningFrames(feed.view, "m1");
    for (const open of [() => feed.openAsync(), () => feed.reopenAsync()]) {
      const frames = await reply.recordAsync(async () => {
        await open();
        await wholeAsync(reply);
      });

      expect(Required.of(frames[0]).paragraphs).toBeLessThan(count);
      expect(Math.max(...frames.map(t => t.end)) - Math.min(...frames.map(t => t.end))).toBeLessThan(1);
      expect(Math.abs(feed.view.fromEnd())).toBeLessThan(1);
    }
  });

  for (const [kind, prepare] of Object.entries({
    "at the place the person left": (): void => feed.view.store().rememberPosition("c1", new ReadingPosition("m1", 1, 3_000)),
    "at the reply a search found": (): void => feed.view.store().focusMessage(new MessageFocus("c1", "m1", 1))
  })) {
    it(`draws the reply whole at once when the chat opens ${kind}`, async () => {
      feed.reply(long, 0);
      prepare();
      const reply = new OpeningFrames(feed.view, "m1");

      const frames = await reply.recordAsync(async () => {
        await feed.openAsync();
        await wholeAsync(reply);
      });

      expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
    });
  }

  it("draws a long reply above the last one whole at once", async () => {
    feed.reply(long, 0).own("Thanks.", 1).reply("You're welcome.", 1);
    const reply = new OpeningFrames(feed.view, "m1");

    const frames = await reply.recordAsync(async () => {
      await feed.openAsync();
      await wholeAsync(reply);
    });

    expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
  });

  it("draws a reply that comes once the chat is open whole at once", async () => {
    feed.reply("Which trip?", 0).own("The ridge.", 1);
    await feed.openAsync();
    const reply = new OpeningFrames(feed.view, "m3");

    const frames = await reply.recordAsync(async () => {
      await feed.putAsync(3, "m2", [SampleData.detail(0, DetailKind.Text, long)], MessageStatus.Completed, 1);
      await wholeAsync(reply);
    });

    expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
  });
});
