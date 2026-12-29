/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, EventName, MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent left open while messages keep coming", () => {
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  const held = (): readonly number[] => Required.of(feed.view.store().historyOf("c1")).held.map(t => t.sequence);
  const receiveAsync = async (from: number, count: number): Promise<void> => {
    for (let sequence = from; sequence < from + count; sequence++) {
      feed.put(sequence, "m0", [SampleData.detail(0, DetailKind.Text, `Reply ${sequence}.`)], MessageStatus.Completed, sequence / 4);
      feed.context.emit(EventName.MessageCreated, feed.messageAt(sequence).toJson());
    }
    await feed.view.settleAsync();
  };

  it("holds at most the rows around its end, and shows the newest message", async () => {
    const most = Resources.historyHeldRows + 3 * Resources.messagePageSize;
    const count = Resources.historyHeldRows;
    feed.view.element().style.height = "200px";
    feed.own("Check the parts.", 0);
    for (let sequence = 1; sequence <= count; sequence++)
      feed.reply(`Reply ${sequence}.`, sequence / 4);
    await feed.tallRows().openAsync();
    await feed.readsToAsync(count - Resources.joinedRepliesReach);
    const read = held().length;
    const received = most - read + 10;

    await receiveAsync(count + 1, received);
    await receiveAsync(count + received + 1, 1);

    expect(read).toBeGreaterThan(Resources.joinedRepliesReach);
    expect(held().length).toBeLessThanOrEqual(most);
    expect(feed.messageIds().at(-1)).toBe(`m${count + received + 1}`);
  });

  it("keeps the rows of a line in view while another view of the chat reads its end, so the line still says the same", async () => {
    const count = 700;
    for (const name of ["Bob", "Ana"]) {
      for (let index = 0; index < count; index++)
        feed.from(name, `Update ${index} from ${name}.`, 0);
      feed.own(`Thanks, ${name}.`, 1);
    }
    await feed.openAsync();
    const whole = `${count} messages from Bob \u00b7 12:00 PM`;
    const lineOf = (): string | undefined => feed.lines()[0]?.replaceAll("\u202f", " ");
    await Wait.until(() => expect(lineOf()).toBe(whole));

    Required.of(feed.view.store().historyOf("c1")).knownAt(2 * count + 1);
    const receiving = receiveAsync(2 * count + 2, 10);
    const kept = held()[0];
    await receiving;

    expect([kept, held()[0], lineOf()]).toEqual([0, 0, whole]);
  });
});
