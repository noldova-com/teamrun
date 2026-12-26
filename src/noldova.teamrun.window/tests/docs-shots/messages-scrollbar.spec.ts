/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageShapeListParams, MessageShapes, MethodName } from "@noldova/teamrun.protocol";

import { HeldShape } from "../../src/app/models/held-shape";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { ThumbGrab } from "../fixtures/thumb-grab.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shot of a chat whose scrollbar is dragged", () => {
  const sentence = "The guide reads well, and each of its links works. ";
  let feed: OtherChatsFeed;

  beforeEach(() => {
    DocsShot.showColumn();
    feed = new OtherChatsFeed("900px");
  });

  afterEach(() => {
    feed.release();
    DocsShot.hideColumn();
  });

  it("shows calm bars in the messages' places and the day and time beside the thumb, in light and dark", async () => {
    for (let pair = 0; pair < 150; pair++)
      feed.own("Please check the next part of the guide, and tell me what you changed in it. ".repeat(1 + pair % 3).trimEnd(), 7 * pair)
        .reply(sentence.repeat(6 + pair % 5 * 3), 7 * pair + 2);
    feed.context.answer(MethodName.MessageShapeList, t => {
      const { beforeSequence, limit } = MessageShapeListParams.fromJson(t);
      const start = beforeSequence - limit;
      return new MessageShapes(start, Array.from({ length: Math.min(limit, feed.count() - start) }, (_, index) => HeldShape.of(feed.messageAt(start + index)))).toJson();
    });
    const element = feed.view.element();
    element.style.height = "560px";
    element.style.zoom = "2";
    await feed.openAsync();
    feed.context.answer(MethodName.MessagePage, () => new Promise(() => undefined));
    const view = Required.of(feed.view.viewport());
    const thumb = new ThumbGrab(view);
    for (const share of [0.6, 0.5, 0.45]) {
      thumb.moveTo(Math.round(view.scrollHeight * share));
      await feed.view.settleAsync();
    }
    await Wait.until(() => {
      feed.view.fixture().detectChanges();
      expect(feed.all(".from-person .bar").length).toBeGreaterThan(0);
      expect(feed.all(".time").length).toBeGreaterThan(0);
    });

    await DocsShot.takeAsync("messages-scrollbar", element);
  });
});
