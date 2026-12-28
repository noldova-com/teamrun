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
  let restyled: RestyledElements;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
    restyled = new RestyledElements("nol-virtual-list");
  });

  afterEach(() => {
    restyled.release();
    feed.release();
  });

  const openAsync = async (messages: number, height: string): Promise<void> => {
    for (let index = 0; index < messages; index++)
      feed.own("Text.", 0);
    feed.view.element().style.height = height;
    await feed.openAsync();
  };

  const countRows = (): number => feed.all("nol-teamrun-history-message").length;

  it.each([60, 240])("leaves the texts it has drawn as they are while a chat of %s messages draws more rows", async messages => {
    await openAsync(messages, "600px");
    const drawn = countRows();
    restyled.watch();

    feed.view.element().style.height = "2000px";
    await feed.view.settleAsync();

    expect(countRows()).toBeGreaterThan(40);
    expect(drawn).toBeLessThan(30);
    expect(restyled.found().filter(t => !Object.isNull(t.closest(".nol-message-content"))).length).toBeLessThan(drawn);
  });

  it("restyles of what it has drawn only the row whose style changes when another comes after the last one", async () => {
    await openAsync(60, "2000px");
    expect(countRows()).toBeGreaterThan(40);
    restyled.watch();

    const slot = Required.of(feed.all(".nol-virtual-list-slot").at(-1));
    slot.after(document.importNode(slot, true));
    slot.style.order = "1";

    expect(restyled.found().map(t => t.className)).toEqual([slot.className]);
  });
});
