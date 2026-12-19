/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with a reply's time worked and status on its name row", () => {
  const row = "[data-message-id=m1] .nol-message-header";
  const worked = Resources.formatWorkedFor(Resources.formatDuration(1_000));
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  const shownAsync = async (width: string, status: MessageStatus, isLastTextOnly: boolean): Promise<readonly [HTMLElement, HTMLElement]> => {
    feed.view.element().style.width = width;
    const note = new MessageDetail(0, DetailKind.Note, "TeamRun stopped this reply.", null, OtherChatsFeed.at(0));
    await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Start the dev server.", 0).put(1, "m0", [note], status, 0, "Claude Code \u00b7 Work").openAsync();
    return [Required.of(feed.all(`${row} .name-text`)[0]), Required.of(feed.all(`${row} .header-chip .nol-chip-text`)[0])];
  };
  const isWhole = (part: HTMLElement): boolean => {
    const box = part.getBoundingClientRect();
    return box.width > 0 && part.scrollWidth <= part.clientWidth && box.right <= feed.view.element().getBoundingClientRect().right;
  };

  describe.each([true, false])("with only the last text shown: %s", isLastTextOnly => {
    it.each([MessageStatus.Interrupted, MessageStatus.Cancelled, MessageStatus.Failed].flatMap(status => ["260px", "320px", "374px", "426px", "480px"].map(width => [status, width] as const)))(
      "shows the status %s and the time worked whole in a chat %s wide", async (status, width) => {
        const [text, chip] = await shownAsync(width, status, isLastTextOnly);

        expect([isWhole(text), isWhole(chip), [worked, Resources.shortWorkOf(worked)].includes(text.textContent)]).toEqual([true, true, true]);
      });

    it("keeps the name, the time, the full time worked and the status on one line in a chat of a normal width", async () => {
      const [text, chip] = await shownAsync("900px", MessageStatus.Interrupted, isLastTextOnly);
      const middles = [".nol-message-author", ".nol-message-time", ".name-text", ".header-chip"].map(t => Required.of(feed.all(`${row} ${t}`)[0]).getBoundingClientRect())
        .map(t => (t.top + t.bottom) / 2);

      expect([text.textContent, isWhole(text), isWhole(chip)]).toEqual([worked, true, true]);
      expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(2);
      expect(chip.getBoundingClientRect().left - text.getBoundingClientRect().right).toBeLessThan(120);
    });
  });

  it("keeps the time of a running reply and its Stop whole beside the name in a narrow chat", async () => {
    feed.view.element().style.width = "320px";
    await feed.own("Run the tests.", 0).put(1, "m0", [WorkingGroup.command("Run the tests")], MessageStatus.Running, 0, "Claude Code \u00b7 Work").openAsync();
    const [text, stop] = [".name-text", ".cancel"].map(t => Required.of(feed.all(`${row} ${t}`)[0]));

    expect([isWhole(Required.of(text)), isWhole(Required.of(stop))]).toEqual([true, true]);
  });
});
