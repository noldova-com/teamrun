/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { StepsGroup } from "../../../fixtures/steps-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with steps in every place of a group of replies", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    feed.view.element().style.height = "200000px";
  });

  afterEach(() => feed.release());

  it.each([true, false].flatMap(isLastTextOnly => [false, true].flatMap(isRunning => StepsGroup.kinds.map(first => ({
    isLastTextOnly, isRunning, first, setting: isLastTextOnly ? "only the last text" : "every text", state: isRunning ? "running" : "ended"
  })))))("opens every step of a group that starts with $first, whatever the next two replies are, from what is shown, and gives no reply under a line a time row, with $setting and the last reply $state",
    async ({ isLastTextOnly, isRunning, first }) => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
      const groups: StepsGroup[] = [];
      for (const second of StepsGroup.kinds)
        for (const third of StepsGroup.kinds)
          groups.push(new StepsGroup(feed, [first, second, third], isRunning, groups));
      await feed.openAsync();
      await StepsGroup.openAllAsync(feed, groups);

      expect(groups.flatMap(t => t.unreachedIn(feed, groups))).toEqual([]);
      expect(feed.all(".nol-message-header").filter(t => t.checkVisibility() && t.querySelector(".nol-message-author")?.checkVisibility() !== true)).toEqual([]);
    });
});
