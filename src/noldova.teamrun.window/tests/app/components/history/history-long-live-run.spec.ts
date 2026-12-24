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
  const marks: string[] = [];

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  const held = (): readonly number[] => Required.of(feed.view.store().historyOf("c1")).held.map(t => t.sequence);
  const receiveAsync = async (from: number, count: number): Promise<void> => {
    let t = performance.now();
    for (let sequence = from; sequence < from + count; sequence++) {
      if ((sequence - from) % 200 === 0) { marks.push(`${sequence}:${Math.round(performance.now() - t)}`); t = performance.now(); }
      feed.put(sequence, "m0", [SampleData.detail(0, DetailKind.Text, `Reply ${sequence}.`)], MessageStatus.Completed, sequence);
      feed.context.emit(EventName.MessageCreated, feed.messageAt(sequence).toJson());
    }
    marks.push(`loop end:${Math.round(performance.now() - t)}`); t = performance.now();
    await feed.view.settleAsync();
    marks.push(`settled:${Math.round(performance.now() - t)}`);
  };

  it("holds at most the rows around its end, and shows the newest message", async () => {
    const count = Resources.historyHeldRows + 300;
    feed.view.element().style.height = "200px";
    await feed.own("Check the parts.", 0).reply("I check them.", 0).openAsync();

    await receiveAsync(2, count - 1);
    await receiveAsync(count + 1, 1);
    expect(marks.join(" ")).toBe("PROBE");

    expect(held().length).toBeLessThanOrEqual(Resources.historyHeldRows + 3 * Resources.messagePageSize);
    expect(feed.messageIds().at(-1)).toBe(`m${count + 1}`);
  });

  it("keeps the rows of a line in view above another long line, so the line still says the same", async () => {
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

    await receiveAsync(2 * count + 2, 10);

    expect([held()[0], lineOf()]).toEqual([0, whole]);
  });
});
