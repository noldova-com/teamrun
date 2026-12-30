/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageStatus } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { BubbleGap } from "../../../fixtures/bubble-gap.fixture";
import { FollowingCase } from "../../../fixtures/following-case.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

describe("the gap between a sent message's box and its buttons", () => {
  const words = "Skip the slow browser tests for now.";
  const places: ReadonlyMap<string, (feed: OtherChatsFeed) => OtherChatsFeed> = new Map([
    ["before a reply", feed => feed.own(words, 0).reply("Done.", 1)],
    ["before another sent message", feed => feed.own(words, 0).own("Then the rest.", 1)],
    ["at the chat's end", feed => feed.own("Go.", 0).reply("Done.", 1).own(words, 2)],
    ["sent into a running reply", feed => feed.own("Run the tests.", 0)
      .replyWith([SampleData.detail(0, DetailKind.Text, "I start now."), WorkingGroup.testing], 0, MessageStatus.Running).steer(words, 1, "m1")]
  ]);
  const endOf = (text: string): number => {
    const message = Required.of(feed.all("nol-message").find(t => t.textContent.includes(text)));
    return Required.of(message.closest("nol-teamrun-history-message")).getBoundingClientRect().bottom - message.getBoundingClientRect().bottom;
  };
  let feed: OtherChatsFeed;

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  describe.each([...places.keys()])("%s", place => {
    it.each([13, 18].flatMap(size => [ThemeMode.Light, ThemeMode.Dark].map(mode => ({ size, mode }))))(
      "is the small space to each button's fill, and what follows stands where it would without it, with text of $size: $mode", async ({ size, mode }) => {
        feed = Required.of(places.get(place))(new OtherChatsFeed("900px"));
        AppearanceFixture.apply(FixtureTheme.theme, mode);
        SizedChat.paint(TextSizeCase.default.withMessage(size));
        await feed.openAsync();
        const sent = (): HTMLElement | undefined => feed.all("nol-message.nol-message-bubble").find(t => t.textContent.includes(words));
        await Wait.until(() => expect(sent()?.querySelector(".nol-markdown-view")).toBeTruthy(), MarkdownWait.coldImport);
        await feed.view.settleAsync();
        const bubble = Required.of(sent());
        const box = Required.of(bubble.querySelector(".nol-message-content"));
        const footer = Required.of(bubble.querySelector(".nol-message-footer"));
        const buttons = [...footer.querySelectorAll("button.nol-icon-button")];
        const gap = BubbleGap.lengthIn(bubble, "var(--nol-space-1)");
        const kept = BubbleGap.lengthIn(bubble, "calc(var(--nol-icon-button-target) - var(--nol-space-2) - var(--nol-space-half))");

        expect([getComputedStyle(box).fontSize, getComputedStyle(document.documentElement).colorScheme]).toEqual([`${size}px`, mode.toLowerCase()]);
        expect(gap).toBeGreaterThan(2);
        expect(buttons.length).toBeGreaterThan(0);
        for (const button of buttons)
          AppearanceFixture.expectPixels(BubbleGap.of(box, button), gap);
        AppearanceFixture.expectPixels(bubble.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom, kept);
      });
  });

  it.each(FollowingCase.all.flatMap(next => [13, 18].map(size => ({ next, size }))))(
    "leaves a turn's space from the box to $next.name, more to a box so the buttons stay off it, with text of $size", async ({ next, size }) => {
      feed = new OtherChatsFeed("900px").own(words, 0);
      next.fill(feed);
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".nol-message-content .nol-markdown-view").length).toBeGreaterThan(1), MarkdownWait.coldImport);
      await feed.view.settleAsync();
      const bubble = Required.of(feed.all("nol-message.nol-message-bubble").find(t => t.textContent.includes(words)));
      const box = Required.of(bubble.querySelector(".nol-message-content")).getBoundingClientRect();
      const follows = feed.all(next.selector).filter(t => !bubble.contains(t));
      const top = Required.of(follows[0]).getBoundingClientRect().top;
      const text = Required.of(feed.all(".nol-markdown-view").find(t => !bubble.contains(t))).getBoundingClientRect();
      const bottoms = [...bubble.querySelectorAll(".nol-message-footer > *")].map(t => t.getBoundingClientRect().bottom);

      AppearanceFixture.expectPixels(top - box.bottom, BubbleGap.lengthIn(bubble, `calc(var(--nol-space-6) + ${next.more})`));
      expect(bottoms.length).toBeGreaterThan(0);
      if (next.isBox)
        expect(Math.max(...bottoms)).toBeLessThan(top);
      expect(Math.max(...bottoms)).toBeLessThan(text.top);
    });

  it("adds no space under a program's message, which has no box", async () => {
    feed = new OtherChatsFeed("900px").fromProgram("Nightly", "Look at the map.", 0).reply("Done.", 1).fromProgram("Deploy", "Look at the notes.", 2).own(words, 3);
    await feed.openAsync();
    await feed.view.settleAsync();

    AppearanceFixture.expectPixels(endOf("Look at the notes."), endOf("Look at the map."));
  });

  it("ends a chat under a program's message as under a reply", async () => {
    feed = new OtherChatsFeed("900px").own(words, 0).fromProgram("Deploy", "Look at the notes.", 1);
    await feed.openAsync();
    await feed.view.settleAsync();
    const row = Required.of(feed.all("nol-message").find(t => t.textContent.includes("Look at the notes.")));

    AppearanceFixture.expectPixels(endOf("Look at the notes."), BubbleGap.lengthIn(row, "var(--nol-space-3)"));
  });
});
