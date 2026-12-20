/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MessagePageParams, MethodName } from "@noldova/teamrun.protocol";
import { VirtualListAlign } from "@noldova/ui.components.angular";

import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { ListedPages } from "../../../fixtures/listed-pages.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping a jump's message in its place", () => {
  const count = 600;
  const sizes = ["shorter", "taller", "both shorter and taller"] as const;
  const held = new Map<number, DeferredResponse>();
  const listed = new ListedPages(() => Array.from({ length: count }, (_, index) => feed.messageAt(index)));
  let feed: OtherChatsFeed;

  const linesOf = (index: number, size: typeof sizes[number]): number => size === "shorter" || size !== "taller" && index % 3 > 0 ? 1 : 8 + index % 5;
  const write = (size: typeof sizes[number]): void => {
    for (let index = 0; index < count; index++)
      feed.own([`Message ${index}.`, ...Array.from({ length: linesOf(index, size) - 1 }, (_, line) => `Line ${line}.`)].join("\n\n"), 0);
  };
  const shorten = (rows: number): number => {
    const viewport = Required.of(feed.view.viewport());
    const was = viewport.scrollTop;
    for (let index = count - rows; index < count; index++)
      Required.of(feed.view.slotOf(index)?.querySelector<HTMLElement>("nol-teamrun-history-message")).style.display = "none";

    return was - viewport.scrollTop;
  };
  const scrolled = (): void => void Required.of(feed.view.viewport()).dispatchEvent(new Event("scroll"));
  const placeOf = (index: number): number => feed.view.insideOf(feed.view.slotOf(index));
  const expectAt = (index: number, place: number): void => expect(Math.abs(placeOf(index) - place)).toBeLessThan(1);
  const holdPages = (): void => void feed.context.answer(MethodName.MessagePage, parameters => {
    const { beforeSequence, limit } = MessagePageParams.fromJson(parameters);
    const start = Math.max(0, Required.of(beforeSequence) - limit);
    const answer = held.get(start) ?? new DeferredResponse();
    held.set(start, answer);

    return answer.promise.then(() => listed.pageOf(parameters));
  });

  beforeEach(() => {
    held.clear();
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  describe.each(sizes)("with rows %s than their estimates", { timeout: 2 * HistoryView.revealLimit }, size => {
    it.each([
      [1, 20], [1, 300], [1, 560], [4, 20], [4, 300], [4, 560]
    ])("shows the asked row when the last %i rows get shorter at the end, the list is asked for row %i, then the scroll's event comes", async (rows, asked) => {
      write(size);
      await feed.openAsync();

      const moved = shorten(rows);
      feed.view.list().reveal(asked, VirtualListAlign.Start);
      scrolled();
      await Wait.until(() => expectAt(asked, 0), { timeout: HistoryView.revealLimit });
      await feed.view.settleAsync();

      expect(moved).toBeGreaterThan(1);
      expectAt(asked, 0);
    });

    it("shows a found message when the last rows get shorter at the chat's end and the scroll's event comes right after the jump", async () => {
      write(size);
      await feed.openAsync();

      shorten(4);
      feed.view.store().focusMessage(new MessageFocus("c1", "m300", 300));
      scrolled();
      await Wait.until(() => expectAt(300, Resources.jumpMarkRoom), { timeout: HistoryView.revealLimit });
      await feed.view.settleAsync();

      expectAt(300, Resources.jumpMarkRoom);
    });

    describe.each([["above", count - 1, 310], ["below", 20, 310]] as const)("to a message %s", (_, from, asked) => {
      it.each([
        ["first", [300, 250, 350]], ["after the page above it", [250, 300, 350]], ["after the page below it", [350, 300, 250]], ["last", [250, 350, 300]]
      ] as const)("keeps the asked message in its place when its own page comes %s", async (_order, order) => {
        write(size);
        await feed.openAsync();
        if (from < asked)
          await feed.showAsync(from, `Message ${from}.`);
        holdPages();

        await feed.showAsync(asked, `Message ${asked}.`);
        for (const start of order) {
          await Wait.until(() => expect([...held.keys()]).toContain(start), { timeout: HistoryView.revealLimit });
          Required.of(held.get(start)).resolve(null);
          await feed.view.settleAsync();
          if (order.indexOf(300) <= order.indexOf(start))
            await Wait.until(() => expectAt(asked, Resources.jumpMarkRoom));
        }
        await feed.view.settleAsync();

        expectAt(asked, Resources.jumpMarkRoom);
      });
    });

    it("leaves the view where the person scrolled after a jump when the page above it comes later", async () => {
      write(size);
      await feed.openAsync();
      holdPages();
      await feed.showAsync(310, "Message 310.");
      await Wait.until(() => expect([...held.keys()]).toEqual(expect.arrayContaining([250, 300])), { timeout: HistoryView.revealLimit });
      Required.of(held.get(300)).resolve(null);
      await Wait.until(() => expectAt(310, Resources.jumpMarkRoom));
      await feed.view.settleAsync();

      await feed.wheelAsync(-100);
      await feed.view.settleAsync();
      const place = placeOf(310);
      Required.of(held.get(250)).resolve(null);
      await feed.view.settleAsync();

      expect(Math.abs(place - Resources.jumpMarkRoom - 100)).toBeLessThan(1);
      expectAt(310, place);
    });
  });
});
