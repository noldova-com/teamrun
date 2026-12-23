/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Harness, MessageDetail, MessageStatus, MethodName, Teammate } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shot of a teammate that waits for its turn", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let feed: OtherChatsFeed;

  beforeEach(async () => {
    await page.viewport(1200, 1300);
    DocsShot.showColumn();
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows Stop on the running reply and Remove from queue on the waiting one, in light and dark", async () => {
    const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tests", title: "Run the unit tests" }, OtherChatsFeed.at(1));
    feed = new OtherChatsFeed("480px", "Release checks").own("@Lead, run the release checks.\n@Bob, read the notes after that.", 0)
      .put(1, "m0", [step], MessageStatus.Running, 1).put(2, "m0", [], MessageStatus.Pending, 1, "Bob");
    feed.context.answer(MethodName.TeammateList, () => ["Lead", "Bob"]
      .map(t => new Teammate(t.toLowerCase(), t, null, "a1", Harness.Provider, null, null, "t", "t").toJson()));
    feed.view.element().style.zoom = "2";
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".turn-remove")).toHaveLength(1), MarkdownWait.coldImport);
    await feed.scrollToEndAsync();

    await DocsShot.takeAsync("messages-waiting-teammate", Required.of(feed.all(".nol-virtual-list-rows")[0]));
  });
});
