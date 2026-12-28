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
  const opening = "the chat's opening";
  const more = "more rows";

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

  const expectDrawnOnce = (restyled: number | undefined, drawn: number): void => {
    expect.soft(restyled).toBeGreaterThan(drawn / 2);
    expect.soft(restyled).toBeLessThan(drawn * 2);
  };

  it("restyles what it draws once while a chat of 60 messages opens, and then only the rows that come", async context => {
    const trace = new RestyledElements();
    const drawn = new Map<string, number>();

    const restyled = await trace.countAsync(context, () => showChatAsync(60, context, async feed => {
      await trace.workAsync(opening, () => feed.openAsync());
      drawn.set(opening, feed.view.element().querySelectorAll("*").length);
      const slot = Required.of(feed.all(".nol-virtual-list-slot").at(-1));
      const added = document.importNode(slot, true);
      await trace.workAsync(more, () => {
        slot.after(added);
        added.getBoundingClientRect();
        return Promise.resolve();
      });
      drawn.set(more, added.querySelectorAll("*").length);
    }));

    expectDrawnOnce(restyled.get(opening), Required.of(drawn.get(opening)));
    expect.soft(restyled.get(more), more).toBeGreaterThan(0);
    expect.soft(restyled.get(more), more).toBeLessThan(Required.of(drawn.get(more)) * 2);
  });

  it("restyles what it draws once while a chat of 240 messages opens, not again for every page of rows", async context => {
    const trace = new RestyledElements();
    let drawn = 0;

    const restyled = await trace.countAsync(context, () => showChatAsync(240, context, async feed => {
      await trace.workAsync(opening, () => feed.openAsync());
      drawn = feed.view.element().querySelectorAll("*").length;
    }));

    expectDrawnOnce(restyled.get(opening), drawn);
  });
});
