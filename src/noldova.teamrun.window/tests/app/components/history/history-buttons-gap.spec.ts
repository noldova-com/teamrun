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
  const sent = "nol-message.nol-message-bubble .nol-message-content";
  const following: ReadonlyMap<string, readonly [string, string, (feed: OtherChatsFeed) => OtherChatsFeed]> = new Map([
    ["a reply", ["0px", ".nol-message-gutter > .nol-message-avatar", feed => feed.own(words, 0).reply("Done.", 1)]],
    ["another sent message", ["var(--nol-space-2)", sent, feed => feed.own(words, 0).own("Then the rest.", 0).own("And the docs.", 1)]],
    ["another sent message, later", ["var(--nol-space-2)", sent, feed => feed.own(words, 0).own("Then the rest.", 45)]]
  ]);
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

  it.each([...following.keys()].flatMap(next => [13, 18].map(size => ({ next, size }))))(
    "leaves a turn's space from the box to $next, more to a box so the buttons stay off it, with text of $size", async ({ next, size }) => {
      const [more, selector, fill] = Required.of(following.get(next));
      feed = fill(new OtherChatsFeed("900px"));
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".nol-message-content .nol-markdown-view").length).toBeGreaterThan(1), MarkdownWait.coldImport);
      await feed.view.settleAsync();
      const bubble = Required.of(feed.all("nol-message.nol-message-bubble").find(t => t.textContent.includes(words)));
      const box = Required.of(bubble.querySelector(".nol-message-content")).getBoundingClientRect();
      const follows = feed.all(selector).filter(t => !bubble.contains(t));
      const top = Required.of(follows[0]).getBoundingClientRect().top;
      const text = Required.of(feed.all(".nol-markdown-view").find(t => !bubble.contains(t))).getBoundingClientRect();
      const bottoms = [...bubble.querySelectorAll(".nol-message-footer > *")].map(t => t.getBoundingClientRect().bottom);

      AppearanceFixture.expectPixels(top - box.bottom, BubbleGap.lengthIn(bubble, `calc(var(--nol-space-6) + ${more})`));
      expect(bottoms.length).toBeGreaterThan(0);
      if (selector === sent)
        expect(Math.max(...bottoms)).toBeLessThan(top);
      expect(Math.max(...bottoms)).toBeLessThan(text.top);
    });
});
