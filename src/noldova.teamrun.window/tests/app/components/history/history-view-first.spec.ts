/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReadingPosition } from "../../../../src/app/models/reading-position";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";

class DrawnRows {
  public readonly outside: number;
  public readonly place: number;

  public constructor(outside: number, place: number) {
    this.outside = outside;
    this.place = place;
  }
}

class Opening {
  public readonly name: string;
  public readonly position: ReadingPosition | null;
  public readonly shownMessage: string;

  public constructor(name: string, position: ReadingPosition | null, shownMessage: string) {
    this.name = name;
    this.position = position;
    this.shownMessage = shownMessage;
  }
}

describe("HistoryComponent's first frame", () => {
  const pairs = 20;
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed();
    for (let pair = 0; pair < pairs; pair++)
      feed.own(`Question ${String(pair)}.`, pair).reply("A line of the answer. ".repeat(60), pair);
  });

  afterEach(() => feed.release());

  const drawn = (messageId: string): readonly DrawnRows[] => {
    const shown = feed.view.element().querySelector(`[data-message-id="${messageId}"]`);
    if (Object.isNull(shown))
      return [];
    const view = Required.of(feed.view.viewport()).getBoundingClientRect();
    const outside = feed.all(".nol-virtual-list-slot").map(t => t.getBoundingClientRect()).filter(t => t.bottom <= view.top || t.top >= view.bottom);
    return [new DrawnRows(outside.length, shown.getBoundingClientRect().bottom - view.top)];
  };

  const openedAsync = async (messageId: string): Promise<readonly DrawnRows[]> => {
    const frames: DrawnRows[] = [];
    let isOpen = false;
    const opened = feed.openAsync().finally(() => isOpen = true);
    while (!isOpen) {
      await HistoryView.renderedFrameAsync();
      frames.push(...drawn(messageId));
    }
    await opened;
    return frames;
  };

  for (const opening of [
    new Opening("at its end", null, `m${String(2 * pairs - 1)}`),
    new Opening("at the place the person left", new ReadingPosition("m21", 21, 0), "m21")
  ])
    it(`draws the rows in view first and the others after it, with the shown rows in their place, when the chat opens ${opening.name}`, async () => {
      if (!Object.isNull(opening.position))
        feed.view.store().rememberPosition("c1", opening.position);

      const frames = await openedAsync(opening.shownMessage);

      const first = Required.of(frames[0]);
      const last = Required.of(frames.at(-1));
      expect(first.outside).toBeLessThan(last.outside);
      expect(Math.max(...frames.map(t => t.place)) - Math.min(...frames.map(t => t.place))).toBeLessThan(1);
    });
});
