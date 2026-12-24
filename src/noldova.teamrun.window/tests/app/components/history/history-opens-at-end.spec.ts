/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatSearchHit, DetailKind, MessageStatus, MethodName, PersonFlag, WaitingMessagesPayload } from "@noldova/teamrun.protocol";

import { ReadingPosition } from "../../../../src/app/models/reading-position";
import { ConversationActions } from "../../../../src/app/services/conversation-actions";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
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

  const rowDrawnAsync = (id: string): Promise<void> => new Promise<void>(resolve => {
    const observer = new MutationObserver(() => {
      if (Object.isNull(feed.view.element().querySelector(`[data-message-id="${id}"]`)))
        return;
      observer.disconnect();
      resolve();
    });
    observer.observe(feed.view.element(), { childList: true, subtree: true, attributes: true });
  });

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
      expect(reply.beginsAtEnd()).toBe(true);
    }
  });

  it("draws the reply whole at once when the chat opens at the place the person left", async () => {
    feed.reply(long, 0);
    feed.view.store().rememberPosition("c1", new ReadingPosition("m1", 1, 3_000));
    const reply = new OpeningFrames(feed.view, "m1");

    const frames = await reply.recordAsync(async () => {
      await feed.openAsync();
      await wholeAsync(reply);
    });

    expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
  });

  for (const [kind, showAsync] of Object.entries({
    "a search found": (): Promise<void> => ConversationActions.show(feed.context, feed.view.store(),
      new ChatSearchHit("c1", "p1", "Chat", "m1", "Paragraph 0.", SampleData.timestamp, 1), "Paragraph 0."),
    "a flag names": (): Promise<void> => ConversationActions.showFlagAsync(feed.context, feed.view.store(),
      new PersonFlag("f1", "c1", null, "m1", 1, "Which trip?", SampleData.timestamp))
  }))
    for (const isDrawnFirst of [true, false]) {
      it(`draws the reply ${kind} whole at once, never to begin at its end, when it is known ${isDrawnFirst ? "after" : "before"} the chat's rows are drawn`, async () => {
        const waiting = new DeferredResponse();
        const answer = (): void => waiting.resolve(new WaitingMessagesPayload("c1", []).toJson());
        feed.reply(long, 0);
        feed.context.answer(MethodName.WaitingMessageList, () => waiting.promise);
        await feed.view.store().initialize();
        const reply = new OpeningFrames(feed.view, "m1");
        if (!isDrawnFirst)
          answer();

        const frames = await reply.recordAsync(async () => {
          const shown = showAsync();
          const opened = feed.openAsync();
          await wholeAsync(reply);
          answer();
          await Promise.all([shown, opened]);
        });

        expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
        expect(reply.beginsAtEnd()).toBe(false);
      });
    }

  for (const status of [MessageStatus.Pending, MessageStatus.Running])
    it(`begins the reply at its end when only a reply that has just begun stands below it, when the chat opens for the first time and again (${status})`, async () => {
      feed.reply(long, 0).replyWith([], 0, status);
      const reply = new OpeningFrames(feed.view, "m1");
      for (const open of [() => feed.openAsync(), () => feed.reopenAsync()]) {
        const frames = await reply.recordAsync(async () => {
          await open();
          await wholeAsync(reply);
        });

        expect(Required.of(frames[0]).paragraphs).toBeLessThan(count);
        expect(reply.beginsAtEnd()).toBe(true);
      }
    });

  it("draws the reply whole at once when a reply that already shows something stands below it", async () => {
    feed.reply(long, 0).replyWith([SampleData.detail(0, DetailKind.Text, "On it.")], 0, MessageStatus.Running);
    const reply = new OpeningFrames(feed.view, "m1");

    const frames = await reply.recordAsync(async () => {
      await feed.openAsync();
      await wholeAsync(reply);
    });

    expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
  });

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

  it("draws a reply that comes while the chat is still opening whole at once", async () => {
    feed.reply("Which trip?", 0).own("The ridge.", 1);
    const reply = new OpeningFrames(feed.view, "m3");
    let wasOpening = false;

    const frames = await reply.recordAsync(async () => {
      const drawn = rowDrawnAsync("m2");
      const opened = feed.openAsync();
      await drawn;
      wasOpening = !feed.view.list().isSettled();
      await Promise.all([opened, feed.putAsync(3, "m2", [SampleData.detail(0, DetailKind.Text, long)], MessageStatus.Completed, 1)]);
      await wholeAsync(reply);
    });

    expect(wasOpening).toBe(true);
    expect(new Set(frames.map(t => t.paragraphs))).toEqual(new Set([count]));
    expect(reply.beginsAtEnd()).toBe(false);
  });
});
