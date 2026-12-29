/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "../../../fixtures/required.fixture";
import { WideAskKind } from "../../../fixtures/wide-ask-kind.fixture";
import { WideAsks } from "../../../fixtures/wide-asks.fixture";

describe("HistoryComponent's cards in the message column", () => {
  let asks: WideAsks;

  beforeEach(() => {
    asks = new WideAsks();
    asks.talk(3, 30);
  });

  afterEach(() => asks.feed.release());

  for (const width of WideAsks.widths) {
    it.each(WideAsks.kinds)(`keeps a teammate's %s inside the column of its manager's chat, with its name in sight, in ${width}px`, async kind => {
      const id = asks.askWide(kind, 20);
      asks.feed.noted("wentAhead", "Bob waits.", 59, { chatId: "org-bob", messageId: `r-${id}`, teammateName: "Bob" });
      await asks.openAsync(1);
      await asks.widthAsync(width);
      expect(asks.outside()).toEqual([]);

      for (const part of ["nol-teamrun-waiting-row", "nol-teamrun-waiting-line"]) {
        await asks.pressAsync(Required.of(asks.feed.all(`${part} .nol-teamrun-answer-toggle`)[0]));
        expect(asks.cardsIn(part)).toHaveLength(1);
        await asks.openAllAsync(`${part} nol-permission-card`);
        if (kind === WideAskKind.Plan)
          await asks.drawnAsync(`${part} nol-permission-card table`);
        expect(asks.outside()).toEqual([]);
        const shown = Required.of(asks.feed.all(`${part} .name, ${part} .nol-teamrun-waiting-name`)[0]);
        expect(shown.textContent.trim()).toBe("Bob");
        expect(shown.getBoundingClientRect().width).toBeGreaterThan(0);
        expect(shown.scrollWidth).toBeLessThanOrEqual(shown.clientWidth + 1);
        await asks.pressAsync(Required.of(asks.feed.all(`${part} .nol-teamrun-answer-toggle`)[0]));
      }
    });

    it.each(WideAsks.kinds)(`keeps a teammate's %s inside the column of its own chat in ${width}px`, async kind => {
      asks.askWideHere(kind, 40);
      await asks.feed.openWithComposerAsync();
      await asks.waitingAsync(1);
      await asks.widthAsync(width);
      expect(asks.cardsIn("nol-teamrun-history")).toHaveLength(1);
      await asks.openAllAsync("nol-permission-card");
      if (kind === WideAskKind.Plan)
        await asks.drawnAsync("nol-permission-card table");
      expect(asks.outside()).toEqual([]);
    });

    it(`leaves the usual space above a teammate's closed and open request in ${width}px`, async () => {
      asks.talk(20, 40);
      asks.askWide(WideAskKind.Command, 20);
      await asks.openAsync(1);
      await asks.widthAsync(width);
      const closed = await asks.spaceAboveAsync();
      await asks.pressAsync(asks.toggle());
      const open = await asks.spaceAboveAsync();
      expect(closed).toBeGreaterThanOrEqual(0);
      expect(closed).toBeLessThanOrEqual(16);
      expect(Math.abs(open - closed)).toBeLessThanOrEqual(1);
    });

    it(`keeps a long command, its result, a code block and an error inside the column in ${width}px`, async () => {
      asks.runWide(40);
      await asks.feed.openWithComposerAsync();
      await asks.widthAsync(width);
      await asks.openAllAsync("nol-teamrun-history");
      for (const part of WideAsks.results)
        await asks.drawnAsync(`nol-teamrun-history ${part}`);
      expect(asks.outside()).toEqual([]);
    });
  }
});
