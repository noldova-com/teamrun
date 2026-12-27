/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { untracked } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { DetailKind, Message, MessageAuthor, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { HeldPaints } from "../../../fixtures/held-paints.fixture";
import { ListedPages } from "../../../fixtures/listed-pages.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { HistoryComponent } from "../../../../src/app/components/history/history.component";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { ChatDetails } from "../../../../src/app/services/chat-details";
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

  it("works out the lines of the whole chat only once its messages are open, and holds none of them in place for that", async () => {
    const held = vi.spyOn(HistoryComponent.prototype, "holdPart");
    const settled: boolean[] = [];
    vi.spyOn(ChatDetails, "otherChatsOpen").mockImplementation(() => {
      settled.push(untracked(() => !Object.isNull(feed.view.viewport()) && feed.view.list().isSettled()));
      return false;
    });
    await feed.view.showAsync("c1");
    Required.of(paints.held.at(-1))();
    await feed.view.settleAsync();

    expect(rows()).toBe(3);
    expect([...new Set(settled)]).toEqual([true]);
    expect(held).not.toHaveBeenCalled();
  });

  it("draws the messages with the tab when the chat was read before its tab was drawn", async () => {
    const store = TestBed.inject(ChatStoreService);
    const waits = await showOtherAsync();
    store.conversationOpening("c1");
    await Wait.until(() => expect(isRead()).toBe(true));
    await feed.view.showAsync("c1");
    await feed.view.settleAsync();

    expect(paints.held).toHaveLength(waits);
    expect(rows()).toBe(3);
  });

  it("shows nothing of the chat before it until the tab is painted, and takes a jump to a message then", async () => {
    const store = TestBed.inject(ChatStoreService);
    const pages = new ListedPages(() => [0, 1].map(t => new Message(`n${t}`, "c2", t, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, `Other ${t}.`)], null, SampleData.timestamp, null, SampleData.timestamp)));
    await feed.view.showAsync("c1");
    Required.of(paints.held.at(-1))();
    await feed.view.settleAsync();
    const drawn = rows();
    feed.context.answer(MethodName.MessagePage, t => pages.pageOf(t));
    store.focusMessage(new MessageFocus("c2", "n1", 1));
    feed.view.fixture().componentRef.setInput("chatId", "c2");
    feed.view.fixture().detectChanges();
    const switched = [drawn, rows()];
    await feed.view.showAsync("c2");
    const before = [store.isHistoryLoaded("c2"), rows(), store.focus()?.messageId];
    Required.of(paints.held.at(-1))();
    await feed.view.settleAsync();

    expect(switched).toEqual([3, 0]);
    expect(before).toEqual([true, 0, "n1"]);
    expect(feed.all("[data-nol-row] .nol-markdown-view").map(t => t.textContent.trim())).toEqual(["Other 0.", "Other 1."]);
    expect(store.focus()).toBeNull();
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

  it("keeps the messages of the chat in view when their read is let go of under it", async () => {
    await feed.view.showAsync("c1");
    Required.of(paints.held.at(-1))();
    await feed.view.settleAsync();
    TestBed.inject(ChatStoreService).dispose();
    await feed.view.settleAsync();

    expect([isRead(), rows()]).toEqual([false, 3]);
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
