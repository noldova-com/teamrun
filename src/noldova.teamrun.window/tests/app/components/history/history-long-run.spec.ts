/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, EventName, MessageStatus } from "@noldova/teamrun.protocol";

import { WorkLines } from "../../../../src/app/models/work-lines";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("HistoryComponent with many replies joined under one name", () => {
  let feed: OtherChatsFeed;

  afterEach(() => {
    vi.restoreAllMocks();
    feed.release();
  });

  it("asks about each reply of the run once when one more joins, not once for each drawn row", async () => {
    const count = 80;
    feed = new OtherChatsFeed().own("Check the parts.", 0);
    feed.view.element().style.height = "1400px";
    for (let t = 1; t <= count; t++)
      feed.reply(`Reply ${t}.`, t);
    await feed.openAsync();
    await feed.view.settleAsync();
    const rows = feed.messageIds().length;
    const ask = vi.spyOn(WorkLines.prototype, "lineWith");
    feed.put(count + 1, "m0", [SampleData.detail(0, DetailKind.Text, "One more.")], MessageStatus.Completed, count + 1);
    feed.context.emit(EventName.MessageCreated, feed.messageAt(count + 1).toJson());
    await feed.view.settleAsync();

    expect(rows).toBeGreaterThan(30);
    expect(ask.mock.calls.length).toBeLessThan((count + rows) * 10);
  });
});
