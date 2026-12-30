/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's lines with an icon in a reply", () => {
  const words = "All Claude Code teammates now use Work, because Home reached its usage limit and no other account had room.";
  const sizes: ReadonlyMap<string, TextSizeCase> = new Map([["the default text", TextSizeCase.default], ["large messages", TextSizeCase.default.withMessage(18)],
    ["a large interface", TextSizeCase.default.withInterface(18)]]);
  let feed: OtherChatsFeed;

  const boxOf = (selector: string): DOMRect => Required.of(feed.all(selector)[0]).getBoundingClientRect();
  const firstLineOf = (selector: string): DOMRect => {
    const range = document.createRange();
    range.selectNodeContents(Required.of(feed.all(selector)[0]));
    return Required.of(range.getClientRects()[0]);
  };
  const middleOf = (box: DOMRect): number => box.top + box.height / 2;
  const openAsync = async (width: string, size: string): Promise<void> => {
    feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, false).own("Check the release.", 0)
      .replyWith([new MessageDetail(0, DetailKind.Note, words, { source: "sustain" }, SampleData.timestamp), WorkingGroup.testing], 1, MessageStatus.Running);
    SizedChat.paint(Required.of(sizes.get(size)));
    await feed.openAsync();
    await feed.view.settleAsync();
  };

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  it.each(["900px", "20rem"].flatMap(width => [...sizes.keys()].map(size => ({ width, size }))))(
    "gives the line about a changed account the look of an activity row, its icon centered on its first line, $width wide with $size", async ({ width, size }) => {
      await openAsync(width, size);
      const look = (selector: string): readonly string[] => {
        const style = getComputedStyle(Required.of(feed.all(selector)[0]));
        return [style.color, style.fontSize, style.lineHeight];
      };
      const [icon, text] = [boxOf(".sustain-note-glyph"), firstLineOf(".sustain-note-text")];

      expect(look(".sustain-note-text")).toEqual(look(".activity-step-title"));
      expect(Math.abs(middleOf(icon) - middleOf(text))).toBeLessThan(1);
      AppearanceFixture.expectPixels(icon.left, boxOf(".activity-step-glyph").left);
      AppearanceFixture.expectPixels(text.left, firstLineOf(".activity-step-title").left);
      expect(boxOf(".sustain-note-text").height > text.height * 1.9).toBe(width === "20rem");
    });
});
