/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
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
});
