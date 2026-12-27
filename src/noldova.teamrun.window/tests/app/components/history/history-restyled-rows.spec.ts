/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RestyledElements } from "../../../fixtures/restyled-elements.fixture";

describe("HistoryComponent restyling the rows it draws", () => {
  const trace = new RestyledElements();
  let feed: OtherChatsFeed;

  const showChatOf = (messages: number): void => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
    feed.view.element().style.height = "2000px";
    for (let index = 0; index < messages; index++)
      feed.own("Text.", 0);
  };

  const closeChat = (): void => {
    expect(feed.all("nol-teamrun-history-message").length).toBeGreaterThan(40);
    feed.release();
    TestBed.resetTestingModule();
  };

  beforeAll(() => trace.startAsync());

  afterAll(() => {
    if (!trace.isStarted)
      console.error(`Preparing to count the restyled elements: ${trace.progress}.`);
  });

  it("restyles what it draws once while a chat opens, not again for every page of rows, and then only the rows that come", async ({ onTestFailed }) => {
    onTestFailed(() => console.error(`Counting the restyled elements: ${trace.progress}.`));
    const sizes = [60, 240];
    const drawn = new Map<string, number>();
    const more = "more rows";

    const restyled = await trace.countAsync(async () => {
      for (const size of sizes) {
        showChatOf(size);
        await trace.workAsync(`${size} messages`, () => feed.openAsync());
        drawn.set(`${size} messages`, feed.view.element().querySelectorAll("*").length);
        closeChat();
      }
      showChatOf(60);
      await feed.openAsync();
      const slot = Required.of(feed.all(".nol-virtual-list-slot").at(-1));
      const added = document.importNode(slot, true);
      await trace.workAsync(more, () => {
        slot.after(added);
        added.getBoundingClientRect();
        return Promise.resolve();
      });
      drawn.set(more, added.querySelectorAll("*").length);
      closeChat();
    });

    for (const name of sizes.map(t => `${t} messages`)) {
      expect.soft(restyled.get(name), name).toBeGreaterThan(Required.of(drawn.get(name)) / 2);
      expect.soft(restyled.get(name), name).toBeLessThan(Required.of(drawn.get(name)) * 2);
    }
    expect.soft(restyled.get(more), more).toBeGreaterThan(0);
    expect.soft(restyled.get(more), more).toBeLessThan(Required.of(drawn.get(more)) * 2);
  });
});
