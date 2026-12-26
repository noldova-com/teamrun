/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RestyledElements } from "../../../fixtures/restyled-elements.fixture";

describe("HistoryComponent restyling the rows it draws", () => {
  let feed: OtherChatsFeed;

  beforeAll(() => RestyledElements.prepareAsync());

  afterAll(() => {
    if (!RestyledElements.isPrepared)
      console.error(`Preparing to count the restyled elements: ${RestyledElements.progress}.`);
  });

  beforeEach(({ onTestFailed }) => {
    onTestFailed(() => console.error(`Counting the restyled elements: ${RestyledElements.progress}.`));
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
    feed.view.element().style.height = "2000px";
  });

  afterEach(() => feed.release());

  it.each([60, 240])("restyles the elements it draws about once while a chat of %s messages opens, not again for every page of rows", async messages => {
    for (let index = 0; index < messages; index++)
      feed.own("Text.", 0);
    const restyled = await RestyledElements.countAsync(() => feed.openAsync());
    const drawn = feed.view.element().querySelectorAll("*").length;

    expect(feed.all("nol-teamrun-history-message").length).toBeGreaterThan(40);
    expect(restyled).toBeGreaterThan(drawn / 2);
    expect(restyled).toBeLessThan(drawn * 2);
  });

  it("restyles only what comes, and nothing in the rows already drawn, when more rows come", async () => {
    for (let index = 0; index < 60; index++)
      feed.own("Text.", 0);
    await feed.openAsync();
    const slot = Required.of(feed.all(".nol-virtual-list-slot").at(-1));
    const added = document.importNode(slot, true);

    const restyled = await RestyledElements.countAsync(() => {
      slot.after(added);
      added.getBoundingClientRect();
      return Promise.resolve();
    });

    expect(feed.all("nol-teamrun-history-message").length).toBeGreaterThan(40);
    expect(restyled).toBeGreaterThan(0);
    expect(restyled).toBeLessThan(added.querySelectorAll("*").length * 2);
  });
});
