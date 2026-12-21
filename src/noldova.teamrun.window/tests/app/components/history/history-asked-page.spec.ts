/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent after a jump to a message whose page isn't read yet", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    for (let index = 0; index < 600; index++)
      feed.own(`Message ${index}.`, 0);
  });

  afterEach(() => feed.release());

  it.each([0, 20, 48, 99, 100, 149, 300])("reads the page with message %i first, before the pages around it", async sequence => {
    const reads: number[] = [];
    await feed.openAsync();
    feed.holdEarlier(t => reads.push(t.start) > 0);
    await feed.showAsync(sequence, `Message ${sequence}.`);
    await Wait.until(() => expect(reads).not.toEqual([]));

    expect(reads[0]).toBe(sequence - sequence % Resources.messagePageSize);
  });
});
