/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { HeldPaints } from "../../../fixtures/held-paints.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { PaintPacerService } from "../../../../src/app/services/paint-pacer.service";

describe("HistoryComponent whose chat is read while its tab is drawn", () => {
  let feed: OtherChatsFeed;
  let paints: HeldPaints;

  const rows = (): number => feed.all("[data-nol-row]").length;
  const isRead = (): boolean => TestBed.inject(ChatStoreService).isHistoryLoaded("c1");

  const showOtherAsync = async (): Promise<number> => {
    await feed.view.showAsync("c2");
    Required.of(paints.held.at(-1))();
    return paints.held.length;
  };

  beforeEach(() => {
    feed = new OtherChatsFeed();
    for (let index = 0; index < 3; index++)
      feed.own(`Message ${index}.`, 0);
    paints = HeldPaints.of(TestBed.inject(PaintPacerService));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    feed.release();
  });

  it("draws the messages once the empty tab is painted", async () => {
    await feed.view.showAsync("c1");
    const before = [isRead(), rows()];
    Required.of(paints.held.at(-1))();
    await feed.view.settleAsync();

    expect(before).toEqual([true, 0]);
    expect(rows()).toBe(3);
  });

  it("draws the messages once the empty tab is painted too when the chat was read before its tab was drawn", async () => {
    const store = TestBed.inject(ChatStoreService);
    const waits = await showOtherAsync();
    store.conversationOpening("c1");
    await Wait.until(() => expect(isRead()).toBe(true));
    await feed.view.showAsync("c1");
    const before = [paints.held.length - waits, rows()];
    Required.of(paints.held.at(-1))();
    await feed.view.settleAsync();

    expect(before).toEqual([1, 0]);
    expect(rows()).toBe(3);
  });

  it("draws a chat that was already read when the person opened it with its tab", async () => {
    const store = TestBed.inject(ChatStoreService);
    const waits = await showOtherAsync();
    await store.conversationInView("c1");
    store.conversationOpening("c1");
    await feed.view.showAsync("c1");
    await feed.view.settleAsync();

    expect(paints.held).toHaveLength(waits);
    expect(rows()).toBe(3);
  });

  it("draws the messages at once in a window that isn't shown, which paints nothing", async () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await feed.view.showAsync("c1");
    await feed.view.settleAsync();

    expect(paints.held).toHaveLength(0);
    expect(rows()).toBe(3);
  });

  it("waits for no paint once its tab is closed", async () => {
    await feed.view.showAsync("c1");
    const waits = paints.stopped.length;
    TestBed.resetTestingModule();

    expect(paints.stopped).toHaveLength(waits + 1);
  });
});
