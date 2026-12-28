/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import type { TestContext } from "vitest";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RestyledElements } from "../../../fixtures/restyled-elements.fixture";

describe("HistoryComponent restyling the rows it draws", () => {
  const showChatAsync = async (messages: number, { signal, onTestFinished }: TestContext, runAsync: (feed: OtherChatsFeed) => Promise<void>): Promise<void> => {
    signal.throwIfAborted();
    const feed = new OtherChatsFeed().set(Resources.emptyRepliesSetting, ["ok"]);
    let isShown = true;
    const close = (): void => {
      if (!isShown)
        return;
      isShown = false;
      feed.release();
      TestBed.resetTestingModule();
    };
    onTestFinished(close);
    feed.view.element().style.height = "2000px";
    for (let index = 0; index < messages; index++)
      feed.own("Text.", 0);
    try {
      await runAsync(feed);
      expect(feed.all("nol-teamrun-history-message").length).toBeGreaterThan(40);
    }
    finally {
      close();
    }
  };

  it("restyles what it draws once while a chat opens, not again for every page of rows, and then only the rows that come", async context => {
    const trace = new RestyledElements();
    context.onTestFailed(() => console.error(`Counting the restyled elements: ${trace.progress}.`));
    const sizes = [60, 240];
    const drawn = new Map<string, number>();
    const more = "more rows";

    const restyled = await trace.countAsync(async () => {
      for (const size of sizes) {
        await showChatAsync(size, context, async feed => {
          await trace.workAsync(`${size} messages`, () => feed.openAsync());
          drawn.set(`${size} messages`, feed.view.element().querySelectorAll("*").length);
        });
      }
      await showChatAsync(60, context, async feed => {
        await feed.openAsync();
        const slot = Required.of(feed.all(".nol-virtual-list-slot").at(-1));
        const added = document.importNode(slot, true);
        await trace.workAsync(more, () => {
          slot.after(added);
          added.getBoundingClientRect();
          return Promise.resolve();
        });
        drawn.set(more, added.querySelectorAll("*").length);
      });
    });

    for (const name of sizes.map(t => `${t} messages`)) {
      expect.soft(restyled.get(name), name).toBeGreaterThan(Required.of(drawn.get(name)) / 2);
      expect.soft(restyled.get(name), name).toBeLessThan(Required.of(drawn.get(name)) * 2);
    }
    expect.soft(restyled.get(more), more).toBeGreaterThan(0);
    expect.soft(restyled.get(more), more).toBeLessThan(Required.of(drawn.get(more)) * 2);
  });
});
