/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";

describe("HistoryComponent with a line right under another line", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  const space = (): number => Required.of(feed.all("nol-teamrun-work-line .work-open")[0]).getBoundingClientRect().top
    - Required.of(feed.all("nol-teamrun-wake-line, nol-teamrun-reply-line").at(-1)).getBoundingClientRect().bottom;

  it.each([25, 26, 40])("keeps the same space between them once an earlier page made the lower one longer as when the chat is opened again, with %s messages in it", async count => {
    feed.holdEarlier().own("Go.", 0).fromWithNote("Bob", "The change is ready.", "Bob's chat was opened.", 1);
    for (let index = 0; index < count; index++)
      feed.from("Carol", "Look at this.", 2).replyWith(LineSteps.timed(LineSteps.ran, 2), 2);
    await feed.openAsync();
    await feed.readEarlierAsync();
    const first = space();
    await feed.reopenAsync();

    expect(first).toBeCloseTo(space(), 1);
  });
});
