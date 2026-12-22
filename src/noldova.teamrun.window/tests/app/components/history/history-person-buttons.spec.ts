/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TextCover } from "../../../fixtures/text-cover.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

describe("the buttons of a person's own message", () => {
  const short = "Skip the slow browser tests for now.";
  const long = `${short} Then list every failure with its file and its line, the slowest ten tests, and what you would fix first. `.repeat(3).trim();
  const working = (feed: OtherChatsFeed, text: string): OtherChatsFeed => feed.own("Run the tests.", 0)
    .replyWith([SampleData.detail(0, DetailKind.Text, "I start now."), WorkingGroup.testing], 0, MessageStatus.Running).steer(text, 1, "m1");
  const places: ReadonlyMap<string, (feed: OtherChatsFeed, text: string) => OtherChatsFeed> = new Map([
    ["sent on its own", (feed, text) => feed.own(text, 0)],
    ["answered", (feed, text) => feed.own(text, 0).reply("Done.", 1)],
    ["steered into a running reply", working],
    ["steered into a reply that went on", (feed, text) => working(feed, text).put(1, "m0", [SampleData.detail(0, DetailKind.Text, "I start now."), WorkingGroup.tested,
      new MessageDetail(2, DetailKind.Text, `They pass. ${long}`, null, new Date(2026, 11, 13, 12, 2).toISOString())], MessageStatus.Completed, 0)]
  ]);
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  describe.each([...places.keys()])("%s", place => {
    describe.each([["wide", "900px"], ["narrow", "360px"]])("in a %s chat", (_, width) => {
      it.each([
        ["one line", short, ThemeMode.Light], ["one line", short, ThemeMode.Dark], ["many lines", long, ThemeMode.Light], ["many lines", long, ThemeMode.Dark]
      ])("stand under its box in the row of its time, over no text, with %s: %s, %s", async (_lines, text, mode) => {
        feed = Required.of(places.get(place))(new OtherChatsFeed(width), text);
        AppearanceFixture.apply(FixtureTheme.theme, mode);
        await feed.openAsync();
        const bubble = (): HTMLElement | undefined => feed.all("nol-message.nol-message-bubble").findLast(t => t.textContent.includes(short));
        await Wait.until(() => expect(bubble()?.querySelector(".nol-markdown-view")).toBeTruthy(), MarkdownWait.coldImport);
        await feed.view.settleAsync();
        const shown = Required.of(bubble());
        const texts = feed.all(".nol-markdown-view");
        const buttons = [...shown.querySelectorAll(".nol-message-footer button")];

        expect(TextCover.lineCountOf(Required.of(shown.querySelector(".nol-markdown-view"))) > 1).toBe(text === long || width === "360px");
        expect(buttons.length).toBeGreaterThan(0);
        expect(buttons.map(t => TextCover.isUnder(t, Required.of(shown.querySelector(".nol-message-content"))))).toEqual(buttons.map(() => true));
        expect(TextCover.areInOneRow([...buttons, Required.of(shown.querySelector(".nol-message-footer time"))])).toBe(true);
        expect(TextCover.of(buttons, texts)).toEqual([]);
      });
    });
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("stand and look the same under a steered message as under an ordinary one: %s", async mode => {
    feed = working(new OtherChatsFeed("900px"), short);
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all("nol-message.nol-message-bubble .nol-markdown-view").length).toBe(2), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const lookOf = (bubble: HTMLElement): object => {
      const box = Required.of(bubble.querySelector(".nol-message-content")).getBoundingClientRect();
      const time = Required.of(bubble.querySelector(".nol-message-footer time"));
      const row = [...bubble.querySelectorAll(".nol-message-footer button"), time].map(t => t.getBoundingClientRect());
      const round = (value: number): number => Math.round(value * 10) / 10;
      return {
        boxHeight: round(box.height),
        fromBox: row.map(t => round((t.top + t.bottom) / 2 - box.bottom)),
        gaps: row.slice(1).map((t, index) => round(t.left - Required.of(row[index]).right)),
        sizes: row.slice(0, -1).map(t => [round(t.width), round(t.height)]),
        timeEnd: round(box.right - Required.of(row.at(-1)).right),
        timeSize: getComputedStyle(time).fontSize,
        timeColor: getComputedStyle(time).color
      };
    };
    const [ordinary, steered] = feed.all("nol-message.nol-message-bubble");

    expect(Required.of(steered).closest(".steered-message")).not.toBeNull();
    expect(Required.of(ordinary).closest(".steered-message")).toBeNull();
    expect(Required.of(ordinary).querySelectorAll(".nol-message-footer button").length).toBeGreaterThan(0);
    expect(lookOf(Required.of(steered))).toEqual(lookOf(Required.of(ordinary)));
  });
});
